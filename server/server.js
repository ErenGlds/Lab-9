import process from "node:process";
import { Buffer } from "node:buffer";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import Author from "./models/Author.js";
import Book, { GENRES } from "./models/Book.js";
import User from "./models/User.js";
import { requestLogger } from "./middleware/logger.js";
import { validateId } from "./middleware/validateId.js";
import { requireAuth, requireRole, signToken } from "./middleware/auth.js";

const PORT = Number(process.env.PORT) || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const BOOK_FIELDS = [
  "title",
  "author",
  "year",
  "genre",
  "read",
  "rating",
  "tags",
];
const AUTHOR_FIELDS = ["name", "born"];
const BCRYPT_COST = 12;
const DUMMY_HASH = await bcrypt.hash("dummy-password-for-timing", BCRYPT_COST);

const app = express();

app.use(requestLogger);
app.use(cors({ origin: CLIENT_ORIGIN, exposedHeaders: ["X-Total-Count"] }));
app.use(express.json());

const route = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function pick(source, fields) {
  const result = {};
  for (const field of fields) {
    if (source && source[field] !== undefined) {
      result[field] = source[field];
    }
  }
  return result;
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseListQuery(query) {
  const filter = {};
  const problems = [];

  if (typeof query.q === "string" && query.q.trim()) {
    filter.title = { $regex: escapeRegex(query.q.trim()), $options: "i" };
  }
  if (typeof query.tag === "string" && query.tag.trim()) {
    filter.tags = {
      $regex: `^${escapeRegex(query.tag.trim())}$`,
      $options: "i",
    };
  }
  if (typeof query.genre === "string" && query.genre) {
    if (!GENRES.includes(query.genre)) {
      problems.push(`genre must be one of: ${GENRES.join(", ")}`);
    } else {
      filter.genre = query.genre;
    }
  }
  if (query.read !== undefined) {
    if (query.read !== "true" && query.read !== "false") {
      problems.push("read must be true or false");
    } else {
      filter.read = query.read === "true";
    }
  }
  if (typeof query.author === "string" && query.author) {
    if (!mongoose.isObjectIdOrHexString(query.author)) {
      problems.push("author must be a valid ObjectId");
    } else {
      filter.author = query.author;
    }
  }

  const sortFields = { title: "title", year: "year", rating: "rating" };
  let sortField = "createdAt";
  if (query.sort !== undefined && query.sort !== "") {
    if (!sortFields[query.sort]) {
      problems.push("sort must be one of: title, year, rating");
    } else {
      sortField = sortFields[query.sort];
    }
  }
  const order =
    query.order === undefined || query.order === "" ? "asc" : query.order;
  if (order !== "asc" && order !== "desc") {
    problems.push("order must be asc or desc");
  }
  const sort = { [sortField]: order === "desc" ? -1 : 1, _id: 1 };

  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 10 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1) {
    problems.push("page must be a positive integer");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    problems.push("limit must be an integer between 1 and 100");
  }

  return { filter, sort, page, limit, problems };
}

async function authorProblem(authorId) {
  if (!mongoose.isObjectIdOrHexString(authorId)) {
    return "author must be a valid ObjectId";
  }
  const exists = await Author.exists({ _id: authorId });
  return exists ? null : "author does not exist";
}

