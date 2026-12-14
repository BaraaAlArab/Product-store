import User from "../models/User.model.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import {
  sendPasswordResetCode,
  sendPasswordChangedEmail,
  sendWelcomeEmail,
} from "../config/mailer.js";
import {normalizePhone, PHONE_FORMAT_MESSAGE} from "../utils/phone.js";

// The schema lowercases/trims emails on save, but query filters bypass schema
// setters — so input must be normalised before every lookup.
const normalizeEmail = (value) => String(value ?? "").trim().toLowerCase();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const duplicateAccountMessage = (error) => {
  const field = Object.keys(error.keyPattern ?? {})[0];
  if (field === "telephone") return "This phone number is already registered.";
  if (field === "email") return "This email is already registered.";
  return "An account with those details already exists.";
};

// Profile pictures are stored as small base64 data URLs. That survives deploys
// on hosts with an ephemeral filesystem, and keeps the API dependency-free.
// Only raster formats that browsers render safely inside <img> are accepted.
const MAX_AVATAR_BYTES = 512 * 1024;
const AVATAR_PATTERN =
  /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/;

const hasValidImageSignature = (mime, buffer) => {
  const head = buffer.subarray(0, 12);
  if (mime === "image/png") {
    return head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  }
  if (mime === "image/jpeg") {
    return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  }
  if (mime === "image/gif") {
    return head.subarray(0, 4).toString("ascii") === "GIF8";
  }
  if (mime === "image/webp") {
    return (
      head.subarray(0, 4).toString("ascii") === "RIFF" &&
      head.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
};

// Register (default client)

export const registerClient = async (req, res) => {
  try {
    const {name,telephone,DOB, password } = req.body;
    const email = normalizeEmail(req.body.email);
    if (!name || !telephone || !email || !password) {
      return res.status(400).json({ message: "Please provide all required fields" });
    }
    if (!EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }

    const normalizedTelephone = normalizePhone(telephone);
    if (!normalizedTelephone) {
      return res.status(400).json({ message: PHONE_FORMAT_MESSAGE });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({message: "This email is already registered"});
    }
    const existingPhone = await User.findOne({telephone: normalizedTelephone});
    if (existingPhone) {
      return res.status(400).json({message: "This phone number is already registered"});
    }

    const user = new User({
      name,
      telephone: normalizedTelephone,
      DOB,
      email,
      password,
    });
    await user.save();

    // Fire-and-forget: registration must not fail because email delivery did.
    sendWelcomeEmail(email, name).catch((error) =>
      console.error("Welcome email crashed:", error.message)
    );

    res.status(201).json({ message: "User registered successfully" });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: duplicateAccountMessage(error) });
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: "Server error" });
  }
};

