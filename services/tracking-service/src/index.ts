import crypto from "node:crypto";
import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { z } from "zod";
import {
  AppError,
  SlidingRateLimiter,
  errorHandler,
  extractGatewayContext,
  publishDomainEvent,
  requireAuth,
  requireRole,
} from "@influencer-io/shared";
import { prisma } from "./prisma.js";
import {
  fetchInstagramMedia,
  isBotUserAgent,
  matchesTriggerKeywords,
  matchesWholeWordKeyword,
  pickRotatingReply,
  renderDmTemplate,
  sendMetaReplyAndDm,
  verifyMetaSignature,
} from "./services/automation.service.js";

const app = express();
const PORT = Number(process.env.PORT ?? 4003);
const CATALOG_SERVICE_URL = process.env.CATALOG_SERVICE_URL ?? "http://localhost:4002";
const IDENTITY_SERVICE_URL = process.env.IDENTITY_SERVICE_URL ?? "http://localhost:4001";
const PUBLIC_API_URL = (process.env.PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const META_VERIFY_TOKEN = process.env.META_WEBHOOK_VERIFY_TOKEN ?? "influencer-io-meta-verify";

app.use(helmet());
app.use(cors());
app.use(morgan("dev"));
app.use(express.json());
app.use(extractGatewayContext);

/* ---------------- Hot-Path Link Cache & Dedupe Limiter (P4) ---------------- */

interface CachedLink {
  id: string;
  shortCode: string;
  targetUrl: string;
  creatorId: string;
  productId: string;
  platform: string;
  videoId: string | null;
  isActive: boolean;
  product: { id: string; brandId: string; isActive: boolean };
  cachedAt: number;
}

const linkCache = new Map<string, CachedLink>();
const clickDedupeLimiter = new SlidingRateLimiter(1, 30_000); // 1 unique billable click per IP+code per 30s

async function resolveLink(shortCode: string): Promise<CachedLink | null> {
  const cached = linkCache.get(shortCode);
  if (cached && Date.now() - cached.cachedAt < 30_000) {
    return cached;
  }
  const res = await fetch(`${CATALOG_SERVICE_URL}/internal/links/${encodeURIComponent(shortCode)}`);
  if (!res.ok) return null;
  const json = (await res.json()) as { link: CachedLink };
  const entry: CachedLink = { ...json.link, cachedAt: Date.now() };
  linkCache.set(shortCode, entry);
  return entry;
}

app.get("/health", async (_req, res) => {
  let database = "disconnected";
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = "connected";
  } catch {
    database = "disconnected";
  }
  res.json({ status: "ok", service: "tracking-service", database });
});

/**
 * P4: Fast non-blocking redirect + bot/dedupe flagging
 */
app.get("/r/:shortCode", async (req, res, next) => {
  try {
    const link = await resolveLink(String(req.params.shortCode));
    if (!link || !link.isActive || !link.product.isActive) {
      res.status(404).json({ error: "Affiliate link not found or inactive" });
      return;
    }

    const clickId = `clk_${crypto.randomBytes(8).toString("hex")}`;
    const userAgent = req.get("user-agent")?.slice(0, 500) ?? undefined;
    const forwarded = req.headers["x-forwarded-for"];
    const clientIp = Array.isArray(forwarded)
      ? forwarded[0]
      : forwarded?.split(",")[0]?.trim() ?? req.ip ?? "unknown";
    const ipHash = crypto.createHash("sha256").update(clientIp).digest("hex").slice(0, 16);

    const isBot = isBotUserAgent(userAgent);
    const isDuplicate = !clickDedupeLimiter.consume(`${ipHash}:${link.shortCode}`).allowed;

    const destination = new URL(link.targetUrl);
    destination.searchParams.set("aff_code", link.shortCode);
    destination.searchParams.set("aff_click", clickId);

    // 4.4: Redirect immediately before async logging
    res.redirect(302, destination.toString());

    // 4.5: Non-blocking click persistence
    void prisma.clickLog
      .create({
        data: {
          id: clickId,
          affiliateLinkId: link.id,
          shortCode: link.shortCode,
          creatorId: link.creatorId,
          productId: link.productId,
          brandId: link.product.brandId,
          platform: link.platform,
          videoId: link.videoId,
          ipHash,
          userAgent: userAgent ?? null,
          referer: req.get("referer")?.slice(0, 500) ?? null,
          country:
            (req.headers["cf-ipcountry"] as string | undefined) ??
            (req.headers["x-vercel-ip-country"] as string | undefined) ??
            null,
          isBot,
          isDuplicate,
        },
      })
      .then(() =>
        publishDomainEvent("click.logged", {
          clickId,
          affiliateLinkId: link.id,
          creatorId: link.creatorId,
          brandId: link.product.brandId,
          platform: link.platform,
          isBot,
        })
      )
      .catch((err) => console.error("[tracking-service] Async click log failed:", err));
  } catch (error) {
    next(error);
  }
});

