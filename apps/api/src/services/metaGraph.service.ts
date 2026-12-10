import crypto from "node:crypto";
import { env } from "../config/env.js";

export interface InstagramMediaItem {
  id: string;
  caption: string;
  mediaType: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM" | "REELS";
  permalink: string;
  timestamp: string;
}

export interface DeliveryResult {
  delivered: boolean;
  mode: "live" | "simulated";
  detail?: string;
}

const META_GRAPH_BASE = "https://graph.facebook.com/v21.0";

export function verifyMetaSignature(rawBody: string, signatureHeader: string | undefined): boolean {
  if (!env.META_APP_SECRET) return true;
  if (!signatureHeader?.startsWith("sha256=")) return false;

  const expected =
    "sha256=" +
    crypto.createHmac("sha256", env.META_APP_SECRET).update(rawBody).digest("hex");

  const expectedBuf = Buffer.from(expected);
  const actualBuf = Buffer.from(signatureHeader);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Fetches recent Instagram Posts / Reels for a connected IG account.
 * Falls back to sample media items in local dev when META_ACCESS_TOKEN is unset.
 */
export async function fetchInstagramMedia(instagramId: string | null): Promise<InstagramMediaItem[]> {
  if (!env.META_ACCESS_TOKEN || !instagramId) {
    return [
      {
        id: "ig_reel_demo_101",
        caption: "Morning skincare routine! Comment LINK for my favorite serum",
        mediaType: "REELS",
        permalink: "https://instagram.com/reel/demo101",
        timestamp: new Date().toISOString(),
      },
      {
        id: "ig_post_demo_102",
        caption: "Top 3 desk accessories for creators — comment BUY for links",
        mediaType: "CAROUSEL_ALBUM",
        permalink: "https://instagram.com/p/demo102",
        timestamp: new Date(Date.now() - 86400000).toISOString(),
      },
    ];
  }

  const url = `${META_GRAPH_BASE}/${encodeURIComponent(instagramId)}/media?fields=id,caption,media_type,permalink,timestamp&limit=20&access_token=${encodeURIComponent(env.META_ACCESS_TOKEN)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Meta Graph API media fetch failed (${res.status})`);
  }
  const json = (await res.json()) as {
    data?: Array<{
      id: string;
      caption?: string;
      media_type?: InstagramMediaItem["mediaType"];
      permalink?: string;
      timestamp?: string;
    }>;
  };

  return (json.data ?? []).map((item) => ({
    id: item.id,
    caption: item.caption ?? "(No caption)",
    mediaType: item.media_type ?? "IMAGE",
    permalink: item.permalink ?? "",
    timestamp: item.timestamp ?? new Date().toISOString(),
  }));
}

export async function sendPublicCommentReply(commentId: string, message: string): Promise<DeliveryResult> {
  if (!env.META_ACCESS_TOKEN) {
    console.info(`[Meta Sim] Public reply to comment ${commentId}: "${message}"`);
    return { delivered: true, mode: "simulated", detail: message };
  }

  const res = await fetch(`${META_GRAPH_BASE}/${encodeURIComponent(commentId)}/replies`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, access_token: env.META_ACCESS_TOKEN }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Meta comment reply failed (${res.status}): ${errText}`);
  }
  return { delivered: true, mode: "live" };
}

export async function sendInstagramDm(recipientUserId: string, message: string): Promise<DeliveryResult> {
  if (!env.META_ACCESS_TOKEN) {
    console.info(`[Meta Sim] DM to user ${recipientUserId}: "${message}"`);
    return { delivered: true, mode: "simulated", detail: message };
  }

  const res = await fetch(`${META_GRAPH_BASE}/me/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipient: { id: recipientUserId },
      message: { text: message },
      access_token: env.META_ACCESS_TOKEN,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Meta DM send failed (${res.status}): ${errText}`);
  }
  return { delivered: true, mode: "live" };
}

export function renderDmTemplate(template: string, trackingUrl: string): string {
  if (template.includes("{{link}}")) {
    return template.replaceAll("{{link}}", trackingUrl);
  }
  return `${template}\n${trackingUrl}`;
}

export function matchesTriggerKeywords(commentText: string, keywords: string[]): string | null {
  const normalized = commentText.toLowerCase();
  for (const kw of keywords) {
    const trimmed = kw.trim().toLowerCase();
    if (trimmed && normalized.includes(trimmed)) {
      return kw;
    }
  }
  return null;
}

export async function dispatchAutoDm(params: {
  commentId: string;
  commenterId: string;
  commentText: string;
  triggerKeywords: string[];
  publicReplyText: string;
  dmTemplateText: string;
  shortCode: string;
}) {
  const matchedKeyword = matchesTriggerKeywords(params.commentText, params.triggerKeywords);
  if (!matchedKeyword) {
    return { matched: false as const, matchedKeyword: null };
  }

  const trackingUrl = `${env.PUBLIC_API_URL.replace(/\/$/, "")}/r/${params.shortCode}`;
  const dmMessage = renderDmTemplate(params.dmTemplateText, trackingUrl);

  const [replyResult, dmResult] = await Promise.all([
    sendPublicCommentReply(params.commentId, params.publicReplyText),
    sendInstagramDm(params.commenterId, dmMessage),
  ]);

  return {
    matched: true as const,
    matchedKeyword,
    trackingUrl,
    dmMessage,
    replyResult,
    dmResult,
  };
}