// Login
export const loginUser = async (req, res) => {
  try {
    const { password } = req.body;
    const email = normalizeEmail(req.body.email);

    const user = await User.findOne({ email }).select("+password");
    if (!user) return res.status(401).json({ message: "Invalid credentials" });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ message: "Invalid credentials" });

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.status(200).json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch {
    res.status(500).json({ message: "Server error" });
  }
};
//Signout User
export const signoutUser = async (req, res) => {
  try {
    // Invalidate the token on the client side by instructing the client to delete it
    res.status(200).json({ message: "User signed out successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

// change password
export const changepassword = async (req,res) =>{
  try{
    const {oldPassword,newPassword}= req.body;
    if (!oldPassword || !newPassword) {
      return res.status(400).json({message:"Old and new passwords are required"});
    }

    const user = await User.findById(req.user.id).select("+password");
    if (!user) return res.status(401).json({message:"User not found"});
    const match = await bcrypt.compare(oldPassword,user.password);

    if (!match) return res.status(401).json({message:"Invalid credentials"});

    user.password = newPassword;
    await user.save();

    sendPasswordChangedEmail(user.email).catch((error) =>
      console.error("Password changed email crashed:", error.message)
    );

    res.status(200).json({message:"Password changed successfully"});
  } catch (error){
    if (error.name === "ValidationError") {
      return res.status(400).json({message: error.message});
    }
    res.status(500).json({message:"Server error"});
  }
};


export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.status(200).json(user);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

// Update the signed-in user's own account details. Deliberately whitelisted:
// email (login identity) and role can only be changed by an admin.
export const updateProfile = async (req, res) => {
  try {
    const {name, telephone, DOB, address} = req.body ?? {};
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== "string" || name.trim().length === 0) {
        return res.status(400).json({message: "Name is required"});
      }
      if (name.trim().length > 80) {
        return res
          .status(400)
          .json({message: "Name must be 80 characters or less"});
      }
      updates.name = name.trim();
    }

    if (telephone !== undefined) {
      if (typeof telephone !== "string" || telephone.trim().length === 0) {
        return res.status(400).json({message: "Phone number is required"});
      }
      if (telephone.trim().length > 30) {
        return res.status(400).json({message: "Phone number is too long"});
      }
      const normalizedTelephone = normalizePhone(telephone);
      if (!normalizedTelephone) {
        return res.status(400).json({message: PHONE_FORMAT_MESSAGE});
      }
      const phoneTaken = await User.exists({
        telephone: normalizedTelephone,
        _id: {$ne: req.user.id},
      });
      if (phoneTaken) {
        return res
          .status(400)
          .json({message: "This phone number is already registered"});
      }
      updates.telephone = normalizedTelephone;
    }

    if (address !== undefined) {
      if (typeof address !== "string") {
        return res.status(400).json({message: "Address must be text"});
      }
      if (address.trim().length > 300) {
        return res
          .status(400)
          .json({message: "Address must be 300 characters or less"});
      }
      updates.address = address.trim();
    }

    if (DOB !== undefined) {
      if (DOB === null || DOB === "") {
        updates.DOB = null;
      } else {
        const dob = new Date(DOB);
        if (Number.isNaN(dob.getTime())) {
          return res.status(400).json({message: "Date of birth is invalid"});
        }
        if (dob.getTime() > Date.now()) {
          return res
            .status(400)
            .json({message: "Date of birth cannot be in the future"});
        }
        updates.DOB = dob;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({message: "No profile fields to update"});
    }

    const user = await User.findByIdAndUpdate(req.user.id, updates, {
      returnDocument: "after",
      runValidators: true,
    }).select("-password");
    if (!user) return res.status(404).json({message: "User not found"});

    res.status(200).json({message: "Profile updated", user});
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({message: duplicateAccountMessage(error)});
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({message: error.message});
    }
    res.status(500).json({message: "Server error"});
  }
};

// Set or clear the signed-in user's profile picture.
export const updateAvatar = async (req, res) => {
  try {
    const { avatar } = req.body ?? {};
    if (typeof avatar !== "string") {
      return res.status(400).json({ message: "Avatar must be an image." });
    }
    const value = avatar.trim();

    if (value === "") {
      const user = await User.findByIdAndUpdate(
        req.user.id,
        { avatar: "" },
        { returnDocument: "after" },
      ).select("-password");
      if (!user) return res.status(404).json({ message: "User not found" });
      return res
        .status(200)
        .json({ message: "Profile picture removed", avatar: "" });
    }

    const match = AVATAR_PATTERN.exec(value);
    if (!match) {
      return res
        .status(400)
        .json({ message: "Please upload a PNG, JPEG, WebP or GIF image." });
    }

    const [, mime, base64] = match;
    const buffer = Buffer.from(base64, "base64");
    if (buffer.length === 0 || buffer.length > MAX_AVATAR_BYTES) {
      return res
        .status(400)
        .json({ message: "Image must be smaller than 512 KB." });
    }
    if (!hasValidImageSignature(mime, buffer)) {
      return res.status(400).json({ message: "That file is not a valid image." });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { avatar: value },
      { returnDocument: "after", runValidators: true },
    ).select("-password");
    if (!user) return res.status(404).json({ message: "User not found" });

    res
      .status(200)
      .json({ message: "Profile picture updated", avatar: user.avatar });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: "Server error" });
  }
};

