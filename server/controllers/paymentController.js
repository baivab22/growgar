import mongoose from "mongoose";
import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import Payment from "../models/Payment.js";
import User from "../models/User.js";
import { ensureDb } from "../configs/mongodb.js";
import {
  expireStaleOrders,
  findPayment,
  getPaymentSettings,
  newOrderId,
  orderExpiresAt,
  publicPaymentConfig,
  pushHistory,
  removePaymentImage,
  storePaymentImage,
} from "../utils/payment.js";
import { notifyMany, notifyUser } from "../utils/notifications.js";
import { finalPrice } from "../utils/pricing.js";
import { isPublicCourse } from "../utils/courseMetadata.js";

const cleanText = (value, max = 500) => String(value ?? "").trim().slice(0, max);

// Educators never use learner payment orders. Keep the API closed to them even
// if someone navigates directly to a checkout or payment URL.
const blocksEducator = (res, role) => {
  if (role !== "educator") return false;
  res.status(403).json({
    success: false,
    message: "This account does not use payment orders.",
  });
  return true;
};

const serializeOrder = (payment) => {
  const object =
    typeof payment?.toObject === "function" ? payment.toObject() : payment;
  if (!object) return null;
  const populatedCourse =
    object.courseId && typeof object.courseId === "object" && object.courseId._id
      ? { ...object.courseId, _id: String(object.courseId._id) }
      : String(object.courseId);

  return {
    ...object,
    id: String(object._id),
    _id: String(object._id),
    courseId: populatedCourse,
  };
};

// Public configuration. Supplying a courseId adds an amount-specific QR code;
// supplying an orderId adds that order's reference to the UPI note.
export const getPaymentConfig = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { courseId, orderId } = req.query || {};
    let course = null;
    let order = null;

    if (orderId) {
      const orderQuery = findPayment(orderId);
      if (orderQuery) {
        order = await orderQuery.select(
          "courseId orderId amount originalAmount discountPercent currency"
        );
        if (order) course = await Course.findById(order.courseId);
      }
    }
    if (!order && courseId && mongoose.isValidObjectId(String(courseId))) {
      course = await Course.findById(courseId);
    }

    // Use the order's price snapshot, never the course's current price, so the
    // QR amount always matches what the learner is expected to pay.
    const config = await publicPaymentConfig({
      course,
      orderId: order?.orderId || cleanText(orderId, 40),
      amount: order?.amount,
      originalAmount: order?.originalAmount,
      discountPercent: order?.discountPercent,
      currency: order?.currency,
    });

    return res.status(200).json({ success: true, data: config });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Create (or reuse) a pending order for a paid course.
