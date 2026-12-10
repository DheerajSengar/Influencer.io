import crypto from "node:crypto";
import { Router } from "express";
import { prisma } from "../config/prisma.js";

export const trackingRouter = Router();

function hashIp(ip: string | undefined): string | null {
  if (!ip) return null;
  return crypto.createHash("sha256").update(ip).digest("hex").slice(0, 16);
}

/**
 * Public affiliate link redirect endpoint: GET /r/:shortCode
 * Logs the click with privacy-safe IP hash, referer, user-agent, and country,
 * then redirects 302 to the product's target URL with UTM & click ID params.
 */
trackingRouter.get("/:shortCode", async (req, res, next) => {
  try {
    const link = await prisma.affiliateLink.findUnique({
      where: { shortCode: req.params.shortCode },
      include: { product: { select: { isActive: true } } },
    });

    if (!link || !link.isActive || !link.product.isActive) {
      res.status(404).json({ error: "Affiliate link not found or inactive" });
      return;
    }

    const forwardedFor = req.headers["x-forwarded-for"];
    const clientIp = Array.isArray(forwardedFor)
      ? forwardedFor[0]
      : forwardedFor?.split(",")[0]?.trim() ?? req.ip;

    const countryHeader =
      (req.headers["cf-ipcountry"] as string | undefined) ??
      (req.headers["x-vercel-ip-country"] as string | undefined) ??
      null;

    const clickLog = await prisma.clickLog.create({
      data: {
        affiliateLinkId: link.id,
        ipHash: hashIp(clientIp),
        userAgent: req.get("user-agent")?.slice(0, 500) ?? null,
        referer: req.get("referer")?.slice(0, 500) ?? null,
        country: countryHeader,
      },
    });

    const destination = new URL(link.targetUrl);
    destination.searchParams.set("aff_code", link.shortCode);
    destination.searchParams.set("aff_click", clickLog.id);

    res.redirect(302, destination.toString());
  } catch (error) {
    next(error);
  }
});
