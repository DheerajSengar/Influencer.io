import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1).default("postgresql://postgres:postgrespassword@localhost:5432/influencer_io?schema=public"),
  FIREBASE_PROJECT_ID: z.string().optional().default(""),
  FIREBASE_CLIENT_EMAIL: z.string().optional().default(""),
  FIREBASE_PRIVATE_KEY: z.string().optional().default(""),
  ALLOW_DEV_AUTH: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v === "true"),
  PUBLIC_API_URL: z.string().default("http://localhost:4000"),
  META_WEBHOOK_VERIFY_TOKEN: z.string().default("influencer-io-meta-verify"),
  META_APP_SECRET: z.string().optional().default(""),
  META_ACCESS_TOKEN: z.string().optional().default(""),
});

export const env = envSchema.parse(process.env);
