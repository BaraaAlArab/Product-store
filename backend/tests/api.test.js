import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import "./helpers.js";
import { authorize } from "../middleware/auth.js";
import { publicOrder } from "../Controller/Order.controller.js";
import { normalizePhone } from "../utils/phone.js";

const {default: app} = await import("../server.js");

test("unknown API routes return a JSON 404", async () => {
  const res = await request(app).get("/api/does-not-exist");
  assert.equal(res.status, 404);
  assert.equal(res.body.message, "Route not found");
});

test("malformed JSON is rejected with 400, not 500", async () => {
  const res = await request(app)
    .post("/api/users/login")
    .set("Content-Type", "application/json")
    .send('{"email":');
  assert.equal(res.status, 400);
});

test("phone numbers normalise to international format", () => {
  assert.equal(normalizePhone("+961 70 123 456"), "+96170123456");
  assert.equal(normalizePhone("  +961-70-123-456  "), "+96170123456");
  assert.equal(normalizePhone("+961 (70) 123.456"), "+96170123456");
  assert.equal(normalizePhone("+1 555 0100"), "+15550100");

  assert.equal(normalizePhone("70 123 456"), null);
  assert.equal(normalizePhone("00961 70 123 456"), null);
  assert.equal(normalizePhone("+961 70"), null);
  assert.equal(normalizePhone("+0123456789"), null);
  assert.equal(normalizePhone(null), null);
});

test("registration requires a country code on the phone number", async () => {
  const res = await request(app).post("/api/users/register").send({
    name: "No Country Code",
    email: "no-country-code@example.com",
    telephone: "70 123 456",
    password: "TestPass1",
  });
  assert.equal(res.status, 400);
  assert.match(res.body.message, /country code/i);
});

test("protected endpoints reject missing tokens", async () => {
  const me = await request(app).get("/api/users/me");
  assert.equal(me.status, 401);

  const avatar = await request(app)
    .put("/api/users/me/avatar")
    .send({avatar: ""});
  assert.equal(avatar.status, 401);

  const profile = await request(app)
    .put("/api/users/me")
    .send({name: "New name"});
  assert.equal(profile.status, 401);

  const update = await request(app)
    .put("/api/products/6500000000000000000000a1")
    .send({name: "x"});
  assert.equal(update.status, 401);

  const admin = await request(app).get("/api/users/admin/users");
  assert.equal(admin.status, 401);
});

test("protected endpoints reject invalid tokens", async () => {
  const res = await request(app)
    .get("/api/users/me")
    .set("Authorization", "Bearer not-a-real-token");
  assert.equal(res.status, 401);
});

test("authorize() allows the listed roles and blocks the rest", () => {
  const run = (role) => {
    let status = null;
    const res = {
      status(code) {
        status = code;
        return this;
      },
      json() {
        return this;
      },
    };
    let nextCalled = false;
    authorize("admin")({user: {role}}, res, () => {
      nextCalled = true;
    });
    return {status, nextCalled};
  };

  assert.deepEqual(run("admin"), {status: null, nextCalled: true});
  assert.deepEqual(run("client"), {status: 403, nextCalled: false});
});

test("publicOrder hides customer details and keeps item ids", () => {
  const order = {
    trackingNumber: "ABCD1234",
    status: "pending",
    createdAt: new Date("2026-01-01"),
    total: 20,
    items: [
      {_id: "item1", name: "Shirt", price: 10, quantity: 2, image: "shirt.png"},
    ],
    shipping: {
      name: "Jane",
      address: "1 Secret Street",
      city: "Hidden",
      phone: "000",
    },
  };

  const safe = publicOrder(order);
  assert.equal(safe.trackingNumber, "ABCD1234");
  assert.equal(safe.items[0]._id, "item1");
  assert.equal(safe.shipping, undefined);
  assert.doesNotMatch(JSON.stringify(safe), /Secret Street|Hidden/);
});

test("CORS allows the configured CLIENT_URL", async () => {
  const res = await request(app)
    .get("/api/does-not-exist")
    .set("Origin", "https://shop.example.com");
  assert.equal(res.headers["access-control-allow-origin"], "https://shop.example.com");
});

test("CORS allows localhost dev servers", async () => {
  const res = await request(app)
    .get("/api/does-not-exist")
    .set("Origin", "http://localhost:5173");
  assert.equal(res.headers["access-control-allow-origin"], "http://localhost:5173");
});

test("CORS omits the header for unknown origins", async () => {
  const res = await request(app)
    .get("/api/does-not-exist")
    .set("Origin", "https://evil.example.net");
  assert.equal(res.headers["access-control-allow-origin"], undefined);
});
