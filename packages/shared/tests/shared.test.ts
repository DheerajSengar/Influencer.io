import assert from "node:assert/strict";
import test from "node:test";
import { decryptToken, encryptToken } from "../src/crypto.js";
import { SlidingRateLimiter } from "../src/rateLimit.js";

test("encryptToken and decryptToken round-trip sensitive OAuth refresh tokens", () => {
  const secret = "test-vault-secret";
  const raw = "1//0gRefreshTokenExampleXYZ";
  const encrypted = encryptToken(raw, secret);
  assert.notEqual(encrypted, raw);
  assert.equal(decryptToken(encrypted, secret), raw);
});

test("SlidingRateLimiter enforces maxRequests within window", () => {
  const limiter = new SlidingRateLimiter(2, 60_000);
  assert.equal(limiter.consume("ip1").allowed, true);
  assert.equal(limiter.consume("ip1").allowed, true);
  assert.equal(limiter.consume("ip1").allowed, false);
  assert.equal(limiter.consume("ip2").allowed, true);
});
