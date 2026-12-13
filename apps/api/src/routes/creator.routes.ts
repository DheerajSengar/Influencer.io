import crypto from "node:crypto";
import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { prisma } from "../config/prisma.js";
import { bucketClicksByDay, getSinceDate, parseDaysParam } from "../utils/analytics.js";
import { getCreatorEarningsSummary } from "../utils/finance.js";

export const creatorRouter = Router();

creatorRouter.use(authenticate, requireRole("CREATOR"));

const updateProfileSchema = z.object({
  name: z.string().min(2).max(100),
  avatarUrl: z.string().url().optional().or(z.literal("")),
  instagramHandle: z.string().max(60).optional().or(z.literal("")),
  instagramId: z.string().max(80).optional().or(z.literal("")),
  youtubeChannelId: z.string().max(80).optional().or(z.literal("")),
});

const createLinkSchema = z.object({
  productId: z.string().min(1),
  utmSource: z.string().max(60).optional().or(z.literal("")),
  utmMedium: z.string().max(60).optional().or(z.literal("")),
  utmCampaign: z.string().max(80).optional().or(z.literal("")),
});

function buildTargetUrl(
  baseUrl: string,
  utm: { utmSource?: string; utmMedium?: string; utmCampaign?: string }
): string {
  const url = new URL(baseUrl);
  if (utm.utmSource) url.searchParams.set("utm_source", utm.utmSource);
  if (utm.utmMedium) url.searchParams.set("utm_medium", utm.utmMedium);
  if (utm.utmCampaign) url.searchParams.set("utm_campaign", utm.utmCampaign);
  return url.toString();
}

async function generateUniqueShortCode(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = crypto.randomBytes(4).toString("hex");
    const existing = await prisma.affiliateLink.findUnique({ where: { shortCode: code } });
    if (!existing) return code;
  }
  return crypto.randomBytes(6).toString("hex");
}

creatorRouter.get("/profile", async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const [profile, activeLinks, totalClicks, confirmedAgg] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          status: true,
          avatarUrl: true,
          instagramHandle: true,
          instagramId: true,
          youtubeChannelId: true,
          createdAt: true,
        },
      }),
      prisma.affiliateLink.count({ where: { creatorId: userId, isActive: true } }),
      prisma.clickLog.count({ where: { affiliateLink: { creatorId: userId } } }),
      prisma.commission.aggregate({
        where: { creatorId: userId, status: "CONFIRMED" },
        _sum: { amount: true },
      }),
    ]);

    res.json({
      profile,
      stats: {
        activeLinks,
        totalClicks,
        confirmedEarnings: Number(confirmedAgg._sum.amount ?? 0),
      },
    });
  } catch (error) {
    next(error);
  }
});

creatorRouter.put("/profile", async (req, res, next) => {
  try {
    const body = updateProfileSchema.parse(req.body);
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        name: body.name,
        avatarUrl: body.avatarUrl || null,
        instagramHandle: body.instagramHandle || null,
        instagramId: body.instagramId || null,
        youtubeChannelId: body.youtubeChannelId || null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        avatarUrl: true,
        instagramHandle: true,
        instagramId: true,
        youtubeChannelId: true,
      },
    });

    res.json({ profile: updated });
  } catch (error) {
    next(error);
  }
});

creatorRouter.get("/catalog", async (req, res, next) => {
  try {
    const search = (req.query.search as string | undefined)?.trim();
    const category = (req.query.category as string | undefined)?.trim();

    const where: Prisma.ProductWhereInput = {
      approvalStatus: "APPROVED",
      isActive: true,
      brand: { verificationStatus: "APPROVED" },
    };

    if (category) {
      where.category = { equals: category, mode: "insensitive" };
    }
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { brand: { companyName: { contains: search, mode: "insensitive" } } },
      ];
    }

    const products = await prisma.product.findMany({
      where,
      include: {
        brand: { select: { id: true, companyName: true, logoUrl: true, website: true } },
        commissionRules: {
          where: { approvalStatus: "APPROVED" },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ products });
  } catch (error) {
    next(error);
  }
});