/* ---------------- Internal Queries for Analytics & Reconciliation ---------------- */

app.get("/internal/clicks/by-id/:clickId", async (req, res, next) => {
  try {
    const click = await prisma.clickLog.findUnique({ where: { id: String(req.params.clickId) } });
    if (!click) {
      res.status(404).json({ error: "Click not found" });
      return;
    }
    res.json({ click });
  } catch (error) {
    next(error);
  }
});

app.get("/internal/clicks/summary", async (req, res, next) => {
  try {
    const creatorId = req.query.creatorId ? String(req.query.creatorId) : undefined;
    const brandId = req.query.brandId ? String(req.query.brandId) : undefined;
    const days = Math.min(365, Math.max(1, Number(req.query.days ?? 30)));
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (days - 1));

    const clicks = await prisma.clickLog.findMany({
      where: {
        ...(creatorId ? { creatorId } : {}),
        ...(brandId ? { brandId } : {}),
        isBot: false,
        clickedAt: { gte: since },
      },
      orderBy: { clickedAt: "asc" },
    });

    res.json({ clicks });
  } catch (error) {
    next(error);
  }
});

/* ---------------- P5: Instagram Auto DM & Comment Reply ---------------- */

app.get("/api/creator/automations/media", requireAuth, requireRole("CREATOR"), async (_req, res, next) => {
  try {
    const media = await fetchInstagramMedia(null);
    res.json({ media });
  } catch (error) {
    next(error);
  }
});

