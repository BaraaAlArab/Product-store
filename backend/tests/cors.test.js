import test from "node:test";
import assert from "node:assert/strict";
import {
  isOriginAllowed,
  normalizeOrigin,
  parseClientUrls,
} from "../config/cors.js";

test("normalizeOrigin trims, lowercases and drops trailing slashes", () => {
  assert.equal(normalizeOrigin("  HTTPS://Shop.Example.com/  "), "https://shop.example.com");
  assert.equal(normalizeOrigin(undefined), "");
});

test("parseClientUrls supports a comma-separated list", () => {
  assert.deepEqual(
    parseClientUrls("https://a.example.com, https://b.example.com/"),
    ["https://a.example.com", "https://b.example.com"]
  );
  assert.deepEqual(parseClientUrls(""), []);
});

test("requests without an Origin header are allowed", () => {
  assert.equal(isOriginAllowed(undefined, {clientUrls: ["https://shop.example.com"]}), true);
});

test("localhost origins are always allowed", () => {
  const policy = {clientUrls: ["https://shop.example.com"]};
  assert.equal(isOriginAllowed("http://localhost:5173", policy), true);
  assert.equal(isOriginAllowed("http://127.0.0.1:3000", policy), true);
});

test("configured CLIENT_URL origins are allowed, case and slash insensitive", () => {
  const policy = {clientUrls: ["https://shop.example.com"]};
  assert.equal(isOriginAllowed("https://shop.example.com", policy), true);
  assert.equal(isOriginAllowed("HTTPS://Shop.Example.com/", policy), true);
});

test("unknown origins are blocked when an allowlist is configured", () => {
  const policy = {clientUrls: ["https://shop.example.com"]};
  assert.equal(isOriginAllowed("https://evil.example.net", policy), false);
  // Localhost lookalikes must not sneak through the regex.
  assert.equal(isOriginAllowed("https://localhost.evil.example", policy), false);
});

test("no CLIENT_URL means open fallback (so deployment cannot break)", () => {
  assert.equal(isOriginAllowed("https://anything.example", {clientUrls: [], allowAll: true}), true);
});
