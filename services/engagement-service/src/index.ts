import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { z } from "zod";
import {
  AppError,
  errorHandler,
  extractGatewayContext,
  requireAuth,
  requireRole,
} from "@influencer-io/shared";
import { TicketStatus } from "./generated/prisma/index.js";
import { prisma } from "./prisma.js";

const app = express();
const PORT = Number(process.env.PORT ?? 4005);
const CATALOG_SERVICE_URL = process.env.CATALOG_SERVICE_URL ?? "http://localhost:4002";
const TRACKING_SERVICE_URL = process.env.TRACKING_SERVICE_URL ?? "http://localhost:4003";
const FINANCE_SERVICE_URL = process.env.FINANCE_SERVICE_URL ?? "http://localhost:4004";

app.use(helmet());
app.use(cors());
app.use(morgan("dev"));
app.use(express.json());
app.use(extractGatewayContext);

app.get("/health", async (_req, res) => {
  let database = "disconnected";
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = "connected";
  } catch {
    database = "disconnected";
  }
  res.json({ status: "ok", service: "engagement-service", database });
});

function bucketClicksByDay(timestamps: string[], days: number) {
  const counts = new Map<string, number>();
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));

  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    counts.set(d.toISOString().slice(0, 10), 0);
  }
  for (const ts of timestamps) {
    const key = ts.slice(0, 10);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries()).map(([date, clicks]) => ({ date, clicks }));
}

/* ---------------- Internal Event Bus Subscriber ---------------- */

app.post("/internal/events", async (req, res, next) => {
  try {
    const { topic, payload } = req.body as { topic?: string; payload?: Record<string, unknown> };
    const userId = typeof payload?.userId === "string" ? payload.userId : typeof payload?.creatorId === "string" ? payload.creatorId : null;

    if (userId && topic) {
      if (topic === "social.linked") {
        await prisma.notification.create({
          data: {
            userId,
            title: "Social Channel Connected",
            body: `Your ${String(payload?.provider ?? "social")} account (${String(payload?.channelTitle ?? "")}) is now linked.`,
            type: "SOCIAL_LINKED",
          },
        });
      } else if (topic === "social.reconnect_needed") {
        await prisma.notification.create({
          data: {
            userId,
            title: "Reconnect Required",
            body: `Your ${String(payload?.provider ?? "YouTube")} token expired or was revoked. Reconnect to resume automations.`,
            type: "RECONNECT_NEEDED",
          },
        });
      } else if (topic === "commission.confirmed") {
        await prisma.notification.create({
          data: {
            userId,
            title: "Commission Confirmed",
            body: `A commission of ${String(payload?.currency ?? "USD")} ${Number(payload?.amount ?? 0).toFixed(2)} has been confirmed.`,
            type: "COMMISSION_CONFIRMED",
          },
        });
      } else if (topic === "payout.completed" || topic === "payout.failed") {
        await prisma.notification.create({
          data: {
            userId,
            title: topic === "payout.completed" ? "Payout Completed" : "Payout Failed",
            body:
              topic === "payout.completed"
                ? `Your payout of ${String(payload?.currency ?? "USD")} ${Number(payload?.amount ?? 0).toFixed(2)} has been completed.`
                : `Your payout of ${String(payload?.currency ?? "USD")} ${Number(payload?.amount ?? 0).toFixed(2)} failed.`,
            type: topic.toUpperCase().replace(".", "_"),
          },
        });
      }
    }

    res.json({ received: true });
  } catch (error) {
    next(error);
  }
});

/* ---------------- Analytics (Creator Platform/Video & Brand) ---------------- */

interface RawClick {
  shortCode: string;
  productId: string;
  platform: string;
  videoId: string | null;
  referer: string | null;
  clickedAt: string;
}

