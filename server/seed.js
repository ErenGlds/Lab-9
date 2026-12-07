/* global process */
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import Author from "./models/Author.js";
import Book, { GENRES } from "./models/Book.js";
import User from "./models/User.js";

const uri = process.env.MONGODB_URI;
const password = process.env.SEED_PASSWORD;

if (!uri || !password) {
  console.error("MONGODB_URI and SEED_PASSWORD must be set in server/.env.");
  process.exit(1);
}

async function seed() {
  await mongoose.connect(uri);

  try {
    await Promise.all([
      Book.deleteMany({}),
      Author.deleteMany({}),
      User.deleteMany({}),
    ]);
    await Book.syncIndexes();

    const passwordHash = await bcrypt.hash(password, 12);
    const [admin, alice, bob] = await User.create([
      { email: "root@example.com", passwordHash, role: "admin" },
      { email: "alice@example.com", passwordHash },
      { email: "bob@example.com", passwordHash },
    ]);

    const [leGuin, asimov, butler, pratchett, herbert] = await Author.create([
      { name: "Ursula K. Le Guin" },
      { name: "Isaac Asimov" },
      { name: "Octavia E. Butler" },
      { name: "Terry Pratchett" },
      { name: "Frank Herbert" },
    ]);

    const [genreA, genreB, genreC] = GENRES;

    await Book.create([
      {
        owner: alice._id,
        author: leGuin._id,
        title: "The Dispossessed",
        year: 1974,
        genre: genreA,
        read: true,
        rating: 5,
        tags: ["utopia", "classic"],
      },
      {
        owner: alice._id,
        author: asimov._id,
        title: "Foundation",
        year: 1951,
        genre: genreB,
        read: true,
        rating: 4,
        tags: ["empire"],
      },
      {
        owner: alice._id,
        author: butler._id,
        title: "Kindred",
        year: 1979,
        genre: genreC,
        read: false,
      },
      {
        owner: alice._id,
        author: pratchett._id,
        title: "Guards! Guards!",
        year: 1989,
        genre: genreA,
        read: false,
        tags: ["humor"],
      },
      {
        owner: bob._id,
        author: herbert._id,
        title: "Dune",
        year: 1965,
        genre: genreB,
        read: true,
        rating: 5,
        tags: ["desert", "classic"],
      },
      {
        owner: bob._id,
        author: asimov._id,
        title: "Foundation",
        year: 1951,
        genre: genreB,
        read: false,
      },
      {
        owner: bob._id,
        author: butler._id,
        title: "Parable of the Sower",
        year: 1993,
        genre: genreC,
        read: true,
        rating: 4,
      },
      {
        owner: bob._id,
        author: leGuin._id,
        title: "A Wizard of Earthsea",
        year: 1968,
        genre: genreA,
        read: false,
      },
      {
        owner: bob._id,
        author: pratchett._id,
        title: "Small Gods",
        year: 1992,
        genre: genreC,
        read: false,
      },
    ]);

    console.log(
      `Seeded users (${admin.email} is admin, ${alice.email}, ${bob.email}), 5 authors, 9 books.`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

seed().catch((err) => {
  console.error("Seeding failed:", err.message);
  process.exit(1);
});
