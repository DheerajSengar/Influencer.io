import { NextFunction, Request, Response } from "express";
import { AppError } from "./errors.js";

export type UserRole = "CREATOR" | "BRAND" | "ADMIN";

export interface GatewayUserContext {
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
      user?: GatewayUserContext;
      firebaseClaims?: {
        uid: string;
        email?: string;
        name?: string;
      };
    }
  }
}

/**
 * Middleware for downstream microservices behind the API Gateway.
 * Reads verified user identity headers forwarded by the Gateway.
 */
export function extractGatewayContext(req: Request, _res: Response, next: NextFunction): void {
  const uid = req.header("x-firebase-uid");
  const email = req.header("x-user-email");
  const name = req.header("x-user-name");
  if (uid) {
    req.firebaseClaims = { uid, email: email ?? undefined, name: name ?? undefined };
  }

  const id = req.header("x-user-id");
  const role = req.header("x-user-role") as UserRole | undefined;
  const status = req.header("x-user-status") ?? "ACTIVE";

  if (id && role && ["CREATOR", "BRAND", "ADMIN"].includes(role)) {
    req.user = {
      id,
      firebaseUid: uid ?? "",
      email: email ?? "",
      name: name ?? "User",
      role,
      status,
    };
  }

  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError("Unauthorized: user profile not authenticated", 401));
    return;
  }
  if (req.user.status === "SUSPENDED") {
    next(new AppError("Account is suspended", 403));
    return;
  }
  next();
}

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
