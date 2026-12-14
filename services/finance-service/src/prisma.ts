import { PrismaClient } from "./generated/prisma/index.js";

const globalForPrisma = globalThis as unknown as {
  financePrisma?: PrismaClient;
};

export const prisma = globalForPrisma.financePrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.financePrisma = prisma;
}
