import { NextFunction, Request, Response } from "express";

interface Bucket {
  count: number;
  resetAt: number;
}

export class SlidingRateLimiter {
  private readonly store = new Map<string, Bucket>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number
  ) {}

  consume(key: string): { allowed: boolean; remaining: number; resetAt: number } {
    const now = Date.now();
    const existing = this.store.get(key);

    if (!existing || existing.resetAt <= now) {
      const resetAt = now + this.windowMs;
      this.store.set(key, { count: 1, resetAt });
      return { allowed: true, remaining: this.maxRequests - 1, resetAt };
    }

    existing.count += 1;
    const allowed = existing.count <= this.maxRequests;
    return {
      allowed,
      remaining: Math.max(0, this.maxRequests - existing.count),
      resetAt: existing.resetAt,
    };
  }
}

export function createRateLimitMiddleware(maxRequests: number, windowMs: number) {
  const limiter = new SlidingRateLimiter(maxRequests, windowMs);
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || req.header("x-forwarded-for") || "global";
    const result = limiter.consume(key);
    res.setHeader("X-RateLimit-Remaining", String(result.remaining));
    if (!result.allowed) {
      res.status(429).json({ error: "Rate limit exceeded. Please try again shortly." });
      return;
    }
    next();
  };
}
