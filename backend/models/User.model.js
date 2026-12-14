import Mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new Mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    telephone:{
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    DOB:{
      type: Date,
    },   
    address: {
      type: String,
      trim: true,
      default: "",
      maxlength: [300, "Address must be 300 characters or less"],
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    password: {
      type: String,
      select: false,
      required: true,
      minlength: [8, "Password must be at least 8 characters"],
      validate: {
        validator: function (value) {
          if (!value || value.length < 8) return false;
          return /[A-Z]/.test(value) && /[0-9]/.test(value);
        },
        message:
          "Password must be at least 8 characters and contain an uppercase letter and a number",
      },
    },
    role: {
      type: String,
      enum: ["client", "admin"],
      default: "client",
    },
    avatar: {
      type: String,
      default: "",
    },
    resetPasswordToken: {
      type: String,
      select: false,
    },
    resetPasswordExpire: {
      type: Date,
      select: false,
    },
    resetPasswordAttempts: {
      type: Number,
      default: 0,
      select: false,
    },

  },
  {timestamps: true},
);
userSchema.pre("save", async function () {
  // Modern async middleware (no next()): compatible with Mongoose 8 and 9.
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 10);
});
const User = Mongoose.model("User", userSchema);

export default User;
