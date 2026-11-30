import mongoose from "mongoose";
import { toJSONTransform, isValidYear } from "./shared.js";

const authorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "name is required"],
      trim: true,
      minlength: [1, "name must be 1 to 100 characters"],
      maxlength: [100, "name must be 1 to 100 characters"],
      unique: true,
    },
    born: {
      type: Number,
      validate: {
        validator: (value) => value == null || isValidYear(value),
        message: "born must be an integer between 1000 and the current year",
      },
    },
  },
  {
    timestamps: true,
    toJSON: { transform: toJSONTransform },
  },
);

const Author = mongoose.model("Author", authorSchema);

export default Author;
