export function calculateCommissionAmount(
  orderAmount: number,
  type: "PERCENTAGE" | "FIXED",
  rate: number
): number {
  if (type === "PERCENTAGE") {
    return Math.round(orderAmount * (rate / 100) * 100) / 100;
  }
  return Math.round(rate * 100) / 100;
}

export interface LedgerEntryLike {
  amount: number;
  status: "ESTIMATED" | "CONFIRMED" | "REVERSED" | "DISPUTED";
  entryType: "EARNING" | "REVERSAL" | "ADJUSTMENT";
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function summarizeLedgerEntries(
  entries: LedgerEntryLike[],
  completedPayouts: number,
  pendingPayouts: number
) {
  let estimatedEarnings = 0;
  let confirmedEarnings = 0;

  for (const e of entries) {
    if (e.status === "ESTIMATED") {
      estimatedEarnings += e.amount;
    } else if (e.status === "CONFIRMED" || e.entryType === "REVERSAL" || e.entryType === "ADJUSTMENT") {
      // Confirmed earnings + negative reversal/adjustment entries form the net confirmed ledger
      if (e.status === "CONFIRMED" || e.status === "REVERSED") {
        confirmedEarnings += e.amount;
      }
    }
  }

  estimatedEarnings = round2(Math.max(0, estimatedEarnings));
  confirmedEarnings = round2(Math.max(0, confirmedEarnings));
  const totalPaidOut = round2(completedPayouts);
  const pending = round2(pendingPayouts);
  const availableBalance = round2(Math.max(0, confirmedEarnings - totalPaidOut - pending));

  return {
    estimatedEarnings,
    confirmedEarnings,
    totalPaidOut,
    pendingPayouts: pending,
    availableBalance,
  };
}