app.post(
  "/api/auth/register",
  route(async (req, res) => {
    const { email, password } = req.body ?? {};

    if (typeof email !== "string" || typeof password !== "string") {
      return res
        .status(400)
        .json({ error: "email and password are required strings" });
    }
    if (password.length < 8) {
      return res
        .status(400)
        .json({ error: "Password must be at least 8 characters" });
    }
    if (Buffer.byteLength(password, "utf8") > 72) {
      return res
        .status(400)
        .json({ error: "Password must be at most 72 bytes" });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    const user = await User.create({ email, passwordHash });

    res.status(201).json(user);
  }),
);

app.post(
  "/api/auth/login",
  route(async (req, res) => {
    const { email, password } = req.body ?? {};

    if (typeof email !== "string" || typeof password !== "string") {
      return res
        .status(400)
        .json({ error: "email and password are required strings" });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+passwordHash");
    const tooLong = Buffer.byteLength(password, "utf8") > 72;
    const hash = user && !tooLong ? user.passwordHash : DUMMY_HASH;
    const matches = await bcrypt.compare(tooLong ? "" : password, hash);

    if (!user || tooLong || !matches) {
      res.set("WWW-Authenticate", "Bearer");
      return res.status(401).json({ error: "Invalid email or password" });
    }

    res.json({ token: signToken(user), user });
  }),
);

app.get("/api/me", requireAuth, (req, res) => {
  res.json(req.user);
});

app.use("/api/books", requireAuth);
app.use("/api/stats", requireAuth);
app.use("/api/authors", requireAuth);

app.get(
  "/api/authors",
  route(async (req, res) => {
    const authors = await Author.find().sort({ name: 1 });
    res.json(authors);
  }),
);

app.get(
  "/api/authors/:id",
  validateId,
  route(async (req, res) => {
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
    const author = await Author.create(pick(req.body, AUTHOR_FIELDS));
    res.status(201).json(author);
  }),
);

app.patch(
  "/api/authors/:id",
  requireRole("admin"),
  validateId,
  route(async (req, res) => {
    const author = await Author.findById(req.params.id);
    if (!author) {
      return res.status(404).json({ error: "Author not found" });
    }
    author.set(pick(req.body, AUTHOR_FIELDS));
    await author.save();
    res.json(author);
  }),
);

app.delete(
  "/api/authors/:id",
  requireRole("admin"),
  validateId,
  route(async (req, res) => {
    const author = await Author.findById(req.params.id);
    if (!author) {
      return res.status(404).json({ error: "Author not found" });
    }
    const inUse = await Book.exists({ author: author._id });
    if (inUse) {
      return res
        .status(409)
        .json({ error: "Author is used by books and cannot be deleted" });
    }
    await author.deleteOne();
    res.status(204).end();
  }),
);

app.get(
  "/api/books",
  route(async (req, res) => {
    const { filter, sort, page, limit, problems } = parseListQuery(req.query);
    if (problems.length > 0) {
      return res
        .status(400)
        .json({ error: "Invalid query", details: problems });
    }
    filter.owner = req.user._id;

    const [total, books] = await Promise.all([
      Book.countDocuments(filter),
      Book.find(filter)
        .populate("author", "name")
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    res.set("X-Total-Count", String(total));
    res.json(books);
  }),
);

app.get(
  "/api/books/:id",
  validateId,
  route(async (req, res) => {
    const book = await Book.findOne({
      _id: req.params.id,
      owner: req.user._id,
    }).populate("author", "name");
    if (!book) {
      return res.status(404).json({ error: "Book not found" });
    }
    res.json(book);
  }),
);

app.post(
  "/api/books",
  route(async (req, res) => {
    const data = pick(req.body, BOOK_FIELDS);
    const problem = await authorProblem(data.author);
    if (problem) {
      return res.status(400).json({ error: problem });
    }
    const book = await Book.create({ ...data, owner: req.user._id });
    await book.populate("author", "name");
    res.status(201).json(book);
  }),
);

app.put(
  "/api/books/:id",
  validateId,
  route(async (req, res) => {
    const book = await Book.findOne({
      _id: req.params.id,
      owner: req.user._id,
    });
    if (!book) {
      return res.status(404).json({ error: "Book not found" });
    }
    const data = pick(req.body, BOOK_FIELDS);
    const problem = await authorProblem(data.author);
    if (problem) {
      return res.status(400).json({ error: problem });
    }
    for (const field of BOOK_FIELDS) {
      book.set(field, data[field]);
    }
    await book.save();
    await book.populate("author", "name");
    res.json(book);
  }),
);

app.patch(
  "/api/books/:id",
  validateId,
  route(async (req, res) => {
    const book = await Book.findOne({
      _id: req.params.id,
      owner: req.user._id,
    });
    if (!book) {
      return res.status(404).json({ error: "Book not found" });
    }
    const data = pick(req.body, BOOK_FIELDS);
    if (data.author !== undefined) {
      const problem = await authorProblem(data.author);
      if (problem) {
        return res.status(400).json({ error: problem });
      }
    }
    book.set(data);
    await book.save();
    await book.populate("author", "name");
    res.json(book);
  }),
);

app.delete(
  "/api/books/:id",
  validateId,
  route(async (req, res) => {
    const book = await Book.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });
    if (!book) {
      return res.status(404).json({ error: "Book not found" });
    }
    res.status(204).end();
  }),
);

app.get(
  "/api/stats",
  route(async (req, res) => {
    const mine = { $match: { owner: req.user._id } };

    const [totals] = await Book.aggregate([
      mine,
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          read: { $sum: { $cond: ["$read", 1, 0] } },
          averageRating: { $avg: "$rating" },
        },
      },
    ]);
    const byGenre = await Book.aggregate([
      mine,
      { $group: { _id: "$genre", count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);

    const total = totals?.total ?? 0;
    const read = totals?.read ?? 0;

    res.json({
      total,
      read,
      unread: total - read,
      averageRating: totals?.averageRating ?? null,
      byGenre: byGenre.map((row) => ({ genre: row._id, count: row.count })),
    });
  }),
);

app.use("/api", (req, res) => {
  res.status(404).json({ error: "Not found" });
});

function handleError(err, res) {
  if (err instanceof mongoose.Error.ValidationError) {
    const details = {};
    for (const [field, issue] of Object.entries(err.errors)) {
      details[field] = issue.message;
    }
    return res.status(400).json({ error: "Validation failed", details });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: `Invalid value for ${err.path}` });
  }
  if (err.code === 11000) {
    if (err.keyPattern?.email) {
      return res
        .status(409)
        .json({ error: "An account with this email already exists" });
    }
    if (err.keyPattern?.name) {
      return res
        .status(409)
        .json({ error: "An author with this name already exists" });
    }
    return res
      .status(409)
      .json({ error: "You already have this book by this author" });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body is not valid JSON" });
  }
  return null;
}

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }
  if (handleError(err, res)) {
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

async function start() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    console.error(
      "JWT_SECRET is missing or shorter than 32 characters. Set it in server/.env.",
    );
    process.exit(1);
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI is not set. Set it in server/.env.");
    process.exit(1);
  }

  try {
    await mongoose.connect(uri);
    await Promise.all([Author.init(), Book.init(), User.init()]);
  } catch (err) {
    console.error("Could not connect to MongoDB:", err.message);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

start();
