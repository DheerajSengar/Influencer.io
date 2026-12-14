import { PrismaClient } from "./generated/prisma/index.js";

const globalForPrisma = globalThis as unknown as {
  engagementPrisma?: PrismaClient;
};

export const prisma = globalForPrisma.engagementPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.engagementPrisma = prisma;
}
