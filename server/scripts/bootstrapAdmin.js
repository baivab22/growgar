import "dotenv/config";
import crypto from "node:crypto";
import mongoose from "mongoose";
import User from "../models/User.js";
import { hashPassword } from "../controllers/authController.js";
import { isValidUpiId } from "../utils/payment.js";

const arg = (name) => {
  const index = process.argv.indexOf(name);
  return index > -1 ? process.argv[index + 1] : null;
};

const email = String(arg("--email") || process.env.ADMIN_EMAIL || "")
  .trim()
  .toLowerCase();
const password = arg("--password") || process.env.ADMIN_PASSWORD || "";

if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
  console.error("Usage: node scripts/bootstrapAdmin.js --email admin@example.com [--password ...]");
  process.exit(1);
}
if (!process.env.MONGODB_URI) {
  console.error("Set MONGODB_URI in server/.env first.");
  process.exit(1);
}

// Optional QR configuration can be bootstrapped from the environment too.
if (process.env.PAYMENT_UPI_ID && !isValidUpiId(process.env.PAYMENT_UPI_ID)) {
  console.error("PAYMENT_UPI_ID is not a valid UPI ID.");
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, {
  dbName: "lms",
  serverSelectionTimeoutMS: 15000,
});

let user = await User.findOne({ email });
if (!user) {
  if (!password || password.length < 6) {
    console.error("That account does not exist. Sign up first, or pass --password (6+ chars).");
    await mongoose.disconnect();
    process.exit(1);
  }
  const id = `user_${crypto
    .createHash("sha256")
    .update(email)
    .digest("hex")
    .slice(0, 24)}`;
  const { salt, passwordHash } = hashPassword(password);
  user = new User({
    _id: id,
    name: "Growgar Admin",
    email,
    role: "admin",
    authProvider: "local",
    passwordHash,
    salt,
    imageUrl: `https://ui-avatars.com/api/?name=Admin&background=0C1A17&color=C8EC85`,
  });
  console.log("Created the admin account.");
} else {
  console.log("Promoted the existing account to admin.");
}

user.role = "admin";
await user.save();

if (process.env.PAYMENT_UPI_ID) {
  const { default: PaymentSettings } = await import("../models/PaymentSettings.js");
  await PaymentSettings.findByIdAndUpdate(
    "global",
    {
      $set: {
        enabled: true,
        upiId: process.env.PAYMENT_UPI_ID.trim().toLowerCase(),
        accountName: process.env.PAYMENT_ACCOUNT_NAME || "Growgar",
        bankName: process.env.PAYMENT_BANK_NAME || "",
        currency: process.env.PAYMENT_CURRENCY || "NPR",
        instructions: process.env.PAYMENT_INSTRUCTIONS || undefined,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  console.log("Payment QR settings updated from the environment.");
}

console.log(`Admin ready: ${email}`);
await mongoose.disconnect();
