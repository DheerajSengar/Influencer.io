import { Router } from "express";
import { ApprovalStatus, CommissionType } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { prisma } from "../config/prisma.js";
import { bucketClicksByDay, getSinceDate, parseDaysParam } from "../utils/analytics.js";
import { computeEstimatedCommissionForProduct } from "../utils/commission.js";

export const brandRouter = Router();

brandRouter.use(authenticate, requireRole("BRAND"));

const brandProfileSchema = z.object({
  companyName: z.string().min(2).max(120),
  website: z.string().url().optional().or(z.literal("")),
  description: z.string().max(1000).optional().or(z.literal("")),
  logoUrl: z.string().url().optional().or(z.literal("")),
});

const productSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(2000).optional().or(z.literal("")),
  price: z.coerce.number().positive(),
  currency: z.string().min(3).max(3).default("USD"),
  productUrl: z.string().url(),
  imageUrl: z.string().url().optional().or(z.literal("")),
  category: z.string().max(80).optional().or(z.literal("")),
});

const bulkImportSchema = z.object({
  products: z.array(productSchema).min(1).max(50),
});

const commissionRuleSchema = z
  .object({
    productId: z.string().min(1),
    type: z.enum(["PERCENTAGE", "FIXED"]).default("PERCENTAGE"),
    rate: z.coerce.number().positive(),
    cookieWindowDays: z.coerce.number().int().min(1).max(365).default(30),
  })
  .refine((data) => (data.type === "PERCENTAGE" ? data.rate <= 100 : true), {
    message: "Percentage rate cannot exceed 100",
    path: ["rate"],
  });

async function getBrandByUserId(userId: string) {
  const brand = await prisma.brand.findUnique({ where: { userId } });
  if (!brand) {
    throw new AppError("Brand profile not found", 404);
  }
  return brand;
}

function assertBrandApproved(verificationStatus: ApprovalStatus) {
  if (verificationStatus !== "APPROVED") {
    throw new AppError("Brand must be approved by an admin before managing products or commission rules", 403);
  }
}

brandRouter.get("/profile", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const [totalProducts, approvedProducts, pendingRules] = await Promise.all([
      prisma.product.count({ where: { brandId: brand.id } }),
      prisma.product.count({ where: { brandId: brand.id, approvalStatus: "APPROVED" } }),
      prisma.commissionRule.count({ where: { brandId: brand.id, approvalStatus: "PENDING" } }),
    ]);

    res.json({
      brand,
      stats: { totalProducts, approvedProducts, pendingRules },
    });
  } catch (error) {
    next(error);
  }
});