creatorRouter.get("/links", async (req, res, next) => {
  try {
    const links = await prisma.affiliateLink.findMany({
      where: { creatorId: req.user!.id },
      include: {
        product: {
          select: {
            id: true,
            title: true,
            price: true,
            currency: true,
            brand: { select: { companyName: true } },
          },
        },
        _count: { select: { clickLogs: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ links });
  } catch (error) {
    next(error);
  }
});

creatorRouter.post("/links", async (req, res, next) => {
  try {
    const body = createLinkSchema.parse(req.body);

    const product = await prisma.product.findFirst({
      where: {
        id: body.productId,
        approvalStatus: "APPROVED",
        isActive: true,
        brand: { verificationStatus: "APPROVED" },
      },
    });

    if (!product) {
      throw new AppError("Approved product not found", 404);
    }

    const shortCode = await generateUniqueShortCode();
    const targetUrl = buildTargetUrl(product.productUrl, {
      utmSource: body.utmSource || undefined,
      utmMedium: body.utmMedium || undefined,
      utmCampaign: body.utmCampaign || undefined,
    });

    const link = await prisma.affiliateLink.create({
      data: {
        creatorId: req.user!.id,
        productId: product.id,
        shortCode,
        targetUrl,
        utmSource: body.utmSource || null,
        utmMedium: body.utmMedium || null,
        utmCampaign: body.utmCampaign || null,
      },
      include: {
        product: {
          select: {
            id: true,
            title: true,
            price: true,
            currency: true,
            brand: { select: { companyName: true } },
          },
        },
        _count: { select: { clickLogs: true } },
      },
    });

    res.status(201).json({ link });
  } catch (error) {
    next(error);
  }
});

creatorRouter.patch("/links/:linkId", async (req, res, next) => {
  try {
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const existing = await prisma.affiliateLink.findFirst({
      where: { id: req.params.linkId, creatorId: req.user!.id },
    });
    if (!existing) {
      throw new AppError("Affiliate link not found", 404);
    }

    const updated = await prisma.affiliateLink.update({
      where: { id: existing.id },
      data: { isActive },
    });

    res.json({ link: updated });
  } catch (error) {
    next(error);
  }
});

creatorRouter.delete("/links/:linkId", async (req, res, next) => {
  try {
    const existing = await prisma.affiliateLink.findFirst({
      where: { id: req.params.linkId, creatorId: req.user!.id },
    });
    if (!existing) {
      throw new AppError("Affiliate link not found", 404);
    }

    await prisma.affiliateLink.delete({ where: { id: existing.id } });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

creatorRouter.get("/analytics", async (req, res, next) => {
  try {
    const days = parseDaysParam(req.query.days, 30);
    const since = getSinceDate(days);

    const clicks = await prisma.clickLog.findMany({
      where: {
        affiliateLink: { creatorId: req.user!.id },
        clickedAt: { gte: since },
      },
      select: {
        clickedAt: true,
        referer: true,
        affiliateLink: {
          select: {
            id: true,
            shortCode: true,
            utmSource: true,
            product: { select: { title: true } },
          },
        },
      },
    });

    const byLinkMap = new Map<string, { shortCode: string; productTitle: string; utmSource: string | null; clicks: number }>();
    const refererMap = new Map<string, number>();

    for (const c of clicks) {
      const linkKey = c.affiliateLink.id;
      const current = byLinkMap.get(linkKey) ?? {
        shortCode: c.affiliateLink.shortCode,
        productTitle: c.affiliateLink.product.title,
        utmSource: c.affiliateLink.utmSource,
        clicks: 0,
      };
      current.clicks += 1;
      byLinkMap.set(linkKey, current);

      const ref = c.referer || "Direct / Unknown";
      refererMap.set(ref, (refererMap.get(ref) ?? 0) + 1);
    }

    res.json({
      days,
      totalClicks: clicks.length,
      dailyClicks: bucketClicksByDay(
        clicks.map((c) => c.clickedAt),
        days
      ),
      byLink: Array.from(byLinkMap.values()).sort((a, b) => b.clicks - a.clicks),
      topReferers: Array.from(refererMap.entries())
        .map(([referer, count]) => ({ referer, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
    });
  } catch (error) {
    next(error);
  }
});

const MINIMUM_PAYOUT_AMOUNT = 10;

creatorRouter.get("/earnings", async (req, res, next) => {
  try {
    const creatorId = req.user!.id;
    const [summary, commissions, payouts] = await Promise.all([
      getCreatorEarningsSummary(creatorId),
      prisma.commission.findMany({
        where: { creatorId },
        include: {
          transaction: {
            select: {
              externalOrderId: true,
              orderAmount: true,
              currency: true,
              purchasedAt: true,
              brand: { select: { companyName: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.payout.findMany({
        where: { creatorId },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    res.json({ summary, commissions, payouts, minimumPayout: MINIMUM_PAYOUT_AMOUNT });
  } catch (error) {
    next(error);
  }
});

creatorRouter.post("/payouts", async (req, res, next) => {
  try {
    const body = z
      .object({
        amount: z.coerce.number().positive(),
        paymentMethod: z.string().min(2).max(120),
        currency: z.string().min(3).max(3).default("USD"),
      })
      .parse(req.body);

    if (body.amount < MINIMUM_PAYOUT_AMOUNT) {
      throw new AppError(`Minimum payout request is $${MINIMUM_PAYOUT_AMOUNT.toFixed(2)}`, 400);
    }

    const summary = await getCreatorEarningsSummary(req.user!.id);
    if (body.amount > summary.availableBalance) {
      throw new AppError(
        `Requested amount exceeds available balance ($${summary.availableBalance.toFixed(2)})`,
        400
      );
    }

    const payout = await prisma.payout.create({
      data: {
        creatorId: req.user!.id,
        amount: body.amount,
        currency: body.currency.toUpperCase(),
        paymentMethod: body.paymentMethod,
        status: "PENDING",
      },
    });

    res.status(201).json({ payout });
  } catch (error) {
    next(error);
  }
});
