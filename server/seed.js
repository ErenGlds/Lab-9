import mongoose from "mongoose";
import Author from "./models/Author.js";
import Book from "./models/Book.js";

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

const authorData = [
  { name: "J.R.R. Tolkien", born: 1892 },
  { name: "George Orwell", born: 1903 },
  { name: "Stephen Hawking", born: 1942 },
  { name: "Carl Sagan", born: 1934 },
  { name: "Yuval Noah Harari", born: 1976 },
];

const bookData = [
  {
    title: "The Hobbit",
    authorName: "J.R.R. Tolkien",
    year: 1937,
    genre: "fantasy",
    read: true,
    rating: 5,
    tags: ["adventure", "classic"],
  },
  {
    title: "The Fellowship of the Ring",
    authorName: "J.R.R. Tolkien",
    year: 1954,
    genre: "fantasy",
    read: true,
    rating: 5,
    tags: ["epic"],
  },
  {
    title: "1984",
    authorName: "George Orwell",
    year: 1949,
    genre: "fiction",
    read: true,
    rating: 4,
    tags: ["dystopia", "classic"],
  },
  {
    title: "Animal Farm",
    authorName: "George Orwell",
    year: 1945,
    genre: "fiction",
    read: false,
    rating: null,
    tags: [],
  },
  {
    title: "A Brief History of Time",
    authorName: "Stephen Hawking",
    year: 1988,
    genre: "science",
    read: true,
    rating: 4,
    tags: [],
  },
  {
    title: "Cosmos",
    authorName: "Carl Sagan",
    year: 1980,
    genre: "science",
    read: true,
    rating: null,
    tags: [],
  },
  {
    title: "Sapiens",
    authorName: "Yuval Noah Harari",
    year: 2011,
    genre: "history",
    read: false,
    rating: null,
    tags: [],
  },
  {
    title: "Homo Deus",
    authorName: "Yuval Noah Harari",
    year: 2015,
    genre: "history",
    read: false,
    rating: null,
    tags: ["future"],
  },
];

async function seed() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([Author.init(), Book.init()]);

  await Book.deleteMany({});
  await Author.deleteMany({});

  const authors = await Author.insertMany(authorData);
  const idByName = new Map(authors.map((author) => [author.name, author._id]));

  const books = bookData.map(({ authorName, ...rest }) => ({
    ...rest,
    author: idByName.get(authorName),
  }));
  await Book.insertMany(books);

  console.log(`Seeded ${authors.length} authors and ${books.length} books`);
}

seed()
  .catch((error) => {
    console.error("Seed failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
