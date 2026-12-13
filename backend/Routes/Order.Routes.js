import express from "express";
import {
  createOrder,
  getMyOrders,
  getOrderById,
  trackOrder,
  getAllOrders,
  updateOrderStatus,
} from "../Controller/Order.controller.js";
import { protect, authorize } from "../middleware/auth.js";
import { trackLimiter } from "../middleware/rateLimit.js";

const router = express.Router();

// Public: track by tracking number (minimal data, rate-limited)
router.get("/track/:trackingNumber", trackLimiter, trackOrder);

// Admin Only (keep above "/:id" so "admin" doesn't match the id param)
router.get("/admin/all", protect, authorize("admin"), getAllOrders);
router.put("/admin/:id/status", protect, authorize("admin"), updateOrderStatus);

// Authenticated
router.post("/", protect, createOrder);
router.get("/my-orders", protect, getMyOrders);
router.get("/:id", protect, getOrderById);

export default router;