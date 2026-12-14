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
  publishDomainEvent,
  requireAuth,
  requireRole,
} from "@influencer-io/shared";
import { PayoutStatus } from "./generated/prisma/index.js";
import { prisma } from "./prisma.js";
import { calculateCommissionAmount, summarizeLedgerEntries } from "./utils/ledger.js";

const app = express();
const PORT = Number(process.env.PORT ?? 4004);
const CATALOG_SERVICE_URL = process.env.CATALOG_SERVICE_URL ?? "http://localhost:4002";
const TRACKING_SERVICE_URL = process.env.TRACKING_SERVICE_URL ?? "http://localhost:4003";
const MINIMUM_PAYOUT_AMOUNT = 10;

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
  res.json({ status: "ok", service: "finance-service", database });
});

interface MatchedLinkPayload {
  id: string;
  shortCode: string;
  creatorId: string;
  creatorName: string | null;
  productId: string;
  product: {
    title: string;
    brand: { companyName: string };
    commissionRules: Array<{ type: "PERCENTAGE" | "FIXED"; rate: string }>;
  };
}

/**
 * P6 6.3 Waterfall matching: clickId -> couponCode -> shortCode -> productId
 */
async function waterfallMatchSale(params: {
  brandId: string;
  clickId?: string;
  couponCode?: string;
  shortCode?: string;
  productId?: string;
}): Promise<{ link: MatchedLinkPayload | null; confidence: string }> {
  let resolvedShortCode = params.shortCode;
  let confidence = "UNMATCHED";

  if (params.clickId) {
    const clickRes = await fetch(
      `${TRACKING_SERVICE_URL}/internal/clicks/by-id/${encodeURIComponent(params.clickId)}`
    ).catch(() => null);
    if (clickRes?.ok) {
      const clickJson = (await clickRes.json()) as { click?: { shortCode?: string; brandId?: string } };
      if (clickJson.click?.shortCode && clickJson.click.brandId === params.brandId) {
        resolvedShortCode = clickJson.click.shortCode;
        confidence = "HIGH_CLICK";
      }
    }
  }

  const query = new URLSearchParams({ brandId: params.brandId });
  if (resolvedShortCode) query.set("shortCode", resolvedShortCode);
  if (params.couponCode) query.set("couponCode", params.couponCode);
  if (params.productId) query.set("productId", params.productId);

  const matchRes = await fetch(`${CATALOG_SERVICE_URL}/internal/links-match?${query.toString()}`).catch(() => null);
  if (!matchRes?.ok) return { link: null, confidence: "UNMATCHED" };

  const matchJson = (await matchRes.json()) as { link: MatchedLinkPayload | null };
  if (!matchJson.link) return { link: null, confidence: "UNMATCHED" };

  if (confidence === "UNMATCHED") {
    if (resolvedShortCode) confidence = "HIGH_SHORTCODE";
    else if (params.couponCode) confidence = "MEDIUM_COUPON";
    else if (params.productId) confidence = "LOW_PRODUCT";
  }

  return { link: matchJson.link, confidence };
}

async function getBrandContext(req: express.Request): Promise<{ id: string; companyName: string }> {
  const res = await fetch(`${CATALOG_SERVICE_URL}/api/brand/profile`, {
    headers: {
      "x-user-id": req.user!.id,
      "x-user-role": req.user!.role,
      "x-user-status": req.user!.status,
    },
  });
  if (!res.ok) throw new AppError("Brand profile not found", 404);
  const json = (await res.json()) as { brand: { id: string; companyName: string } };
  return json.brand;
}

async function getCreatorSummary(creatorId: string) {
  const [entries, completedAgg, pendingAgg] = await Promise.all([
    prisma.commissionLedger.findMany({ where: { creatorId } }),
    prisma.payout.aggregate({ where: { creatorId, status: "COMPLETED" }, _sum: { amount: true } }),
    prisma.payout.aggregate({
      where: { creatorId, status: { in: ["PENDING", "PROCESSING"] } },
      _sum: { amount: true },
    }),
  ]);

  return summarizeLedgerEntries(
    entries.map((e) => ({
      amount: Number(e.amount),
      status: e.status,
      entryType: e.entryType,
    })),
    Number(completedAgg._sum.amount ?? 0),
    Number(pendingAgg._sum.amount ?? 0)
  );
}

