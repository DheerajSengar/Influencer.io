import { Router } from "express";
import { ApprovalStatus } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { prisma } from "../config/prisma.js";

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