// Forgot password — emails a 6-digit reset code.
// Never reveal whether the email is registered: the response is identical
// whether or not an account was found, so nobody can probe for accounts.
const RESET_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_RESET_ATTEMPTS = 5;
const hashCode = (code) => crypto.createHash("sha256").update(code).digest("hex");

export const forgotPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!email) return res.status(400).json({ message: "Email is required" });

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(200).json({
        message: "If that email exists, a 6-digit reset code has been sent.",
      });
    }

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
    user.resetPasswordToken = hashCode(code);
    user.resetPasswordExpire = new Date(Date.now() + RESET_CODE_TTL_MS);
    user.resetPasswordAttempts = 0;
    await user.save();

    // Fire-and-forget: the response must not wait on the email provider.
    sendPasswordResetCode(email, code).catch((error) =>
      console.error("Password reset email crashed:", error.message)
    );

    // Development convenience only — never print a live code in production.
    if (process.env.NODE_ENV !== "production") {
      console.log(`\n[Password Reset] code for ${email}: ${code}\n`);
    }

    res.status(200).json({
      message: "If that email exists, a 6-digit reset code has been sent.",
      devResetCode: process.env.NODE_ENV !== "production" ? code : undefined,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

// Reset password by exchanging the emailed code for a new password
export const resetPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const code = String(req.body.code ?? "").trim();
    const { newPassword } = req.body;

    if (!email || !/^\d{6}$/.test(code) || !newPassword) {
      return res
        .status(400)
        .json({ message: "Email, 6-digit code and new password are required" });
    }

    const user = await User.findOne({ email }).select(
      "+password +resetPasswordToken +resetPasswordExpire +resetPasswordAttempts"
    );
    const invalidCode = () =>
      res.status(400).json({ message: "Invalid or expired code" });

    if (!user || !user.resetPasswordToken || !user.resetPasswordExpire) {
      return invalidCode();
    }

    if (user.resetPasswordExpire.getTime() < Date.now()) {
      user.resetPasswordToken = undefined;
      user.resetPasswordExpire = undefined;
      user.resetPasswordAttempts = 0;
      await user.save();
      return invalidCode();
    }

    if ((user.resetPasswordAttempts || 0) >= MAX_RESET_ATTEMPTS) {
      return res
        .status(429)
        .json({ message: "Too many attempts. Request a new code." });
    }

    // Constant-time comparison; both sides are fixed-length SHA-256 hex digests.
    const expected = Buffer.from(user.resetPasswordToken, "hex");
    const actual = Buffer.from(hashCode(code), "hex");
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      user.resetPasswordAttempts = (user.resetPasswordAttempts || 0) + 1;
      await user.save();
      return invalidCode();
    }

    user.password = newPassword;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    user.resetPasswordAttempts = 0;
    await user.save();

    sendPasswordChangedEmail(user.email).catch((error) =>
      console.error("Password changed email crashed:", error.message)
    );

    res.status(200).json({ message: "Password reset successfully. You can now sign in." });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: "Server error" });
  }
};

export const getAllUsers = async (req, res) => {
  try {
    const users = await User.find().select("-password");
    res.status(200).json(users);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, role } = req.body;

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (name !== undefined) user.name = name;
    if (email !== undefined) user.email = email;
    if (role !== undefined) {
      if (!["client", "admin"].includes(role)) {
        return res.status(400).json({ message: "Invalid role" });
      }
      user.role = role;
    }

    const saved = await user.save();
    const { password, ...safeUser } = saved.toObject();
    res.status(200).json(safeUser);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: "Email already in use" });
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: "Server error" });
  }
};

export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (id === req.user.id) {
      return res.status(400).json({ message: "You cannot delete your own account" });
    }
    const user = await User.findByIdAndDelete(id);
    if (!user) return res.status(404).json({ message: "User not found" });
    res.status(200).json({ message: "User deleted" });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};