export const createCheckout = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId } = await req.auth();
    const courseId = cleanText(req.body?.courseId, 100);
    if (!mongoose.isValidObjectId(courseId)) {
      return res.status(400).json({ success: false, message: "Invalid course." });
    }

    const course = await Course.findById(courseId);
    if (!course || !isPublicCourse(course)) {
      return res.status(404).json({ success: false, message: "Course not found." });
    }

    const alreadyEnrolled =
      (await Enrollment.exists({ userId, courseId })) ||
      (await User.exists({ _id: userId, enrolledCourses: courseId }));
    if (alreadyEnrolled) {
      return res.status(200).json({
        success: true,
        data: { alreadyEnrolled: true, requiresPayment: false, courseId },
      });
    }

    const amount = finalPrice(course);
    if (amount <= 0) {
      return res.status(200).json({
        success: true,
        data: { alreadyEnrolled: false, requiresPayment: false, courseId },
      });
    }

    const settings = await getPaymentSettings();
    if (!settings.enabled) {
      return res.status(503).json({
        success: false,
        message: "Payments are temporarily unavailable. Please try again later.",
      });
    }
    if (!settings.upiId && !settings.qrImageUrl) {
      return res.status(503).json({
        success: false,
        message: "The payment QR code has not been configured by the admin yet.",
      });
    }

    // Expire abandoned orders before checking for an existing open one, so the
    // unique partial index never blocks a legitimate retry.
    await expireStaleOrders();
    const existing = await Payment.findOne({
      userId,
      courseId,
      status: { $in: ["pending", "submitted"] },
    }).sort({ createdAt: -1 });

    let payment = existing;
    if (!payment) {
      payment = await Payment.create({
        orderId: newOrderId(),
        userId,
        courseId: course._id,
        amount,
        originalAmount: course.coursePrice || 0,
        discountPercent: course.discount || 0,
        currency: settings.currency || "NPR",
        upiId: settings.upiId || "",
        expiresAt: orderExpiresAt(),
        history: [{ status: "pending", at: new Date(), by: "system" }],
      });
    }

    const config = await publicPaymentConfig({
      course,
      orderId: payment.orderId,
      settings,
    });

    return res.status(200).json({
      success: true,
      data: {
        order: serializeOrder(payment),
        config,
        requiresPayment: true,
        alreadyEnrolled: false,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An open payment already exists for this course.",
      });
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getMyPayments = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId, role } = await req.auth();
    if (blocksEducator(res, role)) return;

    const { courseId, status, limit } = req.query || {};
    const filter = role === "admin" ? {} : { userId };
    if (courseId && mongoose.isValidObjectId(String(courseId))) {
      filter.courseId = String(courseId);
    }
    if (["pending", "submitted", "approved", "rejected", "cancelled", "refunded"].includes(status)) {
      filter.status = status;
    }

    const payments = await Payment.find(filter)
      .populate("courseId", "courseTitle courseThumbnail coursePrice discount")
      .sort({ createdAt: -1 })
      .limit(Math.min(100, Math.max(1, Number(limit) || 50)))
      .lean();

    return res.status(200).json({
      success: true,
      data: { payments: payments.map(serializeOrder) },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getPaymentById = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId, role } = await req.auth();
    if (blocksEducator(res, role)) return;

    const payment = await findPayment(
      req.params.id,
      "courseTitle courseThumbnail coursePrice discount"
    );
    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found." });
    }
    if (role !== "admin" && String(payment.userId) !== String(userId)) {
      return res.status(403).json({ success: false, message: "Not your payment." });
    }

    return res.status(200).json({
      success: true,
      data: { payment: serializeOrder(payment) },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const submitPaymentEvidence = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId, role } = await req.auth();
    if (blocksEducator(res, role)) return;

    const payment = await findPayment(req.params.id);
    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found." });
    }
    if (String(payment.userId) !== String(userId)) {
      return res.status(403).json({ success: false, message: "Not your payment." });
    }
    if (["approved", "cancelled", "refunded"].includes(payment.status)) {
      return res.status(409).json({
        success: false,
        message: "This order can no longer accept payment proof.",
      });
    }
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Upload a screenshot of the payment confirmation.",
      });
    }

    // The order number is the canonical reference. Requiring it here means an
    // admin can always match a screenshot to the correct enrollment order.
    const reference = cleanText(req.body?.transactionRef, 100);
    if (!reference) {
      return res.status(400).json({
        success: false,
        message: "Add your order number as the payment reference.",
      });
    }
    if (reference.toUpperCase() !== String(payment.orderId).toUpperCase()) {
      return res.status(400).json({
        success: false,
        message: `The payment reference must be your order number (${payment.orderId}).`,
      });
    }

    const image = await storePaymentImage(req.file, "growgar/payment-proofs");
    if (payment.evidence) await removePaymentImage(payment.evidence);

    payment.evidence = image;
    payment.transactionRef = reference;
    payment.payerNote = cleanText(req.body?.note, 500);
    payment.status = "submitted";
    payment.submittedAt = new Date();
    payment.reviewNote = "";
    pushHistory(payment, "submitted", {
      by: String(userId),
      note: `Ref ${reference}`,
    });
    await payment.save();

    await notifyUser(userId, {
      type: "system",
      title: "Payment proof submitted",
      message: `Order ${payment.orderId} is waiting for admin verification.`,
      data: { orderId: payment.orderId, courseId: String(payment.courseId) },
    });
    try {
      const admins = await User.find({ role: "admin" }).select("_id").lean();
      await notifyMany(
        admins.map((admin) => admin._id),
        {
          type: "system",
          title: "Payment proof ready for review",
          message: `Order ${payment.orderId} was submitted and needs verification.`,
          data: { orderId: payment.orderId, courseId: String(payment.courseId) },
        }
      );
    } catch (error) {
      console.warn("Payment review notification failed:", error.message);
    }

    return res.status(200).json({
      success: true,
      message: "Payment proof submitted. An admin will review it shortly.",
      data: { payment: serializeOrder(payment) },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const cancelPayment = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId, role } = await req.auth();
    if (blocksEducator(res, role)) return;

    const payment = await findPayment(req.params.id);
    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found." });
    }
    if (String(payment.userId) !== String(userId)) {
      return res.status(403).json({ success: false, message: "Not your payment." });
    }
    if (!["pending", "submitted", "rejected"].includes(payment.status)) {
      return res.status(409).json({
        success: false,
        message: "This order cannot be cancelled.",
      });
    }

    payment.status = "cancelled";
    pushHistory(payment, "cancelled", { by: String(userId), note: "Cancelled by learner." });
    await payment.save();

    return res.status(200).json({
      success: true,
      message: "Payment order cancelled.",
      data: { payment: serializeOrder(payment) },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Refresh the QR/status for an existing order. It is public because the QR
// itself contains no sensitive data.
export const getQrForOrder = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const payment = await findPayment(req.params.id);
    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found." });
    }
    const course = await Course.findById(payment.courseId);
    const config = await publicPaymentConfig({
      course,
      orderId: payment.orderId,
      amount: payment.amount,
      originalAmount: payment.originalAmount,
      discountPercent: payment.discountPercent,
      currency: payment.currency,
    });

    return res.status(200).json({
      success: true,
      data: {
        ...config,
        amount: payment.amount,
        originalAmount: payment.originalAmount,
        discountPercent: payment.discountPercent,
        status: payment.status,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
