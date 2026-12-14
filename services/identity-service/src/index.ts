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
import { AccountStatus, UserRole } from "./generated/prisma/index.js";
import { prisma } from "./prisma.js";
import { socialRouter } from "./routes/social.routes.js";

const app = express();
const PORT = Number(process.env.PORT ?? 4001);
const CATALOG_SERVICE_URL = process.env.CATALOG_SERVICE_URL ?? "http://localhost:4002";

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
  res.json({ status: "ok", service: "identity-service", database });
});

app.get("/internal/users/resolve", async (req, res, next) => {
  try {
    const firebaseUid = String(req.query.firebaseUid ?? "");
    if (!firebaseUid) {
      res.status(400).json({ error: "firebaseUid required" });
      return;
    }
    const user = await prisma.user.findUnique({
      where: { firebaseUid },
      select: { id: true, firebaseUid: true, email: true, name: true, role: true, status: true },
    });
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    res.json({ user });
  } catch (error) {
    next(error);
  }
});

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  role: z.enum(["CREATOR", "BRAND"]),
  companyName: z.string().min(2).max(120).optional(),
  website: z.string().url().optional().or(z.literal("")),
  instagramHandle: z.string().max(60).optional(),
});

app.post("/api/auth/register", async (req, res, next) => {
  try {
    if (!req.firebaseClaims) {
      throw new AppError("Unauthorized", 401);
    }
    const body = registerSchema.parse(req.body);
    if (body.role === "BRAND" && !body.companyName) {
      throw new AppError("companyName is required for BRAND registration", 400);
    }

    const existing = await prisma.user.findUnique({ where: { firebaseUid: req.firebaseClaims.uid } });
    if (existing) {
      res.json({ user: existing });
      return;
    }

    const user = await prisma.user.create({
      data: {
        firebaseUid: req.firebaseClaims.uid,
        email: body.email,
        name: body.name,
        role: body.role as UserRole,
        instagramHandle: body.instagramHandle,
      },
    });

    if (body.role === "BRAND") {
      await fetch(`${CATALOG_SERVICE_URL}/internal/brands`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          ownerName: user.name,
          ownerEmail: user.email,
          companyName: body.companyName,
          website: body.website || null,
        }),
      }).catch((err) => console.warn("[identity-service] Brand sync warning:", err));
    }

    res.status(201).json({ user });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    res.json({ user });
  } catch (error) {
    next(error);
  }
});

app.get("/api/creator/profile", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const profile = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        avatarUrl: true,
        instagramHandle: true,
        instagramId: true,
        youtubeChannelId: true,
        createdAt: true,
      },
    });
    res.json({ profile });
  } catch (error) {
    next(error);
  }
});

app.put("/api/creator/profile", requireAuth, requireRole("CREATOR"), async (req, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().min(2).max(100),
        avatarUrl: z.string().url().optional().or(z.literal("")),
        instagramHandle: z.string().max(60).optional().or(z.literal("")),
        instagramId: z.string().max(80).optional().or(z.literal("")),
        youtubeChannelId: z.string().max(80).optional().or(z.literal("")),
      })
      .parse(req.body);

    const profile = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        name: body.name,
        avatarUrl: body.avatarUrl || null,
        instagramHandle: body.instagramHandle || null,
        instagramId: body.instagramId || null,
        youtubeChannelId: body.youtubeChannelId || null,
      },
    });
    res.json({ profile });
  } catch (error) {
    next(error);
  }
});

app.get("/api/admin/creators", requireAuth, requireRole("ADMIN"), async (_req, res, next) => {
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
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ creators });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/admin/creators/:userId/status", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const { status } = z.object({ status: z.enum(["ACTIVE", "SUSPENDED"]) }).parse(req.body);
    const updated = await prisma.user.update({
      where: { id: String(req.params.userId) },
      data: { status: status as AccountStatus },
      select: { id: true, name: true, email: true, status: true },
    });
    res.json({ creator: updated });
  } catch (error) {
    next(error);
  }
});

app.use("/api/social", socialRouter);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[identity-service] listening on http://localhost:${PORT}`);
});
