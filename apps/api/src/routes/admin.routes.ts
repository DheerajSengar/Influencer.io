import { Router } from "express";
import { AccountStatus, ApprovalStatus, CommissionStatus, PayoutStatus, TransactionStatus } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { prisma } from "../config/prisma.js";
import { computeEstimatedCommissionForProduct } from "../utils/commission.js";

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole("ADMIN"));

const approvalDecisionSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
});

adminRouter.get("/brands", async (req, res, next) => {
  try {
    const statusParam = req.query.status as string | undefined;
    const where =
      statusParam && ["PENDING", "APPROVED", "REJECTED"].includes(statusParam)
        ? { verificationStatus: statusParam as ApprovalStatus }
        : undefined;

    const brands = await prisma.brand.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
        _count: { select: { products: true, commissionRules: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ brands });
  } catch (error) {
    next(error);
  }
});

adminRouter.patch("/brands/:brandId/verification", async (req, res, next) => {
  try {
    const { status } = approvalDecisionSchema.parse(req.body);
    const existing = await prisma.brand.findUnique({ where: { id: req.params.brandId } });
    if (!existing) {
      throw new AppError("Brand not found", 404);
    }

    const updated = await prisma.brand.update({
      where: { id: existing.id },
      data: {
        verificationStatus: status as ApprovalStatus,
        verifiedAt: status === "APPROVED" ? new Date() : null,
      },
    });

    res.json({ brand: updated });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/products", async (req, res, next) => {
  try {
    const statusParam = req.query.status as string | undefined;
    const where =
      statusParam && ["PENDING", "APPROVED", "REJECTED"].includes(statusParam)
        ? { approvalStatus: statusParam as ApprovalStatus }
        : undefined;

    const products = await prisma.product.findMany({
      where,
      include: {
        brand: { select: { id: true, companyName: true } },
        commissionRules: true,
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ products });
  } catch (error) {
    next(error);
  }
});

adminRouter.patch("/products/:productId/approval", async (req, res, next) => {
  try {
    const { status } = approvalDecisionSchema.parse(req.body);
    const existing = await prisma.product.findUnique({ where: { id: req.params.productId } });
    if (!existing) {
      throw new AppError("Product not found", 404);
    }

    const updated = await prisma.product.update({
      where: { id: existing.id },
      data: { approvalStatus: status as ApprovalStatus },
    });

    res.json({ product: updated });
  } catch (error) {
    next(error);
  }
});

adminRouter.patch("/commission-rules/:ruleId/approval", async (req, res, next) => {
  try {
    const { status } = approvalDecisionSchema.parse(req.body);
    const existing = await prisma.commissionRule.findUnique({ where: { id: req.params.ruleId } });
    if (!existing) {
      throw new AppError("Commission rule not found", 404);
    }

    const updated = await prisma.commissionRule.update({
      where: { id: existing.id },
      data: { approvalStatus: status as ApprovalStatus },
    });

    res.json({ rule: updated });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/overview", async (_req, res, next) => {
  try {
    const [pendingBrands, pendingProducts, pendingRules, pendingTransactions, estimatedCommissions, pendingPayoutAgg] =
      await Promise.all([
        prisma.brand.count({ where: { verificationStatus: "PENDING" } }),
        prisma.product.count({ where: { approvalStatus: "PENDING" } }),
        prisma.commissionRule.count({ where: { approvalStatus: "PENDING" } }),
        prisma.transaction.count({ where: { status: "PENDING" } }),
        prisma.commission.count({ where: { status: "ESTIMATED" } }),
        prisma.payout.aggregate({
          where: { status: { in: ["PENDING", "PROCESSING"] } },
          _sum: { amount: true },
        }),
      ]);

    res.json({
      pendingBrands,
      pendingProducts,
      pendingRules,
      pendingTransactions,
      estimatedCommissions,
      pendingPayoutAmount: Number(pendingPayoutAgg._sum.amount ?? 0),
    });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/creators", async (_req, res, next) => {
  try {
    const creators = await prisma.user.findMany({
      where: { role: "CREATOR" },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        instagramHandle: true,
        youtubeChannelId: true,
        createdAt: true,
        _count: { select: { affiliateLinks: true, commissions: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ creators });
  } catch (error) {
    next(error);
  }
});

adminRouter.patch("/creators/:userId/status", async (req, res, next) => {
  try {
    const { status } = z.object({ status: z.enum(["ACTIVE", "SUSPENDED"]) }).parse(req.body);
    const existing = await prisma.user.findFirst({
      where: { id: req.params.userId, role: "CREATOR" },
    });
    if (!existing) {
      throw new AppError("Creator not found", 404);
    }

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: { status: status as AccountStatus },
      select: { id: true, name: true, email: true, status: true },
    });

    res.json({ creator: updated });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/transactions", async (req, res, next) => {
  try {
    const statusParam = req.query.status as string | undefined;
    const where =
      statusParam && ["PENDING", "MATCHED", "REVERSED", "DISPUTED"].includes(statusParam)
        ? { status: statusParam as TransactionStatus }
        : undefined;

    const transactions = await prisma.transaction.findMany({
      where,
      include: {
        brand: { select: { id: true, companyName: true } },
        affiliateLink: {
          select: {
            id: true,
            shortCode: true,
            creator: { select: { id: true, name: true, email: true } },
            product: { select: { id: true, title: true } },
          },
        },
        commission: true,
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ transactions });
  } catch (error) {
    next(error);
  }
});

adminRouter.post("/transactions/:transactionId/reconcile", async (req, res, next) => {
  try {
    const { shortCode } = z.object({ shortCode: z.string().min(1) }).parse(req.body);
    const tx = await prisma.transaction.findUnique({ where: { id: req.params.transactionId } });
    if (!tx) {
      throw new AppError("Transaction not found", 404);
    }

    const link = await prisma.affiliateLink.findUnique({
      where: { shortCode },
      include: { product: { select: { id: true, brandId: true } } },
    });
    if (!link || link.product.brandId !== tx.brandId) {
      throw new AppError("Matching affiliate link for this brand not found", 404);
    }

    const updatedTx = await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        affiliateLinkId: link.id,
        status: "MATCHED",
      },
    });

    const estimatedAmount = await computeEstimatedCommissionForProduct(
      link.productId,
      Number(tx.orderAmount)
    );
    let commission = null;
    if (estimatedAmount !== null) {
      commission = await prisma.commission.upsert({
        where: { transactionId: tx.id },
        create: {
          transactionId: tx.id,
          creatorId: link.creatorId,
          amount: estimatedAmount,
          currency: tx.currency,
          status: "ESTIMATED",
        },
        update: {
          amount: estimatedAmount,
          creatorId: link.creatorId,
        },
      });
    }

    res.json({ transaction: updatedTx, commission });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/commissions", async (req, res, next) => {
  try {
    const statusParam = req.query.status as string | undefined;
    const where =
      statusParam && ["ESTIMATED", "CONFIRMED", "REVERSED", "DISPUTED"].includes(statusParam)
        ? { status: statusParam as CommissionStatus }
        : undefined;

    const commissions = await prisma.commission.findMany({
      where,
      include: {
        creator: { select: { id: true, name: true, email: true } },
        transaction: {
          select: {
            externalOrderId: true,
            orderAmount: true,
            currency: true,
            brand: { select: { companyName: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ commissions });
  } catch (error) {
    next(error);
  }
});

adminRouter.patch("/commissions/:commissionId/review", async (req, res, next) => {
  try {
    const body = z
      .object({
        status: z.enum(["CONFIRMED", "REVERSED", "DISPUTED"]),
        adjustedAmount: z.coerce.number().nonnegative().optional(),
      })
      .parse(req.body);

    const existing = await prisma.commission.findUnique({ where: { id: req.params.commissionId } });
    if (!existing) {
      throw new AppError("Commission not found", 404);
    }

    const updated = await prisma.commission.update({
      where: { id: existing.id },
      data: {
        status: body.status as CommissionStatus,
        amount: body.adjustedAmount !== undefined ? body.adjustedAmount : undefined,
        reviewedBy: req.user!.id,
        reviewedAt: new Date(),
      },
    });

    if (body.status === "REVERSED" || body.status === "DISPUTED") {
      await prisma.transaction.update({
        where: { id: existing.transactionId },
        data: { status: body.status },
      });
    }

    res.json({ commission: updated });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/payouts", async (req, res, next) => {
  try {
    const statusParam = req.query.status as string | undefined;
    const where =
      statusParam && ["PENDING", "PROCESSING", "COMPLETED", "FAILED"].includes(statusParam)
        ? { status: statusParam as PayoutStatus }
        : undefined;

    const payouts = await prisma.payout.findMany({
      where,
      include: {
        creator: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ payouts });
  } catch (error) {
    next(error);
  }
});

adminRouter.patch("/payouts/:payoutId/process", async (req, res, next) => {
  try {
    const body = z
      .object({
        status: z.enum(["PROCESSING", "COMPLETED", "FAILED"]),
        referenceId: z.string().max(120).optional().or(z.literal("")),
      })
      .parse(req.body);

    const existing = await prisma.payout.findUnique({ where: { id: req.params.payoutId } });
    if (!existing) {
      throw new AppError("Payout not found", 404);
    }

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
      await prisma.notification.create({
        data: {
          userId: existing.creatorId,
          title: body.status === "COMPLETED" ? "Payout Completed" : "Payout Failed",
          body:
            body.status === "COMPLETED"
              ? `Your payout of ${existing.currency} ${Number(existing.amount).toFixed(2)} has been processed.${body.referenceId ? ` Ref: ${body.referenceId}` : ""}`
              : `Your payout of ${existing.currency} ${Number(existing.amount).toFixed(2)} could not be processed. Please verify your payment method.`,
          type: body.status === "COMPLETED" ? "PAYOUT_COMPLETED" : "PAYOUT_FAILED",
        },
      });
    }

    res.json({ payout: updated });
  } catch (error) {
    next(error);
  }
});
