import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import Author from "./models/Author.js";
import Book from "./models/Book.js";

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

const app = express();

app.use(
  cors({
    origin: CLIENT_ORIGIN,
    exposedHeaders: ["X-Total-Count", "Location"],
  }),
);
app.use(express.json());

function handleError(err, res, next) {
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((item) => item.message);
    return res.status(400).json({ error: "Validation failed", details });
  }

  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: `Invalid value for "${err.path}"` });
  }

  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern ?? {});
    const message = fields.includes("name")
      ? "An author with this name already exists"
      : "A book with this title and author already exists";
    return res.status(409).json({ error: message });
  }

  next(err);
}

function route(handler) {
  return async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (err) {
      handleError(err, res, next);
    }
  };
}

function pick(body, keys) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return {};
  }
  return Object.fromEntries(
    keys.filter((key) => key in body).map((key) => [key, body[key]]),
  );
}

function badId(res) {
  return res.status(400).json({ error: "id must be a valid ObjectId" });
}

app.get(
  "/api/authors",
  route(async (req, res) => {
    const authors = await Author.find().sort({ name: 1 });
    res.json(authors);
  }),
);

app.get(
  "/api/authors/:id",
  route(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return badId(res);

    const author = await Author.findById(req.params.id);
    if (!author) {
      return res.status(404).json({ error: "Author not found" });
    }

    res.json(author);
  }),
);

app.post(
  "/api/authors",
  route(async (req, res) => {
    const author = await Author.create(pick(req.body, ["name", "born"]));
    res.status(201).location(`/api/authors/${author.id}`).json(author);
  }),
);

app.patch(
  "/api/authors/:id",
  route(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return badId(res);

    const author = await Author.findById(req.params.id);
    if (!author) {
      return res.status(404).json({ error: "Author not found" });
    }

    author.set(pick(req.body, ["name", "born"]));
    await author.save();
    res.json(author);
  }),
);

app.delete(
  "/api/authors/:id",
  route(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return badId(res);

    const author = await Author.findById(req.params.id);
    if (!author) {
      return res.status(404).json({ error: "Author not found" });
    }

    const bookCount = await Book.countDocuments({ author: author._id });
    if (bookCount > 0) {
      return res.status(409).json({
        error: `Cannot delete "${author.name}": the author still has ${bookCount} book(s)`,
      });
    }

    await author.deleteOne();
    res.status(204).end();
  }),
);

app.use("/api", (req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body is not valid JSON" });
  }

  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body is too large" });
  }

  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
});

async function start() {
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    await Promise.all([Author.init(), Book.init()]);
  } catch (error) {
    console.error(`Could not connect to MongoDB: ${error.message}`);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

start();
