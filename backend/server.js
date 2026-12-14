import "./config/env.js";
import cors from "cors";
import path from "path";
import { existsSync } from "fs";
import { fileURLToPath } from "url";
import express from "express";
import products from "./Routes/Product.Routes.js";
import User from "./Routes/User.Routes.js";
import orders from "./Routes/Order.Routes.js";
import theme from "./Routes/Theme.Routes.js";
import messages from "./Routes/Message.Routes.js";

import { connectDB } from "./config/db.js";
import { verifyMailer } from "./config/mailer.js";
import { buildCorsOptions } from "./config/cors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 5000;
const app = express();

app.disable("x-powered-by");

if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1); // Behind a proxy (Render), so req.ip is the real client
}

app.use(cors(buildCorsOptions()));
// 1 MB covers a 512 KB avatar once it is base64-encoded inside JSON; other
// endpoints never need more than a few KB.
app.use(express.json({ limit: "1mb" })); // Accept JSON data

// Prevent browser caching of API responses (avoids stale 304 responses)
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

app.use("/api/users", User);
app.use("/api/products", products);
app.use("/api/orders", orders);
app.use("/api/theme", theme);
app.use("/api/contact", messages);

// In production, serve the built React frontend from the same server
const frontendDist = path.resolve(__dirname, "..", "frontend", "dist");
if (process.env.NODE_ENV === "production" && existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.use((req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(frontendDist, "index.html"));
  });
}

// 404 handler for unknown API routes
app.use("/api", (req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// Central error handler
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  // 4xx errors (bad JSON, payload too large, ...) are client mistakes and are
  // expected during normal use — only log real server failures.
  if (status >= 500) console.error(err.stack);
  res.status(status).json({ message: err.message || "Server error" });
});

const start = async () => {
  // Connect before accepting traffic; connectDB() exits on failure.
  await connectDB();
  app.listen(PORT, () => {
    verifyMailer();
    console.log("server started at http://localhost:" + PORT);
  });
};

// Tests import this module to exercise the app with supertest; they must not
// open a port or connect to the real database.
if (process.env.NODE_ENV !== "test") {
  start();
}

export default app;