app.get("/api/creator/analytics", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const days = Math.min(365, Math.max(1, Number(req.query.days ?? 30)));
    const clicksRes = await fetch(
      `${TRACKING_SERVICE_URL}/internal/clicks/summary?creatorId=${encodeURIComponent(req.user!.id)}&days=${days}`
    );
    const { clicks = [] } = clicksRes.ok ? ((await clicksRes.json()) as { clicks: RawClick[] }) : { clicks: [] };

    const byLink = new Map<string, { shortCode: string; productTitle: string; utmSource: string | null; clicks: number }>();
    const byPlatform = new Map<string, number>();
    const byVideo = new Map<string, number>();
    const refererMap = new Map<string, number>();

    for (const c of clicks) {
      const linkEntry = byLink.get(c.shortCode) ?? {
        shortCode: c.shortCode,
        productTitle: c.productId,
        utmSource: c.platform.toLowerCase(),
        clicks: 0,
      };
      linkEntry.clicks += 1;
      byLink.set(c.shortCode, linkEntry);

      byPlatform.set(c.platform, (byPlatform.get(c.platform) ?? 0) + 1);
      if (c.videoId) byVideo.set(c.videoId, (byVideo.get(c.videoId) ?? 0) + 1);

      const ref = c.referer || "Direct / In-App";
      refererMap.set(ref, (refererMap.get(ref) ?? 0) + 1);
    }

    res.json({
      days,
      totalClicks: clicks.length,
      dailyClicks: bucketClicksByDay(
        clicks.map((c) => c.clickedAt),
        days
      ),
      byLink: Array.from(byLink.values()).sort((a, b) => b.clicks - a.clicks),
      byPlatform: Array.from(byPlatform.entries()).map(([platform, count]) => ({ platform, clicks: count })),
      byVideo: Array.from(byVideo.entries()).map(([videoId, count]) => ({ videoId, clicks: count })),
      topReferers: Array.from(refererMap.entries())
        .map(([referer, count]) => ({ referer, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/brand/analytics", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const days = Math.min(365, Math.max(1, Number(req.query.days ?? 30)));
    const brandRes = await fetch(`${CATALOG_SERVICE_URL}/api/brand/profile`, {
      headers: {
        "x-user-id": req.user!.id,
        "x-user-role": req.user!.role,
        "x-user-status": req.user!.status,
      },
    });
    if (!brandRes.ok) throw new AppError("Brand profile not found", 404);
    const { brand } = (await brandRes.json()) as { brand: { id: string } };

    const clicksRes = await fetch(
      `${TRACKING_SERVICE_URL}/internal/clicks/summary?brandId=${encodeURIComponent(brand.id)}&days=${days}`
    );
    const { clicks = [] } = clicksRes.ok ? ((await clicksRes.json()) as { clicks: RawClick[] }) : { clicks: [] };

    const byProduct = new Map<string, { productId: string; title: string; clicks: number }>();
    for (const c of clicks) {
      const curr = byProduct.get(c.productId) ?? { productId: c.productId, title: c.productId, clicks: 0 };
      curr.clicks += 1;
      byProduct.set(c.productId, curr);
    }

    res.json({
      days,
      totalClicks: clicks.length,
      dailyClicks: bucketClicksByDay(
        clicks.map((c) => c.clickedAt),
        days
      ),
      byProduct: Array.from(byProduct.values()).sort((a, b) => b.clicks - a.clicks),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/admin/overview", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const headers = {
      "x-user-id": req.user!.id,
      "x-user-role": req.user!.role,
      "x-user-status": req.user!.status,
    };

    const [brandsRes, productsRes, financeRes] = await Promise.all([
      fetch(`${CATALOG_SERVICE_URL}/api/admin/brands`, { headers }).catch(() => null),
      fetch(`${CATALOG_SERVICE_URL}/api/admin/products`, { headers }).catch(() => null),
      fetch(`${FINANCE_SERVICE_URL}/internal/finance/overview`).catch(() => null),
    ]);

    const brandsJson = brandsRes?.ok
      ? ((await brandsRes.json()) as { brands: Array<{ verificationStatus: string }> })
      : { brands: [] };
    const productsJson = productsRes?.ok
      ? ((await productsRes.json()) as {
          products: Array<{ approvalStatus: string; commissionRules: Array<{ approvalStatus: string }> }>;
        })
      : { products: [] };
    const financeJson = financeRes?.ok
      ? ((await financeRes.json()) as {
          pendingTransactions: number;
          estimatedCommissions: number;
          pendingPayoutAmount: number;
        })
      : { pendingTransactions: 0, estimatedCommissions: 0, pendingPayoutAmount: 0 };

    const pendingBrands = brandsJson.brands.filter((b) => b.verificationStatus === "PENDING").length;
    const pendingProducts = productsJson.products.filter((p) => p.approvalStatus === "PENDING").length;
    const pendingRules = productsJson.products
      .flatMap((p) => p.commissionRules)
      .filter((r) => r.approvalStatus === "PENDING").length;

    res.json({
      pendingBrands,
      pendingProducts,
      pendingRules,
      ...financeJson,
    });
  } catch (error) {
    next(error);
  }
});

/* ---------------- Notifications & Support Tickets ---------------- */

app.get("/api/support/notifications", requireAuth, async (req, res, next) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.user!.id },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.notification.count({ where: { userId: req.user!.id, isRead: false } }),
    ]);
    res.json({ notifications, unreadCount });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/support/notifications/:id/read", requireAuth, async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: { isRead: true },
    });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.post("/api/support/notifications/read-all", requireAuth, async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true },
    });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/support/tickets", requireAuth, async (req, res, next) => {
  try {
    const isAdmin = req.user!.role === "ADMIN";
    const tickets = await prisma.supportTicket.findMany({
      where: isAdmin ? undefined : { userId: req.user!.id },
      orderBy: { createdAt: "desc" },
    });
    res.json({
      tickets: tickets.map((t) => ({
        ...t,
        user: { id: t.userId, name: t.userName, email: t.userEmail, role: t.userRole },
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/support/tickets", requireAuth, async (req, res, next) => {
  try {
    const body = z
      .object({ subject: z.string().min(3).max(160), message: z.string().min(5).max(3000) })
      .parse(req.body);

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: req.user!.id,
        userName: req.user!.name,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        subject: body.subject,
        message: body.message,
      },
    });
    res.status(201).json({
      ticket: {
        ...ticket,
        user: { id: ticket.userId, name: ticket.userName, email: ticket.userEmail, role: ticket.userRole },
      },
    });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/support/tickets/:ticketId/status", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const { status } = z
      .object({ status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]) })
      .parse(req.body);
    const ticket = await prisma.supportTicket.update({
      where: { id: String(req.params.ticketId) },
      data: { status: status as TicketStatus },
    });
    await prisma.notification.create({
      data: {
        userId: ticket.userId,
        title: "Support Ticket Updated",
        body: `Your ticket "${ticket.subject}" is now ${status}.`,
        type: "TICKET_UPDATE",
      },
    });
    res.json({ ticket });
  } catch (error) {
    next(error);
  }
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[engagement-service] listening on http://localhost:${PORT}`);
});
