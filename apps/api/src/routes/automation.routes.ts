import { Router } from "express";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { prisma } from "../config/prisma.js";
import { dispatchAutoDm, fetchInstagramMedia } from "../services/metaGraph.service.js";

export const automationRouter = Router();

automationRouter.use(authenticate, requireRole("CREATOR"));

const createAutomationSchema = z.object({
  affiliateLinkId: z.string().min(1),
  instagramMediaId: z.string().min(1),
  mediaCaption: z.string().max(500).optional().or(z.literal("")),
  triggerKeywords: z.array(z.string().min(1).max(40)).min(1).max(20),
  publicReplyText: z.string().min(1).max(300),
  dmTemplateText: z.string().min(1).max(1000),
});

automationRouter.get("/media", async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { instagramId: true, instagramHandle: true },
    });

    const media = await fetchInstagramMedia(user?.instagramId ?? null);
    res.json({
      instagramHandle: user?.instagramHandle ?? null,
      media,
    });
  } catch (error) {
    next(error);
  }
});

automationRouter.get("/", async (req, res, next) => {
  try {
    const automations = await prisma.autoDmConfig.findMany({
      where: { creatorId: req.user!.id },
      include: {
        affiliateLink: {
          select: {
            id: true,
            shortCode: true,
            product: { select: { title: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ automations });
  } catch (error) {
    next(error);
  }
});

automationRouter.post("/", async (req, res, next) => {
  try {
    const body = createAutomationSchema.parse(req.body);

    const link = await prisma.affiliateLink.findFirst({
      where: { id: body.affiliateLinkId, creatorId: req.user!.id },
    });
    if (!link) {
      throw new AppError("Affiliate link not found for this creator", 404);
    }

    const automation = await prisma.autoDmConfig.create({
      data: {
        creatorId: req.user!.id,
        affiliateLinkId: link.id,
        instagramMediaId: body.instagramMediaId,
        mediaCaption: body.mediaCaption || null,
        triggerKeywords: body.triggerKeywords.map((k) => k.trim()).filter(Boolean),
        publicReplyText: body.publicReplyText,
        dmTemplateText: body.dmTemplateText,
      },
      include: {
        affiliateLink: {
          select: {
            id: true,
            shortCode: true,
            product: { select: { title: true } },
          },
        },
      },
    });

    res.status(201).json({ automation });
  } catch (error) {
    next(error);
  }
});

automationRouter.patch("/:configId", async (req, res, next) => {
  try {
    const body = z.object({ isActive: z.boolean() }).parse(req.body);
    const existing = await prisma.autoDmConfig.findFirst({
      where: { id: req.params.configId, creatorId: req.user!.id },
    });
    if (!existing) {
      throw new AppError("Automation config not found", 404);
    }

    const updated = await prisma.autoDmConfig.update({
      where: { id: existing.id },
      data: { isActive: body.isActive },
    });
    res.json({ automation: updated });
  } catch (error) {
    next(error);
  }
});

automationRouter.delete("/:configId", async (req, res, next) => {
  try {
    const existing = await prisma.autoDmConfig.findFirst({
      where: { id: req.params.configId, creatorId: req.user!.id },
    });
    if (!existing) {
      throw new AppError("Automation config not found", 404);
    }

    await prisma.autoDmConfig.delete({ where: { id: existing.id } });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

automationRouter.post("/:configId/simulate", async (req, res, next) => {
  try {
    const { commentText } = z.object({ commentText: z.string().min(1) }).parse(req.body);
    const config = await prisma.autoDmConfig.findFirst({
      where: { id: req.params.configId, creatorId: req.user!.id },
      include: { affiliateLink: { select: { shortCode: true } } },
    });
    if (!config) {
      throw new AppError("Automation config not found", 404);
    }

    const result = await dispatchAutoDm({
      commentId: `sim_comment_${Date.now()}`,
      commenterId: "sim_ig_user_001",
      commentText,
      triggerKeywords: config.triggerKeywords,
      publicReplyText: config.publicReplyText,
      dmTemplateText: config.dmTemplateText,
      shortCode: config.affiliateLink.shortCode,
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});
