// Integration tests: these DO write to a database, so they are opt-in.
//
// In backend/.env add a separate database, e.g.:
//   TEST_MONGO_URI=mongodb+srv://.../product-store-test
//
// They never touch MONGO_URI, and they delete everything they create.
// The `--test-concurrency=1` default keeps the ordered flow below reliable.

import test, {after, before} from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import "./helpers.js";

const TEST_URI = process.env.TEST_MONGO_URI;

if (!TEST_URI) {
  test(
    "integration tests",
    {skip: "Set TEST_MONGO_URI in backend/.env to run database tests"},
    () => {}
  );
} else {
  const {default: app} = await import("../server.js");
  const {default: User} = await import("../models/User.model.js");
  const {default: Product} = await import("../models/Product.model.js");

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const email = `client-${stamp}@example.com`;
  const adminEmail = `admin-${stamp}@example.com`;
  const unknownEmail = `nobody-${stamp}@example.com`;

  const createdUserIds = [];
  const createdProductIds = [];

  let token;
  let adminToken;
  let productId;
  let resetCode;

  before(async () => {
    await mongoose.connect(TEST_URI);
    const dbName = mongoose.connection.name;
    if (!/test/i.test(dbName)) {
      throw new Error(
        `Refusing to run: TEST_MONGO_URI points at "${dbName}", which does not look like a test database.`
      );
    }
    console.log(`Integration tests using database "${dbName}"`);
  });

  after(async () => {
    await User.deleteMany({_id: {$in: createdUserIds}});
    await Product.deleteMany({_id: {$in: createdProductIds}});
    await mongoose.disconnect();
  });

  test("register creates a client account", async () => {
    const res = await request(app).post("/api/users/register").send({
      name: "Test Client",
      telephone: "555-0100",
      email,
      password: "TestPass1",
    });
    assert.equal(res.status, 201);

    const user = await User.findOne({email});
    assert.ok(user);
    createdUserIds.push(user._id);
    // Password is hashed, never stored in plain text.
    assert.notEqual(user.password, "TestPass1");
  });

  test("duplicate email registration is rejected", async () => {
    const res = await request(app).post("/api/users/register").send({
      name: "Duplicate",
      telephone: "555-0101",
      email: email.toUpperCase(),
      password: "TestPass1",
    });
    assert.equal(res.status, 400);
  });

  test("login normalises email case and returns a token", async () => {
    const res = await request(app).post("/api/users/login").send({
      email: email.toUpperCase(),
      password: "TestPass1",
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, email);
    assert.ok(res.body.token);
    token = res.body.token;
  });

  test("wrong password is rejected", async () => {
    const res = await request(app).post("/api/users/login").send({
      email,
      password: "WrongPass1",
    });
    assert.equal(res.status, 401);
  });

  test("GET /me returns the authenticated user", async () => {
    const res = await request(app)
      .get("/api/users/me")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.email, email);
    assert.equal(res.body.password, undefined);
  });

  test("forgot-password never reveals whether an account exists", async () => {
    const known = await request(app)
      .post("/api/users/forgot-password")
      .send({email});
    assert.equal(known.status, 200);
    assert.match(known.body.devResetCode, /^\d{6}$/);
    resetCode = known.body.devResetCode;

    const unknown = await request(app)
      .post("/api/users/forgot-password")
      .send({email: unknownEmail});
    assert.equal(unknown.status, 200);
    assert.equal(unknown.body.devResetCode, undefined);
    assert.equal(unknown.body.message, known.body.message);
  });

  test("reset-password rejects a wrong code", async () => {
    const res = await request(app).post("/api/users/reset-password").send({
      email,
      code: "000000",
      newPassword: "NewPass123",
    });
    assert.equal(res.status, 400);
  });

  test("reset-password enforces the password rule", async () => {
    const res = await request(app).post("/api/users/reset-password").send({
      email,
      code: resetCode,
      newPassword: "weak",
    });
    assert.equal(res.status, 400);
  });

  test("reset-password accepts the emailed code once", async () => {
    const first = await request(app).post("/api/users/reset-password").send({
      email,
      code: resetCode,
      newPassword: "NewPass123",
    });
    assert.equal(first.status, 200);

    const reuse = await request(app).post("/api/users/reset-password").send({
      email,
      code: resetCode,
      newPassword: "AnotherPass1",
    });
    assert.equal(reuse.status, 400);

    const oldPassword = await request(app)
      .post("/api/users/login")
      .send({email, password: "TestPass1"});
    assert.equal(oldPassword.status, 401);

    const newPassword = await request(app)
      .post("/api/users/login")
      .send({email, password: "NewPass123"});
    assert.equal(newPassword.status, 200);
  });

  test("non-admins cannot create products", async () => {
    const res = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${token}`)
      .send({name: "Hacked", price: 1, image: "x.png"});
    assert.equal(res.status, 403);
  });

  test("admin can create a product and onSale is derived", async () => {
    const admin = await User.create({
      name: "Test Admin",
      telephone: "555-0200",
      email: adminEmail,
      password: "AdminPass1",
      role: "admin",
    });
    createdUserIds.push(admin._id);

    const login = await request(app)
      .post("/api/users/login")
      .send({email: adminEmail, password: "AdminPass1"});
    assert.equal(login.status, 200);
    adminToken = login.body.token;

    const res = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Test Shirt",
        price: 10,
        oldPrice: 20,
        image: "shirt.png",
        stock: 3,
      });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.onSale, true);
    productId = res.body.data._id;
    createdProductIds.push(productId);
  });

  test("update-product whitelists fields and accepts oldPrice: null", async () => {
    const res = await request(app)
      .put(`/api/products/${productId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Updated Shirt",
        price: 12,
        oldPrice: null,
        createdAt: "2000-01-01T00:00:00.000Z",
      });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.name, "Updated Shirt");
    assert.equal(res.body.data.oldPrice, null);
    // createdAt was not in the whitelist and must be untouched.
    assert.notEqual(
      new Date(res.body.data.createdAt).getUTCFullYear(),
      2000
    );
  });

  test("deleting a product works for admins", async () => {
    const res = await request(app)
      .delete(`/api/products/${productId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(res.status, 200);
  });
}