app.get("/api/creator/automations", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const [automations, dmLogs] = await Promise.all([
      prisma.autoDmConfig.findMany({
        where: { creatorId: req.user!.id },
        orderBy: { createdAt: "desc" },
      }),
      prisma.dmLog.findMany({
        where: { creatorId: req.user!.id },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    res.json({
      automations: automations.map((a) => ({
        ...a,
        affiliateLink: {
          id: a.affiliateLinkId,
          shortCode: a.shortCode,
          product: { title: a.productTitle },
        },
      })),
      dmLogs,
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/creator/automations", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const body = z
      .object({
        affiliateLinkId: z.string().min(1),
        shortCode: z.string().min(1).optional(),
        productTitle: z.string().optional(),
        instagramMediaId: z.string().min(1),
        mediaCaption: z.string().max(500).optional().or(z.literal("")),
        triggerKeywords: z.array(z.string().min(1)).min(1),
        publicReplyText: z.string().min(1).max(300),
        dmTemplateText: z.string().min(1).max(1000),
      })
      .parse(req.body);

    const linksRes = await fetch(`${CATALOG_SERVICE_URL}/api/creator/links`, {
      headers: {
        "x-user-id": req.user!.id,
        "x-user-role": req.user!.role,
        "x-user-status": req.user!.status,
      },
    });
    const linksJson = (await linksRes.json()) as {
      links?: Array<{ id: string; shortCode: string; product: { title: string } }>;
    };
    const matchedLink = linksJson.links?.find((l) => l.id === body.affiliateLinkId);
    if (!matchedLink && !body.shortCode) {
      throw new AppError("Affiliate link not found for this creator", 404);
    }

    const automation = await prisma.autoDmConfig.create({
      data: {
        creatorId: req.user!.id,
        affiliateLinkId: body.affiliateLinkId,
        shortCode: matchedLink?.shortCode ?? body.shortCode!,
        productTitle: matchedLink?.product.title ?? body.productTitle ?? "Product",
        instagramMediaId: body.instagramMediaId,
        mediaCaption: body.mediaCaption || null,
        triggerKeywords: body.triggerKeywords.map((k) => k.trim()).filter(Boolean),
        publicReplyText: body.publicReplyText,
        dmTemplateText: body.dmTemplateText,
      },
    });

    res.status(201).json({ automation });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/creator/automations/:configId", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const updated = await prisma.autoDmConfig.updateMany({
      where: { id: String(req.params.configId), creatorId: req.user!.id },
      data: { isActive },
    });
    if (updated.count === 0) throw new AppError("Automation config not found", 404);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/creator/automations/:configId", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const deleted = await prisma.autoDmConfig.deleteMany({
      where: { id: String(req.params.configId), creatorId: req.user!.id },
    });
    if (deleted.count === 0) throw new AppError("Automation config not found", 404);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

app.post("/api/creator/automations/:configId/simulate", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const { commentText } = z.object({ commentText: z.string().min(1) }).parse(req.body);
    const config = await prisma.autoDmConfig.findFirst({
      where: { id: String(req.params.configId), creatorId: req.user!.id },
    });
    if (!config) throw new AppError("Automation config not found", 404);

    const matchedKeyword = matchesTriggerKeywords(commentText, config.triggerKeywords);
    if (!matchedKeyword) {
      res.json({ matched: false, matchedKeyword: null });
      return;
    }

    const trackingUrl = `${PUBLIC_API_URL}/r/${config.shortCode}`;
    const dmMessage = renderDmTemplate(config.dmTemplateText, trackingUrl);
    const commentId = `sim_${crypto.randomBytes(6).toString("hex")}`;

    const delivery = await sendMetaReplyAndDm({
      commentId,
      commenterId: "sim_ig_user",
      publicReplyText: config.publicReplyText,
      dmMessage,
    });

    await prisma.dmLog.create({
      data: {
        commentId,
        configId: config.id,
        creatorId: config.creatorId,
        mediaId: config.instagramMediaId,
        commenterId: "sim_ig_user",
        matchedKeyword,
        dmStatus: delivery.dmStatus,
        replyStatus: delivery.replyStatus,
      },
    });

    res.json({ matched: true, matchedKeyword, dmMessage, ...delivery });
  } catch (error) {
    next(error);
  }
});

/* ---------------- Meta Webhook with commentId Lock/Dedupe ---------------- */

app.get("/api/webhooks/meta", (req, res) => {
  if (req.query["hub.mode"] === "subscribe" && req.query["hub.verify_token"] === META_VERIFY_TOKEN) {
    res.status(200).send(String(req.query["hub.challenge"] ?? ""));
    return;
  }
  res.status(403).json({ error: "Webhook verification failed" });
});

app.post("/api/webhooks/meta", async (req, res, next) => {
  try {
    if (!verifyMetaSignature(JSON.stringify(req.body ?? {}), req.header("x-hub-signature-256"))) {
      res.status(401).json({ error: "Invalid Meta webhook signature" });
      return;
    }

    const entries = (req.body?.entry ?? []) as Array<{
      changes?: Array<{
        field?: string;
        value?: { id?: string; text?: string; from?: { id?: string }; media?: { id?: string } };
      }>;
    }>;

    const processed: Array<Record<string, unknown>> = [];

    for (const entry of entries) {
      for (const change of entry.changes ?? []) {
        if (change.field !== "comments" || !change.value?.text || !change.value?.media?.id) continue;
        const commentId = change.value.id ?? `ig_${Date.now()}`;
        const mediaId = change.value.media.id;
        const commenterId = change.value.from?.id ?? "unknown";

        // 5.1 Lock/dedupe on commentId
        const alreadyHandled = await prisma.dmLog.findUnique({ where: { commentId } });
        if (alreadyHandled) continue;

        const configs = await prisma.autoDmConfig.findMany({
          where: { instagramMediaId: mediaId, isActive: true },
        });

        for (const config of configs) {
          // 5.3 Eligibility: avoid self-comment & repeat DM to same user on same media
          if (commenterId === config.creatorId) continue;
          const repeatUser = await prisma.dmLog.findFirst({
            where: { mediaId, commenterId, dmStatus: { in: ["SENT", "SIMULATED"] } },
          });
          if (repeatUser) continue;

          const matchedKeyword = matchesTriggerKeywords(change.value.text, config.triggerKeywords);
          if (!matchedKeyword) continue;

          const trackingUrl = `${PUBLIC_API_URL}/r/${config.shortCode}`;
          const dmMessage = renderDmTemplate(config.dmTemplateText, trackingUrl);
          const delivery = await sendMetaReplyAndDm({
            commentId,
            commenterId,
            publicReplyText: config.publicReplyText,
            dmMessage,
          });

          await prisma.dmLog.create({
            data: {
              commentId,
              configId: config.id,
              creatorId: config.creatorId,
              mediaId,
              commenterId,
              matchedKeyword,
              dmStatus: delivery.dmStatus,
              replyStatus: delivery.replyStatus,
            },
          });

          processed.push({ commentId, configId: config.id, matchedKeyword, ...delivery });
          break;
        }
      }
    }

    res.json({ received: true, processed });
  } catch (error) {
    next(error);
  }
});

/* ---------------- 9.4 YouTube Comment Auto-Reply ---------------- */

app.get("/api/creator/automations/youtube", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const [configs, replyLogs] = await Promise.all([
      prisma.youtubeAutoReplyConfig.findMany({
        where: { creatorId: req.user!.id },
        orderBy: { createdAt: "desc" },
      }),
      prisma.replyLog.findMany({
        where: { creatorId: req.user!.id },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);
    res.json({ configs, replyLogs });
  } catch (error) {
    next(error);
  }
});

app.post("/api/creator/automations/youtube", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const body = z
      .object({
        affiliateLinkId: z.string().min(1),
        videoId: z.string().min(1),
        videoTitle: z.string().optional(),
        triggerKeywords: z.array(z.string().min(1)).min(1),
        replyTemplates: z.array(z.string().min(1)).min(1),
        dailyQuotaCap: z.coerce.number().int().min(1).max(200).default(50),
      })
      .parse(req.body);

    const linksRes = await fetch(`${CATALOG_SERVICE_URL}/api/creator/links`, {
      headers: {
        "x-user-id": req.user!.id,
        "x-user-role": req.user!.role,
        "x-user-status": req.user!.status,
      },
    });
    const linksJson = (await linksRes.json()) as {
      links?: Array<{ id: string; shortCode: string }>;
    };
    const matchedLink = linksJson.links?.find((l) => l.id === body.affiliateLinkId);
    if (!matchedLink) throw new AppError("Affiliate link not found", 404);

    const config = await prisma.youtubeAutoReplyConfig.create({
      data: {
        creatorId: req.user!.id,
        affiliateLinkId: matchedLink.id,
        shortCode: matchedLink.shortCode,
        videoId: body.videoId,
        videoTitle: body.videoTitle ?? null,
        triggerKeywords: body.triggerKeywords.map((k) => k.trim()).filter(Boolean),
        replyTemplates: body.replyTemplates.map((t) => t.trim()).filter(Boolean),
        dailyQuotaCap: body.dailyQuotaCap,
      },
    });

    res.status(201).json({ config });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/creator/automations/youtube/:configId", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    await prisma.youtubeAutoReplyConfig.deleteMany({
      where: { id: String(req.params.configId), creatorId: req.user!.id },
    });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

/**
 * 9.4 Step A2-A7: Poll / simulate YouTube comments -> whole-word match -> throttle -> rotating reply -> ReplyLog
 */
app.post("/api/creator/automations/youtube/:configId/poll", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const config = await prisma.youtubeAutoReplyConfig.findFirst({
      where: { id: String(req.params.configId), creatorId: req.user!.id },
    });
    if (!config) throw new AppError("YouTube automation config not found", 404);

    const { sampleComment } = z
      .object({ sampleComment: z.string().optional() })
      .parse(req.body ?? {});

    // Check daily quota cap (9.4 A5)
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const todayReplies = await prisma.replyLog.count({
      where: { creatorId: req.user!.id, createdAt: { gte: todayStart } },
    });
    if (todayReplies >= config.dailyQuotaCap) {
      throw new AppError("Daily YouTube auto-reply quota cap reached", 429);
    }

    // Fetch token from identity-service (9.2)
    await fetch(`${IDENTITY_SERVICE_URL}/api/social/internal/youtube/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: req.user!.id }),
    }).catch(() => undefined);

    const comments = [
      {
        commentId: `yt_c_${crypto.randomBytes(5).toString("hex")}`,
        text: sampleComment || "Where can I buy this? Please share the link!",
        authorChannelId: "viewer_channel_001",
      },
    ];

    const trackingUrl = `${PUBLIC_API_URL}/r/${config.shortCode}`;
    const replied = [];

    for (const c of comments) {
      const existing = await prisma.replyLog.findUnique({ where: { commentId: c.commentId } });
      if (existing) continue;

      const matchedKeyword = matchesWholeWordKeyword(c.text, config.triggerKeywords);
      if (!matchedKeyword) continue;

      const replyText = pickRotatingReply(config.replyTemplates, todayReplies + replied.length, trackingUrl);

      const log = await prisma.replyLog.create({
        data: {
          commentId: c.commentId,
          configId: config.id,
          creatorId: config.creatorId,
          videoId: config.videoId,
          matchedKeyword,
          replyText,
          status: "SIMULATED_POSTED",
        },
      });
      replied.push(log);
    }

    res.json({ polled: comments.length, replied });
  } catch (error) {
    next(error);
  }
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[tracking-service] listening on http://localhost:${PORT}`);
});
