import { prisma } from "../config/prisma.js";

export interface CreatorEarningsSummary {
  estimatedEarnings: number;
  confirmedEarnings: number;
  totalPaidOut: number;
  pendingPayouts: number;
  availableBalance: number;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export async function getCreatorEarningsSummary(creatorId: string): Promise<CreatorEarningsSummary> {
  const [estimatedAgg, confirmedAgg, completedPayoutAgg, pendingPayoutAgg] = await Promise.all([
    prisma.commission.aggregate({
      where: { creatorId, status: "ESTIMATED" },
      _sum: { amount: true },
    }),
    prisma.commission.aggregate({
      where: { creatorId, status: "CONFIRMED" },
      _sum: { amount: true },
    }),
    prisma.payout.aggregate({
      where: { creatorId, status: "COMPLETED" },
      _sum: { amount: true },
    }),
    prisma.payout.aggregate({
      where: { creatorId, status: { in: ["PENDING", "PROCESSING"] } },
      _sum: { amount: true },
    }),
  ]);

  const estimatedEarnings = roundCurrency(Number(estimatedAgg._sum.amount ?? 0));
  const confirmedEarnings = roundCurrency(Number(confirmedAgg._sum.amount ?? 0));
  const totalPaidOut = roundCurrency(Number(completedPayoutAgg._sum.amount ?? 0));
  const pendingPayouts = roundCurrency(Number(pendingPayoutAgg._sum.amount ?? 0));
  const availableBalance = roundCurrency(Math.max(0, confirmedEarnings - totalPaidOut - pendingPayouts));

  return {
    estimatedEarnings,
    confirmedEarnings,
    totalPaidOut,
    pendingPayouts,
    availableBalance,
  };
}
