import mongoose from "mongoose";
import { toJSONTransform } from "./shared.js";

export const ROLES = ["user", "admin"];

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, "email is required"],
      trim: true,
      lowercase: true,
      unique: true,
      maxlength: [254, "email must be at most 254 characters"],
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "email must be a valid email address",
      ],
    },
    passwordHash: {
      type: String,
      required: [true, "passwordHash is required"],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ROLES,
        message: `role must be one of: ${ROLES.join(", ")}`,
      },
      default: "user",
    },
  },
  {
    timestamps: true,
    toJSON: { transform: toJSONTransform },
  },
);

const User = mongoose.model("User", userSchema);

export default User;
