import crypto from "node:crypto";
import mongoose from "mongoose";
import QRCode from "qrcode";
import { v2 as cloudinary } from "cloudinary";
import { isCloudinaryConfigured } from "../configs/cloudinary.js";
import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import Payment from "../models/Payment.js";
import PaymentSettings from "../models/PaymentSettings.js";
import User from "../models/User.js";
import { finalPrice, sanitizeDiscount, sanitizePrice } from "./pricing.js";

export const ORDER_EXPIRY_DAYS = 7;
const UPI_RE = /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/;

export const isValidUpiId = (value) => UPI_RE.test(String(value || "").trim());

export const getPaymentSettings = async () => {
  const existing = await PaymentSettings.findById("global").lean();
  if (existing) return existing;

  return PaymentSettings.findByIdAndUpdate(
    "global",
    { $setOnInsert: {} },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();
};

export const normalizePaymentSettings = (input = {}) => {
  const output = {};
  if (input.enabled !== undefined) output.enabled = Boolean(input.enabled);

  if (input.currency !== undefined) {
    const currency = String(input.currency).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new Error("Currency must be a 3-letter ISO code, e.g. NPR.");
    }
    output.currency = currency;
  }

  if (input.upiId !== undefined) {
    const upiId = String(input.upiId).trim().toLowerCase();
    if (!isValidUpiId(upiId)) {
      throw new Error("Enter a valid UPI ID, e.g. growgar@okhdfcbank.");
    }
    output.upiId = upiId;
  }

  for (const field of ["accountName", "bankName", "instructions"]) {
    if (input[field] !== undefined) {
      output[field] = String(input[field]).trim().slice(0, 1200);
    }
  }
  if (input.accountName !== undefined && !output.accountName) {
    throw new Error("Account name is required.");
  }

  return output;
};

export const buildUpiUri = ({
  upiId,
  accountName,
  amount,
  currency = "NPR",
  orderId,
  courseTitle,
}) => {
  const params = new URLSearchParams();
  params.set("pa", String(upiId || "").trim());
  if (accountName) params.set("pn", String(accountName).trim());
  if (Number(amount) > 0) params.set("am", String(amount));
  params.set("cu", String(currency || "NPR").toUpperCase().slice(0, 3));
  // The order number is the reference learners must enter in their UPI app.
  if (orderId) params.set("tn", String(orderId).slice(0, 50));
  else if (courseTitle) params.set("tn", `Growgar ${courseTitle}`.slice(0, 50));
  return `upi://pay?${params.toString()}`;
};

export const generateQrDataUrl = async (value) => {
  if (!value) return "";
  return QRCode.toDataURL(value, {
    type: "image/png",
    margin: 1,
    width: 320,
    errorCorrectionLevel: "M",
    color: { dark: "#0c1a17ff", light: "#ffffffff" },
  });
};

export const publicPaymentConfig = async ({
  course = null,
  orderId = "",
  settings = null,
  amount: amountOverride,
  originalAmount: originalAmountOverride,
  discountPercent: discountOverride,
  currency: currencyOverride,
} = {}) => {
  const config = settings || (await getPaymentSettings());
  const numberOr = (value, fallback) => {
    if (value === undefined || value === null || value === "") return fallback;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const amount = numberOr(amountOverride, course ? finalPrice(course) : 0);
  const currency = String(currencyOverride || config.currency || "NPR").toUpperCase();
  const canGenerateQr = Boolean(config.upiId) && amount > 0;
  const qrValue = canGenerateQr
    ? buildUpiUri({
        upiId: config.upiId,
        accountName: config.accountName,
        amount,
        currency,
        orderId,
        courseTitle: course?.courseTitle,
      })
    : "";

  return {
    enabled: Boolean(config.enabled),
    currency,
    upiId: config.upiId || "",
    accountName: config.accountName || "Growgar",
    bankName: config.bankName || "",
    instructions: config.instructions || "",
    qrImageUrl: config.qrImageUrl || "",
    amount,
    originalAmount: numberOr(
      originalAmountOverride,
      sanitizePrice(course?.coursePrice)
    ),
    discountPercent: numberOr(
      discountOverride,
      sanitizeDiscount(course?.discount)
    ),
    qrValue,
    qrDataUrl: canGenerateQr ? await generateQrDataUrl(qrValue) : "",
    orderId,
  };
};

// Endpoints accept either the internal Mongo id or the human-readable order
// number shown on the checkout screen.
export const findPayment = (identifier, populateFields = "") => {
  const value = String(identifier || "").trim();
  let query = null;
  if (mongoose.isValidObjectId(value)) {
    query = Payment.findById(value);
  } else if (value.startsWith("GG-")) {
    query = Payment.findOne({ orderId: value });
  }
  if (query && populateFields) {
    query.populate("courseId", populateFields);
  }
  return query;
};

export const newOrderId = () => {
  const date = new Date();
  const stamp = [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("");
  return `GG-${stamp}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
};

export const orderExpiresAt = () =>
  new Date(Date.now() + ORDER_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

export const pushHistory = (payment, status, { by = "system", note = "" } = {}) => {
  payment.history.push({ status, at: new Date(), by, note });
};

// Every step is idempotent, so a retry after an interrupted review cannot
// create duplicate enrollments.
export const grantEnrollment = async (userId, courseId) => {
  const [user, course] = await Promise.all([
    User.findById(userId).select("_id").lean(),
    Course.findById(courseId).select("_id").lean(),
  ]);
  if (!user || !course) {
    throw new Error("The learner or course for this order no longer exists.");
  }

  await Promise.all([
    Enrollment.updateOne(
      { userId, courseId },
      { $setOnInsert: { userId, courseId } },
      { upsert: true }
    ),
    User.updateOne({ _id: userId }, { $addToSet: { enrolledCourses: courseId } }),
    Course.updateOne({ _id: courseId }, { $addToSet: { enrolledStudents: userId } }),
  ]);
};

export const storePaymentImage = async (file, folder) => {
  if (!file?.buffer) return null;
  const dataUri = `data:${file.mimetype};base64,${file.buffer.toString("base64")}`;

  if (isCloudinaryConfigured()) {
    const result = await cloudinary.uploader.upload(dataUri, {
      folder,
      resource_type: "image",
      overwrite: true,
    });
    return {
      url: result.secure_url,
      publicId: result.public_id,
      storage: "cloudinary",
      mimeType: file.mimetype,
      size: file.size,
      uploadedAt: new Date(),
    };
  }

  return {
    url: dataUri,
    publicId: "",
    storage: "database",
    mimeType: file.mimetype,
    size: file.size,
    uploadedAt: new Date(),
  };
};

export const removePaymentImage = async (image) => {
  if (image?.storage === "cloudinary" && image.publicId) {
    await cloudinary.uploader.destroy(image.publicId).catch(() => null);
  }
};

export const isActiveOrder = (payment, now = Date.now()) =>
  Boolean(payment) &&
  ["pending", "submitted"].includes(payment.status) &&
  (!payment.expiresAt || new Date(payment.expiresAt).getTime() > now);

export const expireStaleOrders = async () => {
  await Payment.updateMany(
    { status: "pending", expiresAt: { $lte: new Date() } },
    {
      $set: {
        status: "cancelled",
        reviewedAt: new Date(),
        reviewNote: "Order expired before payment proof was submitted.",
      },
      $push: {
        history: {
          status: "cancelled",
          at: new Date(),
          by: "system",
          note: "Expired automatically.",
        },
      },
    }
  );
};
