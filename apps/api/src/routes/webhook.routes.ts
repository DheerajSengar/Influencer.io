import { Router } from "express";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { dispatchAutoDm, verifyMetaSignature } from "../services/metaGraph.service.js";

export const webhookRouter = Router();

/**
 * Meta Webhook Verification Handshake: GET /api/webhooks/meta
 */
webhookRouter.get("/meta", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === env.META_WEBHOOK_VERIFY_TOKEN) {
    res.status(200).send(String(challenge ?? ""));
    return;
  }

  res.status(403).json({ error: "Webhook verification failed" });
});

interface MetaCommentValue {
  id?: string;
  text?: string;
  from?: { id?: string; username?: string };
  media?: { id?: string };
}

interface MetaWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: MetaCommentValue;
    }>;
  }>;
}

/**
 * Meta Instagram Comment Event Receiver: POST /api/webhooks/meta
 */
webhookRouter.post("/meta", async (req, res, next) => {
  try {
    const signature = req.header("x-hub-signature-256");
    const rawBody = JSON.stringify(req.body ?? {});
    if (!verifyMetaSignature(rawBody, signature)) {
      res.status(401).json({ error: "Invalid Meta webhook signature" });
      return;
    }

    const payload = req.body as MetaWebhookPayload;
    const processed: Array<Record<string, unknown>> = [];

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== "comments" || !change.value?.text || !change.value?.media?.id) {
          continue;
        }

        const mediaId = change.value.media.id;
        const commentId = change.value.id ?? `comment_${Date.now()}`;
        const commenterId = change.value.from?.id ?? "unknown_user";
        const commentText = change.value.text;

        const configs = await prisma.autoDmConfig.findMany({
          where: { instagramMediaId: mediaId, isActive: true },
          include: { affiliateLink: { select: { shortCode: true, isActive: true } } },
        });

        for (const config of configs) {
          if (!config.affiliateLink.isActive) continue;

          const outcome = await dispatchAutoDm({
            commentId,
            commenterId,
            commentText,
            triggerKeywords: config.triggerKeywords,
            publicReplyText: config.publicReplyText,
            dmTemplateText: config.dmTemplateText,
            shortCode: config.affiliateLink.shortCode,
          });

          processed.push({
            configId: config.id,
            mediaId,
            commentId,
            ...outcome,
          });
        }
      }
    }

    res.status(200).json({ received: true, processed });
  } catch (error) {
    next(error);
  }
});
