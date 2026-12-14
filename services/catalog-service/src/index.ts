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
  errorHandler,
  extractGatewayContext,
  requireAuth,
  requireRole,
} from "@influencer-io/shared";
import { ApprovalStatus, CommissionType, LinkPlatform, Prisma } from "./generated/prisma/index.js";
import { prisma } from "./prisma.js";

const app = express();
const PORT = Number(process.env.PORT ?? 4002);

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
  res.json({ status: "ok", service: "catalog-service", database });
});

/* ---------------- Internal Service-to-Service Endpoints ---------------- */

app.post("/internal/brands", async (req, res, next) => {
  try {
    const body = z
      .object({
        userId: z.string().min(1),
        ownerName: z.string().default("Brand Owner"),
        ownerEmail: z.string().default(""),
        companyName: z.string().min(1),
        website: z.string().nullable().optional(),
      })
      .parse(req.body);

    const brand = await prisma.brand.upsert({
      where: { userId: body.userId },
      create: {
        userId: body.userId,
        ownerName: body.ownerName,
        ownerEmail: body.ownerEmail,
        companyName: body.companyName,
        website: body.website ?? null,
      },
      update: {},
    });
    res.status(201).json({ brand });
  } catch (error) {
    next(error);
  }
});

app.get("/internal/links/:shortCode", async (req, res, next) => {
  try {
    const link = await prisma.affiliateLink.findUnique({
      where: { shortCode: String(req.params.shortCode) },
      include: {
        product: {
          select: {
            id: true,
            brandId: true,
            title: true,
            isActive: true,
            commissionRules: {
              where: { approvalStatus: "APPROVED" },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        },
      },
    });
    if (!link) {
      res.status(404).json({ error: "Link not found" });
      return;
    }
    res.json({ link });
  } catch (error) {
    next(error);
  }
});

app.get("/internal/links-match", async (req, res, next) => {
  try {
    const brandId = String(req.query.brandId ?? "");
    const shortCode = req.query.shortCode ? String(req.query.shortCode) : undefined;
    const couponCode = req.query.couponCode ? String(req.query.couponCode) : undefined;
    const productId = req.query.productId ? String(req.query.productId) : undefined;

    let matched = null;
    if (shortCode) {
      matched = await prisma.affiliateLink.findFirst({
        where: { shortCode, product: { brandId } },
        include: {
          product: {
            include: {
              brand: { select: { companyName: true } },
              commissionRules: {
                where: { approvalStatus: "APPROVED" },
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
          },
        },
      });
    }
    if (!matched && couponCode) {
      matched = await prisma.affiliateLink.findFirst({
        where: { couponCode, product: { brandId } },
        include: {
          product: {
            include: {
              brand: { select: { companyName: true } },
              commissionRules: {
                where: { approvalStatus: "APPROVED" },
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
          },
        },
      });
    }
    if (!matched && productId) {
      matched = await prisma.affiliateLink.findFirst({
        where: { productId, product: { brandId }, isActive: true },
        orderBy: { createdAt: "desc" },
        include: {
          product: {
            include: {
              brand: { select: { companyName: true } },
              commissionRules: {
                where: { approvalStatus: "APPROVED" },
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
          },
        },
      });
    }

    res.json({ link: matched });
  } catch (error) {
    next(error);
  }
});

/* ---------------- Brand Portal Endpoints ---------------- */

async function getBrandByUserId(userId: string) {
  const brand = await prisma.brand.findUnique({ where: { userId } });
  if (!brand) throw new AppError("Brand profile not found", 404);
  return brand;
}

function assertBrandApproved(status: ApprovalStatus) {
  if (status !== "APPROVED") {
    throw new AppError("Brand must be approved by an admin before managing products or rules", 403);
  }
}

const productSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(2000).optional().or(z.literal("")),
  price: z.coerce.number().positive(),
  currency: z.string().min(3).max(3).default("USD"),
  productUrl: z.string().url(),
  imageUrl: z.string().url().optional().or(z.literal("")),
  category: z.string().max(80).optional().or(z.literal("")),
});

app.get("/api/brand/profile", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const [totalProducts, approvedProducts, pendingRules] = await Promise.all([
      prisma.product.count({ where: { brandId: brand.id } }),
      prisma.product.count({ where: { brandId: brand.id, approvalStatus: "APPROVED" } }),
      prisma.commissionRule.count({ where: { brandId: brand.id, approvalStatus: "PENDING" } }),
    ]);
    res.json({ brand, stats: { totalProducts, approvedProducts, pendingRules } });
  } catch (error) {
    next(error);
  }
});

app.put("/api/brand/profile", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const body = z
      .object({
        companyName: z.string().min(2).max(120),
        website: z.string().url().optional().or(z.literal("")),
        description: z.string().max(1000).optional().or(z.literal("")),
        logoUrl: z.string().url().optional().or(z.literal("")),
      })
      .parse(req.body);

    const updated = await prisma.brand.update({
      where: { id: brand.id },
      data: {
        companyName: body.companyName,
        website: body.website || null,
        description: body.description || null,
        logoUrl: body.logoUrl || null,
      },
    });
    res.json({ brand: updated });
  } catch (error) {
    next(error);
  }
});

app.get("/api/brand/products", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const products = await prisma.product.findMany({
      where: { brandId: brand.id },
      include: { commissionRules: { orderBy: { createdAt: "desc" } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ products });
  } catch (error) {
    next(error);
  }
});

app.post("/api/brand/products", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    assertBrandApproved(brand.verificationStatus);
    const body = productSchema.parse(req.body);

    const product = await prisma.product.create({
      data: {
        brandId: brand.id,
        title: body.title,
        description: body.description || null,
        price: body.price,
        currency: body.currency.toUpperCase(),
        productUrl: body.productUrl,
        imageUrl: body.imageUrl || null,
        category: body.category || null,
      },
    });
    res.status(201).json({ product });
  } catch (error) {
    next(error);
  }
});

