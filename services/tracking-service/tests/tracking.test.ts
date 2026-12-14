import assert from "node:assert/strict";
import test from "node:test";
import {
  isBotUserAgent,
  matchesTriggerKeywords,
  matchesWholeWordKeyword,
  pickRotatingReply,
  renderDmTemplate,
} from "../src/services/automation.service.js";

test("isBotUserAgent flags crawlers and scripts while allowing standard browsers", () => {
  assert.equal(isBotUserAgent("curl/8.0.1"), true);
  assert.equal(isBotUserAgent("facebookexternalhit/1.1"), true);
  assert.equal(isBotUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), false);
});

test("matchesWholeWordKeyword avoids partial substring false positives", () => {
  assert.equal(matchesWholeWordKeyword("Share the link please", ["link"]), "link");
  assert.equal(matchesWholeWordKeyword("I blinked twice", ["link"]), null);
});

test("matchesTriggerKeywords matches case-insensitively", () => {
  assert.equal(matchesTriggerKeywords("Send PRICE!", ["link", "price"]), "price");
});

test("pickRotatingReply rotates templates and injects tracking URL", () => {
  const url = "http://localhost:4000/r/abc123";
  const r0 = pickRotatingReply(["Link: {{link}}", "Check here: {{link}}"], 0, url);
  const r1 = pickRotatingReply(["Link: {{link}}", "Check here: {{link}}"], 1, url);
  assert.equal(r0, `Link: ${url}`);
  assert.equal(r1, `Check here: ${url}`);
  assert.equal(renderDmTemplate("Hi {{link}}", url), `Hi ${url}`);
});
