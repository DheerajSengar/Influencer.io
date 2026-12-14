import crypto from "node:crypto";

const BOT_PATTERN = /(bot|crawler|spider|headless|curl|wget|python-requests|postman|insomnia|facebookexternalhit|whatsapp|slurp)/i;

export function isBotUserAgent(userAgent: string | undefined): boolean {
  if (!userAgent) return false;
  return BOT_PATTERN.test(userAgent);
}

export function verifyMetaSignature(rawBody: string, signatureHeader: string | undefined): boolean {
  const secret = process.env.META_APP_SECRET ?? "";
  if (!secret) return true;
  if (!signatureHeader?.startsWith("sha256=")) return false;

  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const expectedBuf = Buffer.from(expected);
  const actualBuf = Buffer.from(signatureHeader);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function matchesTriggerKeywords(commentText: string, keywords: string[]): string | null {
  const normalized = commentText.toLowerCase();
  for (const kw of keywords) {
    const trimmed = kw.trim().toLowerCase();
    if (trimmed && normalized.includes(trimmed)) {
      return kw.trim();
    }
  }
  return null;
}

/**
 * 9.4: Whole-word, case-insensitive keyword matcher for YouTube comments
 */
export function matchesWholeWordKeyword(commentText: string, keywords: string[]): string | null {
  for (const kw of keywords) {
    const trimmed = kw.trim();
    if (!trimmed) continue;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    if (regex.test(commentText)) {
      return trimmed;
    }
  }
  return null;
}

export function renderDmTemplate(template: string, trackingUrl: string): string {
  if (template.includes("{{link}}")) {
    return template.replaceAll("{{link}}", trackingUrl);
  }
  return `${template}\n${trackingUrl}`;
}

export function pickRotatingReply(templates: string[], seedIndex: number, trackingUrl: string): string {
  const valid = templates.map((t) => t.trim()).filter(Boolean);
  const chosen = valid.length > 0 ? valid[seedIndex % valid.length] : "Here is the link: {{link}}";
  return renderDmTemplate(chosen, trackingUrl);
}

export async function fetchInstagramMedia(instagramId: string | null) {
  const token = process.env.META_ACCESS_TOKEN ?? "";
  if (!token || !instagramId) {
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

  const res = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(instagramId)}/media?fields=id,caption,media_type,permalink,timestamp&limit=20&access_token=${encodeURIComponent(token)}`
  );
  if (!res.ok) throw new Error(`Meta Graph API media fetch failed (${res.status})`);
  const json = (await res.json()) as {
    data?: Array<{ id: string; caption?: string; media_type?: string; permalink?: string; timestamp?: string }>;
  };
  return (json.data ?? []).map((item) => ({
    id: item.id,
    caption: item.caption ?? "(No caption)",
    mediaType: item.media_type ?? "IMAGE",
    permalink: item.permalink ?? "",
    timestamp: item.timestamp ?? new Date().toISOString(),
  }));
}

export async function sendMetaReplyAndDm(params: {
  commentId: string;
  commenterId: string;
  publicReplyText: string;
  dmMessage: string;
}) {
  const token = process.env.META_ACCESS_TOKEN ?? "";
  if (!token) {
    return {
      replyStatus: "SIMULATED",
      dmStatus: "SIMULATED",
    };
  }

  const [replyRes, dmRes] = await Promise.all([
    fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(params.commentId)}/replies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: params.publicReplyText, access_token: token }),
    }),
    fetch(`https://graph.facebook.com/v21.0/me/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient: { id: params.commenterId },
        message: { text: params.dmMessage },
        access_token: token,
      }),
    }),
  ]);

  return {
    replyStatus: replyRes.ok ? "SENT" : "FAILED",
    dmStatus: dmRes.ok ? "SENT" : "FAILED",
  };
}