app.post("/api/brand/products/import", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    assertBrandApproved(brand.verificationStatus);
    const body = z.object({ products: z.array(productSchema).min(1).max(50) }).parse(req.body);

    const created = await prisma.$transaction(
      body.products.map((item) =>
        prisma.product.create({
          data: {
            brandId: brand.id,
            title: item.title,
            description: item.description || null,
            price: item.price,
            currency: item.currency.toUpperCase(),
            productUrl: item.productUrl,
            imageUrl: item.imageUrl || null,
            category: item.category || null,
          },
        })
      )
    );
    res.status(201).json({ importedCount: created.length, products: created });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/brand/products/:productId", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const existing = await prisma.product.findFirst({
      where: { id: String(req.params.productId), brandId: brand.id },
    });
    if (!existing) throw new AppError("Product not found", 404);
    await prisma.product.delete({ where: { id: existing.id } });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

app.get("/api/brand/commission-rules", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const rules = await prisma.commissionRule.findMany({
      where: { brandId: brand.id },
      include: { product: { select: { id: true, title: true, price: true, currency: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ rules });
  } catch (error) {
    next(error);
  }
});

app.post("/api/brand/commission-rules", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    assertBrandApproved(brand.verificationStatus);
    const body = z
      .object({
        productId: z.string().min(1),
        type: z.enum(["PERCENTAGE", "FIXED"]).default("PERCENTAGE"),
        rate: z.coerce.number().positive(),
        cookieWindowDays: z.coerce.number().int().min(1).max(365).default(30),
      })
      .refine((d) => (d.type === "PERCENTAGE" ? d.rate <= 100 : true), {
        message: "Percentage rate cannot exceed 100",
        path: ["rate"],
      })
      .parse(req.body);

    const product = await prisma.product.findFirst({
      where: { id: body.productId, brandId: brand.id },
    });
    if (!product) throw new AppError("Product not found for this brand", 404);

    const rule = await prisma.commissionRule.create({
      data: {
        brandId: brand.id,
        productId: product.id,
        type: body.type as CommissionType,
        rate: body.rate,
        cookieWindowDays: body.cookieWindowDays,
      },
      include: { product: { select: { id: true, title: true, price: true, currency: true } } },
    });
    res.status(201).json({ rule });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/brand/commission-rules/:ruleId", requireAuth, requireRole("BRAND"), async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const existing = await prisma.commissionRule.findFirst({
      where: { id: String(req.params.ruleId), brandId: brand.id },
    });
    if (!existing) throw new AppError("Commission rule not found", 404);
    await prisma.commissionRule.delete({ where: { id: existing.id } });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

/* ---------------- Creator Catalog & Link Endpoints (9.3) ---------------- */

