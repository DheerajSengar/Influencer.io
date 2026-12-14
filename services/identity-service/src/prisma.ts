import { PrismaClient } from "./generated/prisma/index.js";

const globalForPrisma = globalThis as unknown as {
  identityPrisma?: PrismaClient;
};

export const prisma = globalForPrisma.identityPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.identityPrisma = prisma;
}
