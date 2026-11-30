import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import Author from "./models/Author.js";
import Book, { GENRES } from "./models/Book.js";

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

const SORT_FIELDS = ["title", "year", "rating", "createdAt"];
const QUERY_KEYS = [
  "genre",
  "read",
  "author",
  "tag",
  "q",
  "sort",
  "order",
  "limit",
  "page",
];
const BOOK_FIELDS = [
  "title",
  "author",
  "year",
  "genre",
  "read",
  "rating",
  "tags",
];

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

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pick(body, keys) {
  if (!isObject(body)) {
    return {};
  }
  return Object.fromEntries(
    keys.filter((key) => key in body).map((key) => [key, body[key]]),
  );
}

function badId(res) {
  return res.status(400).json({ error: "id must be a valid ObjectId" });
}

async function authorProblem(authorId) {
  if (!mongoose.isObjectIdOrHexString(authorId)) {
    return "author must be the id of an existing author";
  }
  const exists = await Author.exists({ _id: authorId });
  return exists ? null : "author does not exist: no author has this id";
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseListQuery(query) {
  for (const key of QUERY_KEYS) {
    if (Array.isArray(query[key])) {
      return { error: `Query parameter "${key}" must not be repeated` };
    }
  }

  const {
    genre,
    read,
    author,
    tag,
    q,
    sort = "createdAt",
    order = "asc",
  } = query;
  const filter = {};

  if (genre !== undefined) {
    if (!GENRES.includes(genre)) {
      return { error: `genre must be one of: ${GENRES.join(", ")}` };
    }
    filter.genre = genre;
  }

  if (read !== undefined) {
    if (read !== "true" && read !== "false") {
      return { error: 'read must be "true" or "false"' };
    }
    filter.read = read === "true";
  }

  if (author !== undefined) {
    if (!mongoose.isObjectIdOrHexString(author)) {
      return { error: "author must be a valid author id" };
    }
    filter.author = author;
  }

  if (tag !== undefined) {
    if (tag.trim() === "") {
      return { error: "tag must not be empty" };
    }
    filter.tags = tag.trim().toLowerCase();
  }

  if (q !== undefined && q.trim() !== "") {
    filter.title = { $regex: escapeRegex(q.trim()), $options: "i" };
  }

  if (!SORT_FIELDS.includes(sort)) {
    return { error: `sort must be one of: ${SORT_FIELDS.join(", ")}` };
  }

  if (order !== "asc" && order !== "desc") {
    return { error: 'order must be "asc" or "desc"' };
  }

  const limit =
    query.limit === undefined
      ? 10
      : /^\d+$/.test(query.limit)
        ? Number(query.limit)
        : 0;
  if (limit < 1 || limit > 50) {
    return { error: "limit must be an integer from 1 to 50" };
  }

  const page =
    query.page === undefined
      ? 1
      : /^\d+$/.test(query.page)
        ? Number(query.page)
        : 0;
  if (page < 1) {
    return { error: "page must be a positive integer" };
  }

  return { filter, sort, direction: order === "desc" ? -1 : 1, limit, page };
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

app.get(
  "/api/books",
  route(async (req, res) => {
    const parsed = parseListQuery(req.query);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    const { filter, sort, direction, limit, page } = parsed;

    const [books, total] = await Promise.all([
      Book.find(filter)
        .collation({ locale: "en", strength: 2 })
        .sort({ [sort]: direction, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("author", "name"),
      Book.countDocuments(filter),
    ]);

    res.set("X-Total-Count", String(total));
    res.json(books);
  }),
);

app.get(
  "/api/books/:id",
  route(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return badId(res);

    const book = await Book.findById(req.params.id).populate("author", "name");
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

    if (data.author !== undefined) {
      const problem = await authorProblem(data.author);
      if (problem) {
        return res.status(400).json({ error: problem });
      }
    }

    const book = await Book.create(data);
    await book.populate("author", "name");
    res.status(201).location(`/api/books/${book.id}`).json(book);
  }),
);

app.put(
  "/api/books/:id",
  route(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return badId(res);

    const book = await Book.findById(req.params.id);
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

    book.set({
      title: undefined,
      author: undefined,
      year: undefined,
      genre: "other",
      read: false,
      rating: null,
      tags: [],
      ...data,
    });
    await book.save();
    await book.populate("author", "name");
    res.json(book);
  }),
);

app.patch(
  "/api/books/:id",
  route(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return badId(res);

    if (!isObject(req.body)) {
      return res
        .status(400)
        .json({ error: "Request body must be a JSON object" });
    }

    const book = await Book.findById(req.params.id);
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
  route(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return badId(res);

    const book = await Book.findById(req.params.id);
    if (!book) {
      return res.status(404).json({ error: "Book not found" });
    }

    await book.deleteOne();
    res.status(204).end();
  }),
);

app.get(
  "/api/stats",
  route(async (req, res) => {
    const [totals, genres] = await Promise.all([
      Book.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            read: { $sum: { $cond: ["$read", 1, 0] } },
            ratingSum: {
              $sum: { $cond: [{ $isNumber: "$rating" }, "$rating", 0] },
            },
            ratingCount: { $sum: { $cond: [{ $isNumber: "$rating" }, 1, 0] } },
          },
        },
      ]),
      Book.aggregate([
        { $group: { _id: "$genre", count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const summary = totals[0] ?? {
      total: 0,
      read: 0,
      ratingSum: 0,
      ratingCount: 0,
    };
    const averageRating =
      summary.ratingCount === 0
        ? null
        : Math.round((summary.ratingSum / summary.ratingCount) * 10) / 10;

    res.json({
      total: summary.total,
      read: summary.read,
      unread: summary.total - summary.read,
      averageRating,
      byGenre: Object.fromEntries(genres.map((item) => [item._id, item.count])),
    });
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
