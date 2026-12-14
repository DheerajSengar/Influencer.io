import { PrismaClient } from "./generated/prisma/index.js";

const globalForPrisma = globalThis as unknown as {
  trackingPrisma?: PrismaClient;
};

export const prisma = globalForPrisma.trackingPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.trackingPrisma = prisma;
}