/* ---------------- Brand Sales Upload & Reports ---------------- */

app.get("/api/brand/sales", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandContext(req);
    const transactions = await prisma.transaction.findMany({
      where: { brandId: brand.id },
      include: { ledgerEntries: { orderBy: { createdAt: "desc" } } },
      orderBy: { createdAt: "desc" },
    });

    res.json({
      transactions: transactions.map((tx) => ({
        ...tx,
        affiliateLink: tx.shortCode
          ? {
              shortCode: tx.shortCode,
              creator: { name: tx.creatorName ?? "Creator", email: "" },
              product: { title: tx.productTitle ?? "Product" },
            }
          : null,
        commission: tx.ledgerEntries[0] ?? null,
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/brand/sales/upload", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandContext(req);
    const { sales } = z
      .object({
        sales: z
          .array(
            z.object({
              externalOrderId: z.string().min(1).max(120),
              orderAmount: z.coerce.number().positive(),
              currency: z.string().min(3).max(3).default("USD"),
              purchasedAt: z.string().datetime().optional(),
              shortCode: z.string().optional().or(z.literal("")),
              clickId: z.string().optional().or(z.literal("")),
              couponCode: z.string().optional().or(z.literal("")),
              productId: z.string().optional().or(z.literal("")),
            })
          )
          .min(1)
          .max(100),
      })
      .parse(req.body);

    const results = [];
    for (const item of sales) {
      const { link, confidence } = await waterfallMatchSale({
        brandId: brand.id,
        clickId: item.clickId || undefined,
        couponCode: item.couponCode || undefined,
        shortCode: item.shortCode || undefined,
        productId: item.productId || undefined,
      });

      const tx = await prisma.transaction.upsert({
        where: { brandId_externalOrderId: { brandId: brand.id, externalOrderId: item.externalOrderId } },
        create: {
          brandId: brand.id,
          brandName: brand.companyName,
          affiliateLinkId: link?.id ?? null,
          shortCode: link?.shortCode ?? null,
          creatorId: link?.creatorId ?? null,
          creatorName: link?.creatorName ?? null,
          productId: link?.productId ?? null,
          productTitle: link?.product.title ?? null,
          externalOrderId: item.externalOrderId,
          orderAmount: item.orderAmount,
          currency: item.currency.toUpperCase(),
          status: link ? "MATCHED" : "PENDING",
          matchConfidence: confidence,
          purchasedAt: item.purchasedAt ? new Date(item.purchasedAt) : new Date(),
        },
        update: {
          orderAmount: item.orderAmount,
          ...(link
            ? {
                affiliateLinkId: link.id,
                shortCode: link.shortCode,
                creatorId: link.creatorId,
                creatorName: link.creatorName,
                productId: link.productId,
                productTitle: link.product.title,
                status: "MATCHED",
                matchConfidence: confidence,
              }
            : {}),
        },
      });

      if (link && link.product.commissionRules[0]) {
        const existingEntry = await prisma.commissionLedger.findFirst({
          where: { transactionId: tx.id, entryType: "EARNING" },
        });
        if (!existingEntry) {
          const rule = link.product.commissionRules[0];
          const amount = calculateCommissionAmount(item.orderAmount, rule.type, Number(rule.rate));
          await prisma.commissionLedger.create({
            data: {
              transactionId: tx.id,
              creatorId: link.creatorId,
              entryType: "EARNING",
              amount,
              currency: item.currency.toUpperCase(),
              status: "ESTIMATED",
            },
          });
        }
      }

      results.push(tx);
    }

    res.status(201).json({ uploadedCount: results.length, transactions: results });
  } catch (error) {
    next(error);
  }
});

app.get("/api/brand/reports", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandContext(req);
    const transactions = await prisma.transaction.findMany({
      where: { brandId: brand.id },
      include: { ledgerEntries: true },
    });

    let totalRevenue = 0;
    let matchedOrders = 0;
    let estimatedCommissions = 0;
    let confirmedCommissions = 0;
    const byProduct = new Map<string, { title: string; orders: number; revenue: number; commissions: number }>();

    for (const tx of transactions) {
      const amount = Number(tx.orderAmount);
      totalRevenue += amount;
      if (tx.status === "MATCHED") matchedOrders += 1;

      let txComm = 0;
      for (const e of tx.ledgerEntries) {
        const cAmt = Number(e.amount);
        txComm += cAmt;
        if (e.status === "ESTIMATED") estimatedCommissions += cAmt;
        if (e.status === "CONFIRMED" || e.status === "REVERSED") confirmedCommissions += cAmt;
      }

      if (tx.productTitle) {
        const curr = byProduct.get(tx.productTitle) ?? { title: tx.productTitle, orders: 0, revenue: 0, commissions: 0 };
        curr.orders += 1;
        curr.revenue += amount;
        curr.commissions += txComm;
        byProduct.set(tx.productTitle, curr);
      }
    }

    res.json({
      summary: {
        totalOrders: transactions.length,
        matchedOrders,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        estimatedCommissions: Math.round(estimatedCommissions * 100) / 100,
        confirmedCommissions: Math.round(Math.max(0, confirmedCommissions) * 100) / 100,
      },
      byProduct: Array.from(byProduct.values()).sort((a, b) => b.revenue - a.revenue),
    });
  } catch (error) {
    next(error);
  }
});

/* ---------------- Creator Earnings & Payouts (P8) ---------------- */

app.get("/api/creator/earnings", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const creatorId = req.user!.id;
    const [summary, ledger, payouts] = await Promise.all([
      getCreatorSummary(creatorId),
      prisma.commissionLedger.findMany({
        where: { creatorId },
        include: {
          transaction: {
            select: {
              externalOrderId: true,
              orderAmount: true,
              currency: true,
              brandName: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.payout.findMany({ where: { creatorId }, orderBy: { createdAt: "desc" } }),
    ]);

    res.json({
      summary,
      commissions: ledger.map((e) => ({
        ...e,
        transaction: {
          ...e.transaction,
          brand: { companyName: e.transaction.brandName },
        },
      })),
      payouts,
      minimumPayout: MINIMUM_PAYOUT_AMOUNT,
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/creator/payouts", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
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

    const summary = await getCreatorSummary(req.user!.id);
    if (body.amount > summary.availableBalance) {
      throw new AppError(`Requested amount exceeds available balance ($${summary.availableBalance.toFixed(2)})`, 400);
    }

    const payout = await prisma.payout.create({
      data: {
        creatorId: req.user!.id,
        creatorName: req.user!.name,
        creatorEmail: req.user!.email,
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

/* ---------------- Admin Reconciliation, Immutable Ledger & Payouts ---------------- */

app.get("/api/admin/transactions", requireAuth, requireRole("ADMIN"), async (_req, res, next) => {
  try {
    const transactions = await prisma.transaction.findMany({
      include: { ledgerEntries: { orderBy: { createdAt: "desc" } } },
      orderBy: { createdAt: "desc" },
    });

    res.json({
      transactions: transactions.map((tx) => ({
        ...tx,
        brand: { companyName: tx.brandName },
        affiliateLink: tx.shortCode
          ? {
              shortCode: tx.shortCode,
              creator: { name: tx.creatorName ?? "Creator", email: "" },
              product: { title: tx.productTitle ?? "Product" },
            }
          : null,
        commission: tx.ledgerEntries[0] ?? null,
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/admin/transactions/:transactionId/reconcile", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const { shortCode } = z.object({ shortCode: z.string().min(1) }).parse(req.body);
    const tx = await prisma.transaction.findUnique({ where: { id: String(req.params.transactionId) } });
    if (!tx) throw new AppError("Transaction not found", 404);

    const { link } = await waterfallMatchSale({ brandId: tx.brandId, shortCode });
    if (!link) throw new AppError("Matching affiliate link for this brand not found", 404);

    const updatedTx = await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        affiliateLinkId: link.id,
        shortCode: link.shortCode,
        creatorId: link.creatorId,
        creatorName: link.creatorName,
        productId: link.productId,
        productTitle: link.product.title,
        status: "MATCHED",
        matchConfidence: "MANUAL",
      },
    });

    let commission = null;
    if (link.product.commissionRules[0]) {
      const rule = link.product.commissionRules[0];
      const amount = calculateCommissionAmount(Number(tx.orderAmount), rule.type, Number(rule.rate));
      commission = await prisma.commissionLedger.create({
        data: {
          transactionId: tx.id,
          creatorId: link.creatorId,
          entryType: "EARNING",
          amount,
          currency: tx.currency,
          status: "ESTIMATED",
        },
      });
    }

    res.json({ transaction: updatedTx, commission });
  } catch (error) {
    next(error);
  }
});

/**
 * P7 7.3-7.4: Immutable Commission Review — Reversals append a negative REVERSAL entry
 */
app.patch("/api/admin/commissions/:commissionId/review", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const body = z
      .object({
        status: z.enum(["CONFIRMED", "REVERSED", "DISPUTED"]),
        note: z.string().max(300).optional(),
      })
      .parse(req.body);

    const existing = await prisma.commissionLedger.findUnique({
      where: { id: String(req.params.commissionId) },
    });
    if (!existing) throw new AppError("Commission entry not found", 404);

    if (body.status === "CONFIRMED") {
      const updated = await prisma.commissionLedger.update({
        where: { id: existing.id },
        data: { status: "CONFIRMED", reviewedBy: req.user!.id, reviewedAt: new Date() },
      });
      void publishDomainEvent("commission.confirmed", {
        creatorId: existing.creatorId,
        amount: Number(existing.amount),
        currency: existing.currency,
      });
      res.json({ commission: updated });
      return;
    }

    // Append immutable negative reversal entry instead of overwriting amount
    const reversal = await prisma.commissionLedger.create({
      data: {
        transactionId: existing.transactionId,
        creatorId: existing.creatorId,
        entryType: "REVERSAL",
        amount: -Math.abs(Number(existing.amount)),
        currency: existing.currency,
        status: body.status,
        note: body.note ?? `Admin marked ${body.status}`,
        reviewedBy: req.user!.id,
        reviewedAt: new Date(),
      },
    });

    await prisma.transaction.update({
      where: { id: existing.transactionId },
      data: { status: body.status },
    });

    res.json({ commission: reversal });
  } catch (error) {
    next(error);
  }
});

app.get("/api/admin/payouts", requireAuth, requireRole("ADMIN"), async (_req, res, next) => {
  try {
    const payouts = await prisma.payout.findMany({ orderBy: { createdAt: "desc" } });
    res.json({
      payouts: payouts.map((p) => ({
        ...p,
        creator: { id: p.creatorId, name: p.creatorName, email: p.creatorEmail },
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/admin/payouts/:payoutId/process", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const body = z
      .object({
        status: z.enum(["PROCESSING", "COMPLETED", "FAILED"]),
        referenceId: z.string().max(120).optional().or(z.literal("")),
      })
      .parse(req.body);

    const existing = await prisma.payout.findUnique({ where: { id: String(req.params.payoutId) } });
    if (!existing) throw new AppError("Payout not found", 404);

    const updated = await prisma.payout.update({
      where: { id: existing.id },
      data: {
        status: body.status as PayoutStatus,
        referenceId: body.referenceId || existing.referenceId,
        processedBy: req.user!.id,
        processedAt: body.status === "COMPLETED" || body.status === "FAILED" ? new Date() : null,
      },
    });

    if (body.status === "COMPLETED" || body.status === "FAILED") {
      void publishDomainEvent(body.status === "COMPLETED" ? "payout.completed" : "payout.failed", {
        creatorId: existing.creatorId,
        amount: Number(existing.amount),
        currency: existing.currency,
        referenceId: body.referenceId || null,
      });
    }

    res.json({ payout: updated });
  } catch (error) {
    next(error);
  }
});

app.get("/internal/finance/overview", async (_req, res, next) => {
  try {
    const [pendingTransactions, estimatedCommissions, pendingPayoutAgg] = await Promise.all([
      prisma.transaction.count({ where: { status: "PENDING" } }),
      prisma.commissionLedger.count({ where: { status: "ESTIMATED" } }),
      prisma.payout.aggregate({ where: { status: { in: ["PENDING", "PROCESSING"] } }, _sum: { amount: true } }),
    ]);
    res.json({
      pendingTransactions,
      estimatedCommissions,
      pendingPayoutAmount: Number(pendingPayoutAgg._sum.amount ?? 0),
    });
  } catch (error) {
    next(error);
  }
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[finance-service] listening on http://localhost:${PORT}`);
});
