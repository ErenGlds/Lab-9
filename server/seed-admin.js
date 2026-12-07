import process from "node:process";
import { Buffer } from "node:buffer";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import User from "./models/User.js";

const uri = process.env.MONGODB_URI;
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;

if (!uri) {
  console.error("MONGODB_URI is not set. Set it in server/.env.");
  process.exit(1);
}
if (!email || !password) {
  console.error(
    "ADMIN_EMAIL and ADMIN_PASSWORD must be set in server/.env. No admin was created.",
  );
  process.exit(1);
}
if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
  console.error(
    "ADMIN_PASSWORD must be at least 8 characters and at most 72 bytes.",
  );
  process.exit(1);
}

async function seedAdmin() {
  await mongoose.connect(uri);

  try {
    await User.init();
    const passwordHash = await bcrypt.hash(password, 12);

    let user = await User.findOne({ email: email.trim().toLowerCase() });
    const created = !user;

    if (!user) {
      user = new User({ email });
    }
    user.passwordHash = passwordHash;
    user.role = "admin";
    await user.save();

    console.log(`${created ? "Created" : "Updated"} admin ${user.email}.`);
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin().catch((err) => {
  console.error("Creating the admin failed:", err.message);
  process.exit(1);
});
