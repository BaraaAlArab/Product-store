import express from "express";
import {
  registerClient,
  loginUser,
  signoutUser,
  changepassword,
  getMe,
  updateProfile,
  updateAvatar,
  getAllUsers,
  updateUser,
  deleteUser,
  forgotPassword,
  resetPassword,
} from "../Controller/User.controller.js";
import { authorize, protect } from "../middleware/auth.js";
import { authLimiter } from "../middleware/rateLimit.js";

const router = express.Router();

// Public
router.post("/register", authLimiter, registerClient);
router.post("/login", authLimiter, loginUser);
router.post("/signout", signoutUser);
router.post("/forgot-password", authLimiter, forgotPassword);
router.post("/reset-password", authLimiter, resetPassword);

// Authenticated
router.get("/me", protect, getMe);
router.put("/me", protect, updateProfile);
router.put("/me/avatar", protect, updateAvatar);
router.post("/changePassword", protect, changepassword);

// Admin Only
router.get("/admin/users", protect, authorize("admin"), getAllUsers);
router.put("/admin/users/:id", protect, authorize("admin"), updateUser);
router.delete("/admin/users/:id", protect, authorize("admin"), deleteUser);

export default router;
