import { Router } from "express";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { prisma } from "../config/prisma.js";

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  role: z.enum(["CREATOR", "BRAND"]),
  companyName: z.string().min(2).max(120).optional(),
  website: z.string().url().optional().or(z.literal("")),
  instagramHandle: z.string().max(60).optional(),
});

/**
 * Registers or syncs a Creator or Brand profile after Firebase sign-in.
 * Admin accounts are provisioned directly and cannot self-register.
 */
authRouter.post("/register", authenticate, async (req, res, next) => {
  try {
    if (!req.firebaseClaims) {
      throw new AppError("Unauthorized", 401);
    }

    const body = registerSchema.parse(req.body);
    if (body.role === "BRAND" && !body.companyName) {
      throw new AppError("companyName is required for BRAND registration", 400);
    }

    const existing = await prisma.user.findUnique({
      where: { firebaseUid: req.firebaseClaims.uid },
      include: { brandProfile: true },
    });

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
        brandProfile:
          body.role === "BRAND"
            ? {
                create: {
                  companyName: body.companyName!,
                  website: body.website || null,
                },
              }
            : undefined,
      },
      include: { brandProfile: true },
    });

    res.status(201).json({ user });
  } catch (error) {
    next(error);
  }
});

authRouter.get("/me", authenticate, async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("User profile not found. Complete registration first.", 404);
    }

    const profile = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { brandProfile: true },
    });

    res.json({ user: profile });
  } catch (error) {
    next(error);
  }
});
