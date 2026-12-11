import { CommissionType } from "@prisma/client";
import { prisma } from "../config/prisma.js";

export function calculateCommissionAmount(
  orderAmount: number,
  type: CommissionType,
  rate: number
): number {
  if (type === "PERCENTAGE") {
    return Math.round(orderAmount * (rate / 100) * 100) / 100;
  }
  return Math.round(rate * 100) / 100;
}

/**
 * Finds the latest approved commission rule for a product and computes the estimated commission.
 */
export async function computeEstimatedCommissionForProduct(
  productId: string,
  orderAmount: number
): Promise<number | null> {
  const rule = await prisma.commissionRule.findFirst({
    where: { productId, approvalStatus: "APPROVED" },
    orderBy: { createdAt: "desc" },
  });

  if (!rule) return null;
  return calculateCommissionAmount(orderAmount, rule.type, Number(rule.rate));
}