brandRouter.put("/profile", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const body = brandProfileSchema.parse(req.body);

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

brandRouter.get("/products", async (req, res, next) => {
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

brandRouter.post("/products", async (req, res, next) => {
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

brandRouter.post("/products/import", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    assertBrandApproved(brand.verificationStatus);
    const body = bulkImportSchema.parse(req.body);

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

brandRouter.patch("/products/:productId", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    assertBrandApproved(brand.verificationStatus);

    const existing = await prisma.product.findFirst({
      where: { id: req.params.productId, brandId: brand.id },
    });
    if (!existing) {
      throw new AppError("Product not found", 404);
    }

    const body = productSchema.partial().parse(req.body);
    const updated = await prisma.product.update({
      where: { id: existing.id },
      data: {
        ...body,
        currency: body.currency ? body.currency.toUpperCase() : undefined,
        description: body.description === "" ? null : body.description,
        imageUrl: body.imageUrl === "" ? null : body.imageUrl,
        category: body.category === "" ? null : body.category,
        approvalStatus: "PENDING",
      },
    });

    res.json({ product: updated });
  } catch (error) {
    next(error);
  }
});

brandRouter.delete("/products/:productId", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const existing = await prisma.product.findFirst({
      where: { id: req.params.productId, brandId: brand.id },
    });
    if (!existing) {
      throw new AppError("Product not found", 404);
    }

    await prisma.product.delete({ where: { id: existing.id } });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

brandRouter.get("/commission-rules", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const rules = await prisma.commissionRule.findMany({
      where: { brandId: brand.id },
      include: {
        product: { select: { id: true, title: true, price: true, currency: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ rules });
  } catch (error) {
    next(error);
  }
});

brandRouter.post("/commission-rules", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    assertBrandApproved(brand.verificationStatus);
    const body = commissionRuleSchema.parse(req.body);

    const product = await prisma.product.findFirst({
      where: { id: body.productId, brandId: brand.id },
    });
    if (!product) {
      throw new AppError("Product not found for this brand", 404);
    }

    const rule = await prisma.commissionRule.create({
      data: {
        brandId: brand.id,
        productId: product.id,
        type: body.type as CommissionType,
        rate: body.rate,
        cookieWindowDays: body.cookieWindowDays,
      },
      include: {
        product: { select: { id: true, title: true, price: true, currency: true } },
      },
    });

    res.status(201).json({ rule });
  } catch (error) {
    next(error);
  }
});

brandRouter.delete("/commission-rules/:ruleId", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const existing = await prisma.commissionRule.findFirst({
      where: { id: req.params.ruleId, brandId: brand.id },
    });
    if (!existing) {
      throw new AppError("Commission rule not found", 404);
    }

    await prisma.commissionRule.delete({ where: { id: existing.id } });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

brandRouter.get("/analytics", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const days = parseDaysParam(req.query.days, 30);
    const since = getSinceDate(days);

    const clicks = await prisma.clickLog.findMany({
      where: {
        affiliateLink: { product: { brandId: brand.id } },
        clickedAt: { gte: since },
      },
      select: {
        clickedAt: true,
        affiliateLink: {
          select: {
            product: { select: { id: true, title: true } },
          },
        },
      },
    });

    const byProductMap = new Map<string, { productId: string; title: string; clicks: number }>();
    for (const c of clicks) {
      const prod = c.affiliateLink.product;
      const current = byProductMap.get(prod.id) ?? { productId: prod.id, title: prod.title, clicks: 0 };
      current.clicks += 1;
      byProductMap.set(prod.id, current);
    }

    res.json({
      days,
      totalClicks: clicks.length,
      dailyClicks: bucketClicksByDay(
        clicks.map((c) => c.clickedAt),
        days
      ),
      byProduct: Array.from(byProductMap.values()).sort((a, b) => b.clicks - a.clicks),
    });
  } catch (error) {
    next(error);
  }
});

const saleItemSchema = z.object({
  externalOrderId: z.string().min(1).max(120),
  orderAmount: z.coerce.number().positive(),
  currency: z.string().min(3).max(3).default("USD"),
  purchasedAt: z.string().datetime().optional(),
  shortCode: z.string().optional().or(z.literal("")),
  clickId: z.string().optional().or(z.literal("")),
});

const uploadSalesSchema = z.object({
  sales: z.array(saleItemSchema).min(1).max(100),
});

brandRouter.get("/sales", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const transactions = await prisma.transaction.findMany({
      where: { brandId: brand.id },
      include: {
        affiliateLink: {
          select: {
            shortCode: true,
            creator: { select: { name: true, email: true } },
            product: { select: { title: true } },
          },
        },
        commission: { select: { id: true, amount: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ transactions });
  } catch (error) {
    next(error);
  }
});

brandRouter.post("/sales/upload", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    assertBrandApproved(brand.verificationStatus);
    const { sales } = uploadSalesSchema.parse(req.body);

    const results = [];
    for (const item of sales) {
      let matchedLink = null;
      if (item.clickId) {
        const click = await prisma.clickLog.findUnique({
          where: { id: item.clickId },
          include: { affiliateLink: { include: { product: true } } },
        });
        if (click?.affiliateLink.product.brandId === brand.id) {
          matchedLink = click.affiliateLink;
        }
      }
      if (!matchedLink && item.shortCode) {
        const link = await prisma.affiliateLink.findUnique({
          where: { shortCode: item.shortCode },
          include: { product: true },
        });
        if (link?.product.brandId === brand.id) {
          matchedLink = link;
        }
      }

      const tx = await prisma.transaction.upsert({
        where: {
          brandId_externalOrderId: {
            brandId: brand.id,
            externalOrderId: item.externalOrderId,
          },
        },
        create: {
          brandId: brand.id,
          affiliateLinkId: matchedLink?.id ?? null,
          externalOrderId: item.externalOrderId,
          orderAmount: item.orderAmount,
          currency: item.currency.toUpperCase(),
          status: matchedLink ? "MATCHED" : "PENDING",
          purchasedAt: item.purchasedAt ? new Date(item.purchasedAt) : new Date(),
        },
        update: {
          affiliateLinkId: matchedLink?.id ?? undefined,
          orderAmount: item.orderAmount,
          status: matchedLink ? "MATCHED" : undefined,
        },
      });

      if (matchedLink) {
        const estimatedAmount = await computeEstimatedCommissionForProduct(
          matchedLink.productId,
          item.orderAmount
        );
        if (estimatedAmount !== null) {
          await prisma.commission.upsert({
            where: { transactionId: tx.id },
            create: {
              transactionId: tx.id,
              creatorId: matchedLink.creatorId,
              amount: estimatedAmount,
              currency: item.currency.toUpperCase(),
              status: "ESTIMATED",
            },
            update: {},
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

brandRouter.get("/reports", async (req, res, next) => {
  try {
    const brand = await getBrandByUserId(req.user!.id);
    const transactions = await prisma.transaction.findMany({
      where: { brandId: brand.id },
      include: {
        affiliateLink: {
          select: {
            product: { select: { id: true, title: true } },
          },
        },
        commission: { select: { amount: true, status: true } },
      },
      orderBy: { purchasedAt: "desc" },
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
      if (tx.commission) {
        const commAmt = Number(tx.commission.amount);
        if (tx.commission.status === "ESTIMATED") estimatedCommissions += commAmt;
        if (tx.commission.status === "CONFIRMED") confirmedCommissions += commAmt;
      }

      if (tx.affiliateLink?.product) {
        const p = tx.affiliateLink.product;
        const curr = byProduct.get(p.id) ?? { title: p.title, orders: 0, revenue: 0, commissions: 0 };
        curr.orders += 1;
        curr.revenue += amount;
        curr.commissions += tx.commission ? Number(tx.commission.amount) : 0;
        byProduct.set(p.id, curr);
      }
    }

    res.json({
      summary: {
        totalOrders: transactions.length,
        matchedOrders,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        estimatedCommissions: Math.round(estimatedCommissions * 100) / 100,
        confirmedCommissions: Math.round(confirmedCommissions * 100) / 100,
      },
      byProduct: Array.from(byProduct.values()).sort((a, b) => b.revenue - a.revenue),
    });
  } catch (error) {
    next(error);
  }
});
