import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import {
  AppError,
  decryptToken,
  encryptToken,
  publishDomainEvent,
  requireAuth,
  requireRole,
} from "@influencer-io/shared";
import { prisma } from "../prisma.js";

export const socialRouter = Router();

const pendingStates = new Map<string, { userId: string; scopes: string[]; createdAt: number }>();

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? "";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? "";
const GOOGLE_REDIRECT_URI =
  process.env.GOOGLE_REDIRECT_URI ?? "http://localhost:4000/api/social/youtube/callback";
const WEB_APP_URL = process.env.WEB_APP_URL ?? "http://localhost:3000";

function buildYoutubeScopes(includeReplyScope: boolean): string[] {
  const scopes = [
    "https://www.googleapis.com/auth/youtube.readonly",
    "https://www.googleapis.com/auth/yt-analytics.readonly",
  ];
  if (includeReplyScope) {
    scopes.push("https://www.googleapis.com/auth/youtube.force-ssl");
  }
  return scopes;
}

/**
 * 9.1 Step C1-C2: Build Google OAuth URL (or dev simulation callback)
 */
socialRouter.post("/youtube/connect", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const { includeAutoReplyScope } = z
      .object({ includeAutoReplyScope: z.boolean().optional().default(false) })
      .parse(req.body ?? {});

    const scopes = buildYoutubeScopes(includeAutoReplyScope);
    const state = crypto.randomBytes(16).toString("hex");
    pendingStates.set(state, {
      userId: req.user!.id,
      scopes,
      createdAt: Date.now(),
    });

    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
      const simulatedCallback = `${GOOGLE_REDIRECT_URI}?code=dev_youtube_code&state=${state}`;
      res.json({ authUrl: simulatedCallback, mode: "simulated" });
      return;
    }

    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: GOOGLE_REDIRECT_URI,
      response_type: "code",
      scope: scopes.join(" "),
      access_type: "offline",
      prompt: "consent",
      state,
    });

    res.json({
      authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      mode: "live",
    });
  } catch (error) {
    next(error);
  }
});

/**
 * 9.1 Step C4-C7: OAuth Callback -> Exchange code -> channels.list?mine=true -> Encrypted Vault
 */
socialRouter.get("/youtube/callback", async (req, res, next) => {
  try {
    const code = String(req.query.code ?? "");
    const state = String(req.query.state ?? "");
    const stateEntry = pendingStates.get(state);

    if (!code || !stateEntry) {
      throw new AppError("Invalid or expired OAuth state", 400);
    }
    pendingStates.delete(state);

    let accessToken = "dev_yt_access_token";
    let refreshToken = "dev_yt_refresh_token";
    let expiresIn = 3600;
    let channelId = `UC_demo_${stateEntry.userId.slice(-6)}`;
    let channelTitle = "Creator Demo Channel";
    let subscriberCount = 12400;

    if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && code !== "dev_youtube_code") {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          redirect_uri: GOOGLE_REDIRECT_URI,
          grant_type: "authorization_code",
        }),
      });
      if (!tokenRes.ok) {
        throw new AppError("Google OAuth token exchange failed", 502);
      }
      const tokenJson = (await tokenRes.json()) as {
        access_token: string;
        refresh_token?: string;
        expires_in?: number;
      };
      accessToken = tokenJson.access_token;
      refreshToken = tokenJson.refresh_token ?? accessToken;
      expiresIn = tokenJson.expires_in ?? 3600;

      const chRes = await fetch(
        "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (chRes.ok) {
        const chJson = (await chRes.json()) as {
          items?: Array<{
            id: string;
            snippet?: { title?: string };
            statistics?: { subscriberCount?: string };
          }>;
        };
        const first = chJson.items?.[0];
        if (first) {
          channelId = first.id;
          channelTitle = first.snippet?.title ?? channelTitle;
          subscriberCount = Number(first.statistics?.subscriberCount ?? 0);
        }
      }
    }

    const encryptedRefreshToken = encryptToken(refreshToken);
    const tokenExpiresAt = new Date(Date.now() + expiresIn * 1000);

    await prisma.socialToken.upsert({
      where: { userId_provider: { userId: stateEntry.userId, provider: "YOUTUBE" } },
      create: {
        userId: stateEntry.userId,
        provider: "YOUTUBE",
        providerAccountId: channelId,
        channelTitle,
        subscriberCount,
        scopes: stateEntry.scopes,
        encryptedRefreshToken,
        cachedAccessToken: accessToken,
        tokenExpiresAt,
        status: "CONNECTED",
      },
      update: {
        providerAccountId: channelId,
        channelTitle,
        subscriberCount,
        scopes: stateEntry.scopes,
        encryptedRefreshToken,
        cachedAccessToken: accessToken,
        tokenExpiresAt,
        status: "CONNECTED",
        lastError: null,
      },
    });

    await prisma.user.update({
      where: { id: stateEntry.userId },
      data: { youtubeChannelId: channelId },
    });

    void publishDomainEvent("social.linked", {
      userId: stateEntry.userId,
      provider: "YOUTUBE",
      channelId,
      channelTitle,
    });

    res.redirect(`${WEB_APP_URL}/creator/profile?youtube=connected`);
  } catch (error) {
    next(error);
  }
});

