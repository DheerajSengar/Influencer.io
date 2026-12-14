import assert from "node:assert/strict";
import test from "node:test";
import { calculateCommissionAmount, summarizeLedgerEntries } from "../src/utils/ledger.js";

test("calculateCommissionAmount computes PERCENTAGE and FIXED", () => {
  assert.equal(calculateCommissionAmount(199.99, "PERCENTAGE", 15), 30);
  assert.equal(calculateCommissionAmount(250, "FIXED", 25), 25);
});

test("summarizeLedgerEntries accounts for negative reversal entries without mutating history", () => {
  const summary = summarizeLedgerEntries(
    [
      { amount: 50, status: "CONFIRMED", entryType: "EARNING" },
      { amount: 20, status: "CONFIRMED", entryType: "EARNING" },
      { amount: -20, status: "REVERSED", entryType: "REVERSAL" },
      { amount: 15, status: "ESTIMATED", entryType: "EARNING" },
    ],
    10,
    5
  );

  assert.equal(summary.estimatedEarnings, 15);
  assert.equal(summary.confirmedEarnings, 50);
  assert.equal(summary.availableBalance, 35);
});
