import { NextFunction, Request, Response } from "express";
import { UserRole } from "@prisma/client";
import { getFirebaseAuth } from "../config/firebase.js";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "./errorHandler.js";

export interface AuthenticatedUser {
  id: string;
  firebaseUid: string;
  email: string;
  name: string;
  role: UserRole;
  status: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      firebaseClaims?: {
        uid: string;
        email?: string;
        name?: string;
      };
    }
  }
}

/**
 * Verifies the Firebase ID token from Authorization: Bearer <token>.
 * In local development (when ALLOW_DEV_AUTH=true and Firebase Admin is unconfigured),
 * accepts `x-dev-uid` / `x-dev-email` headers for rapid testing.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const firebaseAuth = getFirebaseAuth();

    if (authHeader?.startsWith("Bearer ") && firebaseAuth) {
      const token = authHeader.slice(7);
      const decoded = await firebaseAuth.verifyIdToken(token);
      req.firebaseClaims = {
        uid: decoded.uid,
        email: decoded.email,
        name: decoded.name,
      };
    } else if (env.NODE_ENV !== "production" && env.ALLOW_DEV_AUTH) {
      const devUid = req.header("x-dev-uid");
      if (!devUid) {
        throw new AppError("Missing authentication token", 401);
      }
      req.firebaseClaims = {
        uid: devUid,
        email: req.header("x-dev-email") ?? `${devUid}@dev.local`,
        name: req.header("x-dev-name") ?? "Dev User",
      };
    } else {
      throw new AppError("Unauthorized", 401);
    }

    const user = await prisma.user.findUnique({
      where: { firebaseUid: req.firebaseClaims.uid },
      select: {
        id: true,
        firebaseUid: true,
        email: true,
        name: true,
        role: true,
        status: true,
      },
    });

    if (user) {
      if (user.status === "SUSPENDED") {
        throw new AppError("Account is suspended", 403);
      }
      req.user = user;
    }

    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    next(new AppError("Invalid or expired authentication token", 401));
  }
}

/**
 * Ensures the authenticated user exists in PostgreSQL and holds one of the allowed roles.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError("User profile not registered", 401));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError("Forbidden: insufficient role permissions", 403));
      return;
    }

    next();
  };
}
