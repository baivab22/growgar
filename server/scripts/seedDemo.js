import "dotenv/config";
import crypto from "node:crypto";
import mongoose from "mongoose";
import User from "../models/User.js";
import Course from "../models/Course.js";
import PaymentSettings from "../models/PaymentSettings.js";
import { hashPassword } from "../controllers/authController.js";

if (!process.env.MONGODB_URI) {
  console.error("Set MONGODB_URI in server/.env first.");
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, {
  dbName: "lms",
  serverSelectionTimeoutMS: 15000,
});

const idFor = (email) =>
  `user_${crypto.createHash("sha256").update(email).digest("hex").slice(0, 24)}`;

const accounts = [
  { email: "admin@growgar.test", name: "Demo Admin", role: "admin" },
  { email: " educator@growgar.test ", name: "Demo Educator", role: "educator" },
  { email: "student@growgar.test", name: "Demo Student", role: "student" },
];

const userIds = {};
for (const account of accounts) {
  const email = account.email.trim().toLowerCase();
  const { salt, passwordHash } = hashPassword("Demo@123");
  const user = await User.findByIdAndUpdate(
    idFor(email),
    {
      $set: {
        name: account.name,
        email,
        role: account.role,
        authProvider: "local",
        imageUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(
          account.name
        )}&background=0C1A17&color=C8EC85`,
      },
      $setOnInsert: { salt, passwordHash },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  userIds[account.role] = user._id;
  console.log(`${account.role}: ${email} / Demo@123`);
}

const lesson = {
  lectureId: "demo-lesson-1",
  lectureTitle: "Welcome to the course",
  lectureDuration: 12,
  lectureUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  videoSource: "youtube",
  isPreviewFree: true,
  lectureOrder: 1,
  quiz: [
    {
      question: "Does this platform support a quiz for every lesson?",
      options: ["Yes", "No"],
      correctIndex: 0,
    },
  ],
};

const courses = [
  {
    title: "Learn the Basics of Design",
    subtitle: "Build a strong foundation in visual design.",
    category: "Design",
    level: "beginner",
    price: 0,
    discount: 0,
  },
  {
    title: "Full-Stack Web Development",
    subtitle: "Ship complete web applications from front to back.",
    category: "Development",
    level: "intermediate",
    price: 499,
    discount: 10,
  },
];

for (const [index, item] of courses.entries()) {
  const filter = { educator: userIds.educator, courseTitle: item.title };
  await Course.findOneAndUpdate(
    filter,
    {
      $setOnInsert: {
        ...filter,
        courseDescription: "<p>A hands-on course with lessons, a quiz and a certificate.</p>",
        courseSubtitle: item.subtitle,
        category: item.category,
        level: item.level,
        language: "English",
        objectives: ["Apply what you learn in a small project"],
        requirements: ["A computer and an internet connection"],
        tags: [item.category.toLowerCase(), "beginner-friendly"],
        previewVideoUrl: "",
        status: "published",
        visibility: "public",
        isFree: item.price === 0,
        coursePrice: item.price,
        discount: item.discount,
        courseThumbnail:
          "https://ui-avatars.com/api/?name=Growgar&background=E85D3A&color=0C1A17&size=640",
        isPublished: true,
        classMode: "recorded",
        courseMode: "online",
        venue: "",
        courseContent: [
          {
            chapterId: `demo-chapter-${index + 1}`,
            chapterOrder: 1,
            chapterTitle: "Getting started",
            chapterContent: [lesson],
          },
        ],
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  console.log(`Course ready: ${item.title}`);
}

await PaymentSettings.findByIdAndUpdate(
  "global",
  {
    $set: {
      enabled: true,
      upiId: process.env.PAYMENT_UPI_ID || "growgar@demo",
      accountName: process.env.PAYMENT_ACCOUNT_NAME || "Growgar Demo",
      bankName: "Demo Bank",
      currency: process.env.PAYMENT_CURRENCY || "NPR",
      instructions:
        "Scan the QR code or pay the displayed UPI ID. Add your order number in the payment note/reference field, then upload the confirmation screenshot. An admin verifies it before your course is unlocked.",
    },
  },
  { upsert: true, new: true, setDefaultsOnInsert: true }
);

console.log("Demo data is ready. Never run this against a production database.");
await mongoose.disconnect();
