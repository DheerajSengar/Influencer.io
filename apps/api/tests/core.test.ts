import assert from "node:assert/strict";
import test from "node:test";
import { calculateCommissionAmount } from "../src/utils/commission.js";
import { bucketClicksByDay, parseDaysParam } from "../src/utils/analytics.js";
import { matchesTriggerKeywords, renderDmTemplate } from "../src/services/metaGraph.service.js";

test("calculateCommissionAmount computes PERCENTAGE and FIXED accurately", () => {
  assert.equal(calculateCommissionAmount(199.99, "PERCENTAGE", 15), 30);
  assert.equal(calculateCommissionAmount(100, "PERCENTAGE", 12.5), 12.5);
  assert.equal(calculateCommissionAmount(250, "FIXED", 25), 25);
});

test("matchesTriggerKeywords matches case-insensitively and returns null when absent", () => {
  assert.equal(matchesTriggerKeywords("Can you send the LINK please?", ["price", "link"]), "link");
  assert.equal(matchesTriggerKeywords("Nice reel!", ["price", "link"]), null);
});

test("renderDmTemplate interpolates {{link}} or appends tracking URL", () => {
  const url = "http://localhost:4000/r/abc123";
  assert.equal(renderDmTemplate("Here it is: {{link}}!", url), `Here it is: ${url}!`);
  assert.equal(renderDmTemplate("Check it out:", url), `Check it out:\n${url}`);
});

test("parseDaysParam clamps and defaults invalid inputs", () => {
  assert.equal(parseDaysParam(undefined, 30), 30);
  assert.equal(parseDaysParam("-5", 30), 30);
  assert.equal(parseDaysParam("999", 30), 365);
  assert.equal(parseDaysParam("7", 30), 7);
});

test("bucketClicksByDay creates exact day buckets and counts matching timestamps", () => {
  const today = new Date();
  const buckets = bucketClicksByDay([today, today], 7);
  assert.equal(buckets.length, 7);
  assert.equal(buckets[buckets.length - 1].clicks, 2);
});