app.get("/api/creator/catalog", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const search = (req.query.search as string | undefined)?.trim();
    const category = (req.query.category as string | undefined)?.trim();

    const where: Prisma.ProductWhereInput = {
      approvalStatus: "APPROVED",
      isActive: true,
      brand: { verificationStatus: "APPROVED" },
    };
    if (category) where.category = { equals: category, mode: "insensitive" };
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

app.get("/api/creator/links", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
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
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ links });
  } catch (error) {
    next(error);
  }
});

app.post("/api/creator/links", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const body = z
      .object({
        productId: z.string().min(1),
        platform: z.enum(["INSTAGRAM", "YOUTUBE", "WEB"]).default("INSTAGRAM"),
        videoId: z.string().max(120).optional().or(z.literal("")),
        couponCode: z.string().max(40).optional().or(z.literal("")),
        utmSource: z.string().max(60).optional().or(z.literal("")),
        utmMedium: z.string().max(60).optional().or(z.literal("")),
        utmCampaign: z.string().max(80).optional().or(z.literal("")),
      })
      .parse(req.body);

    const product = await prisma.product.findFirst({
      where: {
        id: body.productId,
        approvalStatus: "APPROVED",
        isActive: true,
        brand: { verificationStatus: "APPROVED" },
      },
    });
    if (!product) throw new AppError("Approved product not found", 404);

    const shortCode = crypto.randomBytes(4).toString("hex");
    const target = new URL(product.productUrl);
    const effectiveSource = body.utmSource || body.platform.toLowerCase();
    target.searchParams.set("utm_source", effectiveSource);
    if (body.utmMedium) target.searchParams.set("utm_medium", body.utmMedium);
    if (body.utmCampaign) target.searchParams.set("utm_campaign", body.utmCampaign);

    const link = await prisma.affiliateLink.create({
      data: {
        creatorId: req.user!.id,
        creatorName: req.user!.name,
        productId: product.id,
        shortCode,
        targetUrl: target.toString(),
        platform: body.platform as LinkPlatform,
        videoId: body.videoId || null,
        couponCode: body.couponCode || null,
        utmSource: effectiveSource,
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
      },
    });
    res.status(201).json({ link });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/creator/links/:linkId", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const existing = await prisma.affiliateLink.findFirst({
      where: { id: String(req.params.linkId), creatorId: req.user!.id },
    });
    if (!existing) throw new AppError("Affiliate link not found", 404);
    const updated = await prisma.affiliateLink.update({
      where: { id: existing.id },
      data: { isActive },
    });
    res.json({ link: updated });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/creator/links/:linkId", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const existing = await prisma.affiliateLink.findFirst({
      where: { id: String(req.params.linkId), creatorId: req.user!.id },
    });
    if (!existing) throw new AppError("Affiliate link not found", 404);
    await prisma.affiliateLink.delete({ where: { id: existing.id } });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

/* ---------------- Admin Brand & Catalog Approvals ---------------- */

const approvalDecisionSchema = z.object({ status: z.enum(["APPROVED", "REJECTED"]) });

app.get("/api/admin/brands", requireAuth, requireRole("ADMIN"), async (_req, res, next) => {
  try {
    const brands = await prisma.brand.findMany({
      include: { _count: { select: { products: true, commissionRules: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({
      brands: brands.map((b) => ({
        ...b,
        user: { name: b.ownerName, email: b.ownerEmail },
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/admin/brands/:brandId/verification", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const { status } = approvalDecisionSchema.parse(req.body);
    const updated = await prisma.brand.update({
      where: { id: String(req.params.brandId) },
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

app.get("/api/admin/products", requireAuth, requireRole("ADMIN"), async (_req, res, next) => {
  try {
    const products = await prisma.product.findMany({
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

app.patch("/api/admin/products/:productId/approval", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const { status } = approvalDecisionSchema.parse(req.body);
    const updated = await prisma.product.update({
      where: { id: String(req.params.productId) },
      data: { approvalStatus: status as ApprovalStatus },
    });
    res.json({ product: updated });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/admin/commission-rules/:ruleId/approval", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const { status } = approvalDecisionSchema.parse(req.body);
    const updated = await prisma.commissionRule.update({
      where: { id: String(req.params.ruleId) },
      data: { approvalStatus: status as ApprovalStatus },
    });
    res.json({ rule: updated });
  } catch (error) {
    next(error);
  }
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[catalog-service] listening on http://localhost:${PORT}`);
});
