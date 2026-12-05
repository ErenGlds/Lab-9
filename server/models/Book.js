import mongoose from "mongoose";
import { toJSONTransform, isValidYear } from "./shared.js";

export const GENRES = [
  "fiction",
  "non-fiction",
  "science",
  "history",
  "fantasy",
  "other",
];

const bookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "title is required"],
      trim: true,
      minlength: [1, "title must be 1 to 100 characters"],
      maxlength: [100, "title must be 1 to 100 characters"],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Author",
      required: [true, "author is required"],
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "owner is required"],
    },
    year: {
      type: Number,
      required: [true, "year is required"],
      validate: {
        validator: isValidYear,
        message: "year must be an integer between 1000 and the current year",
      },
    },
    genre: {
      type: String,
      enum: {
        values: GENRES,
        message: `genre must be one of: ${GENRES.join(", ")}`,
      },
      default: "other",
    },
    read: {
      type: Boolean,
      default: false,
    },
    rating: {
      type: Number,
      default: null,
      validate: {
        validator: (value) =>
          value === null ||
          value === undefined ||
          (Number.isInteger(value) && value >= 1 && value <= 5),
        message: "rating must be an integer from 1 to 5, or null",
      },
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
          minlength: [1, "each tag must be 1 to 20 characters"],
          maxlength: [20, "each tag must be 1 to 20 characters"],
        },
      ],
      default: [],
      validate: {
        validator: (value) => value.length <= 5,
        message: "a book can have at most 5 tags",
      },
    },
  },
  {
    timestamps: true,
    toJSON: { transform: toJSONTransform },
  },
);

bookSchema.pre("validate", function () {
  if (this.rating !== null && this.rating !== undefined && this.read !== true) {
    this.invalidate(
      "rating",
      "rating is only allowed when read is true",
      this.rating,
    );
  }
});

bookSchema.index(
  { owner: 1, author: 1, title: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

const Book = mongoose.model("Book", bookSchema);

export default Book;
