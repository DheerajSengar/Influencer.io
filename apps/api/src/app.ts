import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { healthRouter } from "./routes/health.routes.js";
import { authRouter } from "./routes/auth.routes.js";
import { brandRouter } from "./routes/brand.routes.js";
import { adminRouter } from "./routes/admin.routes.js";
import { creatorRouter } from "./routes/creator.routes.js";
import { trackingRouter } from "./routes/tracking.routes.js";
import { automationRouter } from "./routes/automation.routes.js";
import { webhookRouter } from "./routes/webhook.routes.js";
import { supportRouter } from "./routes/support.routes.js";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(",").map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(morgan("dev"));
  app.use(express.json());

  app.use("/api/health", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/brand", brandRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/creator", creatorRouter);
  app.use("/api/creator/automations", automationRouter);
  app.use("/api/webhooks", webhookRouter);
  app.use("/api/support", supportRouter);
  app.use("/r", trackingRouter);

  app.use(errorHandler);
  return app;
}
