import dotenv from "dotenv";
dotenv.config();

import admin from "firebase-admin";
import express, { Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { createRateLimitMiddleware } from "@influencer-io/shared";

const app = express();
const PORT = Number(process.env.PORT ?? 4000);
const ALLOW_DEV_AUTH = (process.env.ALLOW_DEV_AUTH ?? "true") === "true";

const SERVICES = {
  identity: process.env.IDENTITY_SERVICE_URL ?? "http://localhost:4001",
  catalog: process.env.CATALOG_SERVICE_URL ?? "http://localhost:4002",
  tracking: process.env.TRACKING_SERVICE_URL ?? "http://localhost:4003",
  finance: process.env.FINANCE_SERVICE_URL ?? "http://localhost:4004",
  engagement: process.env.ENGAGEMENT_SERVICE_URL ?? "http://localhost:4005",
};

function getFirebaseAuth(): admin.auth.Auth | null {
  const projectId = process.env.FIREBASE_PROJECT_ID ?? "";
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL ?? "";
  const privateKey = process.env.FIREBASE_PRIVATE_KEY ?? "";
  if (!projectId || !clientEmail || !privateKey) return null;

  if (admin.apps.length === 0) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey: privateKey.replace(/\\n/g, "\n"),
      }),
    });
  }
  return admin.auth();
}

app.use(helmet());
app.use(
  cors({
    origin: (process.env.CORS_ORIGIN ?? "http://localhost:3000").split(",").map((s) => s.trim()),
    credentials: true,
  })
);
app.use(morgan("dev"));
app.use(express.json());
app.use(createRateLimitMiddleware(300, 60_000));

app.get("/api/health", async (_req, res) => {
  const checks = await Promise.all(
    Object.entries(SERVICES).map(async ([name, url]) => {
      try {
        const r = await fetch(`${url}/health`);
        const json = (await r.json()) as Record<string, unknown>;
        return [name, { status: r.ok ? "ok" : "degraded", ...json }];
      } catch {
        return [name, { status: "unreachable" }];
      }
    })
  );

  res.json({
    status: "ok",
    service: "api-gateway",
    services: Object.fromEntries(checks),
    timestamp: new Date().toISOString(),
  });
});

async function buildAuthHeaders(req: Request): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  const authHeader = req.headers.authorization;
  const fbAuth = getFirebaseAuth();

  let uid: string | undefined;
  let email: string | undefined;
  let name: string | undefined;

  if (authHeader?.startsWith("Bearer ") && fbAuth) {
    const decoded = await fbAuth.verifyIdToken(authHeader.slice(7));
    uid = decoded.uid;
    email = decoded.email;
    name = decoded.name;
  } else if (process.env.NODE_ENV !== "production" && ALLOW_DEV_AUTH) {
    const devUid = req.header("x-dev-uid");
    if (devUid) {
      uid = devUid;
      email = req.header("x-dev-email") ?? `${devUid}@dev.local`;
      name = req.header("x-dev-name") ?? "Dev User";
    }
  }

  if (uid) {
    headers["x-firebase-uid"] = uid;
    if (email) headers["x-user-email"] = email;
    if (name) headers["x-user-name"] = name;

    const userRes = await fetch(
      `${SERVICES.identity}/internal/users/resolve?firebaseUid=${encodeURIComponent(uid)}`
    ).catch(() => null);
    if (userRes?.ok) {
      const { user } = (await userRes.json()) as {
        user: { id: string; role: string; email: string; name: string; status: string };
      };
      headers["x-user-id"] = user.id;
      headers["x-user-role"] = user.role;
      headers["x-user-email"] = user.email;
      headers["x-user-name"] = user.name;
      headers["x-user-status"] = user.status;
    }
  }

  return headers;
}

function selectTargetService(path: string): string {
  if (path.startsWith("/r/")) return SERVICES.tracking;
  if (
    path.startsWith("/api/auth") ||
    path.startsWith("/api/social") ||
    path.startsWith("/api/creator/profile") ||
    path.startsWith("/api/admin/creators")
  ) {
    return SERVICES.identity;
  }
  if (
    path.startsWith("/api/creator/automations") ||
    path.startsWith("/api/webhooks")
  ) {
    return SERVICES.tracking;
  }
  if (
    path.startsWith("/api/creator/analytics") ||
    path.startsWith("/api/brand/analytics") ||
    path.startsWith("/api/admin/overview") ||
    path.startsWith("/api/support")
  ) {
    return SERVICES.engagement;
  }
  if (
    path.startsWith("/api/brand/sales") ||
    path.startsWith("/api/brand/reports") ||
    path.startsWith("/api/creator/earnings") ||
    path.startsWith("/api/creator/payouts") ||
    path.startsWith("/api/admin/transactions") ||
    path.startsWith("/api/admin/commissions") ||
    path.startsWith("/api/admin/payouts")
  ) {
    return SERVICES.finance;
  }
  return SERVICES.catalog;
}

async function proxyRequest(req: Request, res: Response): Promise<void> {
  try {
    const targetBase = selectTargetService(req.path);
    const targetUrl = `${targetBase}${req.originalUrl}`;

    const forwardHeaders: Record<string, string> = {
      ...(await buildAuthHeaders(req)),
    };
    if (req.headers["content-type"]) {
      forwardHeaders["content-type"] = String(req.headers["content-type"]);
    }
    if (req.headers["x-hub-signature-256"]) {
      forwardHeaders["x-hub-signature-256"] = String(req.headers["x-hub-signature-256"]);
    }
    if (req.headers["user-agent"]) {
      forwardHeaders["user-agent"] = String(req.headers["user-agent"]);
    }
    if (req.headers["referer"]) {
      forwardHeaders["referer"] = String(req.headers["referer"]);
    }

    const hasBody = !["GET", "HEAD"].includes(req.method);
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
      redirect: "manual",
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get("location");
      if (location) {
        res.redirect(upstream.status, location);
        return;
      }
    }

    res.status(upstream.status);
    const text = await upstream.text();
    const contentType = upstream.headers.get("content-type");
    if (contentType) res.setHeader("content-type", contentType);
    res.send(text);
  } catch (err) {
    console.error("[api-gateway] Proxy error:", err);
    res.status(502).json({ error: "Upstream microservice unavailable" });
  }
}

app.use("/api", proxyRequest);
app.use("/r", proxyRequest);

app.listen(PORT, () => {
  console.log(`[api-gateway] listening on http://localhost:${PORT}`);
});