socialRouter.get("/status", requireAuth, async (req, res, next) => {
  try {
    const tokens = await prisma.socialToken.findMany({
      where: { userId: req.user!.id },
      select: {
        provider: true,
        providerAccountId: true,
        channelTitle: true,
        subscriberCount: true,
        scopes: true,
        status: true,
        lastError: true,
        updatedAt: true,
      },
    });

    res.json({ connections: tokens });
  } catch (error) {
    next(error);
  }
});

/**
 * 9.3: Fetch Creator's YouTube videos for video-specific affiliate link creation
 */
socialRouter.get("/youtube/videos", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const tokenRecord = await prisma.socialToken.findUnique({
      where: { userId_provider: { userId: req.user!.id, provider: "YOUTUBE" } },
    });

    if (!tokenRecord || tokenRecord.status !== "CONNECTED") {
      res.json({
        connected: false,
        videos: [
          {
            id: "yt_vid_demo_01",
            title: "Top 5 Skincare Picks for Summer (Demo Video)",
            publishedAt: new Date().toISOString(),
          },
          {
            id: "yt_vid_demo_02",
            title: "My Desk Setup & Creator Gear Tour (Demo Video)",
            publishedAt: new Date(Date.now() - 86400000).toISOString(),
          },
        ],
      });
      return;
    }

    if (!GOOGLE_CLIENT_ID || tokenRecord.cachedAccessToken === "dev_yt_access_token") {
      res.json({
        connected: true,
        channelTitle: tokenRecord.channelTitle,
        videos: [
          {
            id: "yt_vid_demo_01",
            title: "Top 5 Skincare Picks for Summer",
            publishedAt: new Date().toISOString(),
          },
          {
            id: "yt_vid_demo_02",
            title: "My Desk Setup & Creator Gear Tour",
            publishedAt: new Date(Date.now() - 86400000).toISOString(),
          },
        ],
      });
      return;
    }

    const searchRes = await fetch(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&forMine=true&type=video&maxResults=15`,
      { headers: { Authorization: `Bearer ${tokenRecord.cachedAccessToken}` } }
    );

    if (!searchRes.ok) {
      throw new AppError("Failed to fetch YouTube videos", 502);
    }

    const json = (await searchRes.json()) as {
      items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; publishedAt?: string } }>;
    };

    res.json({
      connected: true,
      channelTitle: tokenRecord.channelTitle,
      videos: (json.items ?? [])
        .filter((item) => item.id?.videoId)
        .map((item) => ({
          id: item.id!.videoId!,
          title: item.snippet?.title ?? "Untitled Video",
          publishedAt: item.snippet?.publishedAt ?? new Date().toISOString(),
        })),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * 9.2 Internal Token Vault Refresh (called by tracking-service for 9.4 comment polling)
 */
socialRouter.post("/internal/youtube/token", async (req, res, next) => {
  try {
    const { userId } = z.object({ userId: z.string().min(1) }).parse(req.body);
    const record = await prisma.socialToken.findUnique({
      where: { userId_provider: { userId, provider: "YOUTUBE" } },
    });

    if (!record || record.status !== "CONNECTED") {
      res.status(404).json({ error: "YouTube connection not active" });
      return;
    }

    if (
      record.cachedAccessToken &&
      record.tokenExpiresAt &&
      record.tokenExpiresAt.getTime() > Date.now() + 60_000
    ) {
      res.json({ accessToken: record.cachedAccessToken, channelId: record.providerAccountId });
      return;
    }

    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
      res.json({ accessToken: record.cachedAccessToken ?? "dev_yt_access_token", channelId: record.providerAccountId });
      return;
    }

    const refreshToken = decryptToken(record.encryptedRefreshToken);
    const refreshRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (!refreshRes.ok) {
      const errJson = (await refreshRes.json().catch(() => ({}))) as { error?: string };
      if (errJson.error === "invalid_grant") {
        await prisma.socialToken.update({
          where: { id: record.id },
          data: { status: "RECONNECT_NEEDED", lastError: "invalid_grant" },
        });
        void publishDomainEvent("social.reconnect_needed", { userId, provider: "YOUTUBE" });
      }
      res.status(401).json({ error: errJson.error ?? "Token refresh failed" });
      return;
    }

    const tokenData = (await refreshRes.json()) as { access_token: string; expires_in?: number };
    await prisma.socialToken.update({
      where: { id: record.id },
      data: {
        cachedAccessToken: tokenData.access_token,
        tokenExpiresAt: new Date(Date.now() + (tokenData.expires_in ?? 3600) * 1000),
      },
    });

    res.json({ accessToken: tokenData.access_token, channelId: record.providerAccountId });
  } catch (error) {
    next(error);
  }
});
