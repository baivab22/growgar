import mongoose from "mongoose";
import Payment from "../models/Payment.js";
import PaymentSettings from "../models/PaymentSettings.js";
import { ensureDb } from "../configs/mongodb.js";
import { notifyUser } from "../utils/notifications.js";
import {
  findPayment,
  getPaymentSettings,
  grantEnrollment,
  normalizePaymentSettings,
  pushHistory,
  removePaymentImage,
  storePaymentImage,
} from "../utils/payment.js";

const STATUSES = [
  "pending",
  "submitted",
  "approved",
  "rejected",
  "cancelled",
  "refunded",
];

const cleanText = (value, max = 500) => String(value ?? "").trim().slice(0, max);
const escapeRegex = (value) => cleanText(value, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const listPayments = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { status, search, page = "1", limit = "20" } = req.query || {};
    const match = {};
    if (STATUSES.includes(status)) match.status = status;

    const pageNumber = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 20));

    const [result] = await Payment.aggregate([
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          as: "learner",
        },
      },
      {
        $lookup: {
          from: "courses",
          localField: "courseId",
          foreignField: "_id",
          as: "course",
        },
      },
      { $set: { learner: { $first: "$learner" }, course: { $first: "$course" } } },
      {
        $set: {
          learnerName: "$learner.name",
          learnerEmail: "$learner.email",
          courseTitle: "$course.courseTitle",
        },
      },
      ...(search
        ? [
            {
              $match: {
                $or: [
                  { orderId: { $regex: escapeRegex(search), $options: "i" } },
                  { transactionRef: { $regex: escapeRegex(search), $options: "i" } },
                  { learnerName: { $regex: escapeRegex(search), $options: "i" } },
                  { learnerEmail: { $regex: escapeRegex(search), $options: "i" } },
                  { courseTitle: { $regex: escapeRegex(search), $options: "i" } },
                ],
              },
            },
          ]
        : []),
      match.status
        ? { $match: { status: match.status } }
        : { $match: {} },
      {
        $facet: {
          items: [
            { $sort: { createdAt: -1 } },
            { $skip: (pageNumber - 1) * pageSize },
            { $limit: pageSize },
          ],
          total: [{ $count: "count" }],
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      data: {
        payments: result?.items || [],
        total: result?.total?.[0]?.count || 0,
        page: pageNumber,
        pages: Math.ceil((result?.total?.[0]?.count || 0) / pageSize),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const reviewPayment = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { decision, note } = req.body || {};
    const admin = await req.auth();
    if (!["approve", "reject"].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: "Decision must be approve or reject.",
      });
    }
    const identifier = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(identifier) && !identifier.startsWith("GG-")) {
      return res.status(400).json({ success: false, message: "Invalid payment." });
    }

    const payment = await findPayment(identifier);
    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found." });
    }

    // Re-approving is harmless and makes admin retries safe.
    if (payment.status === "approved" && decision === "approve") {
      return res.status(200).json({
        success: true,
        message: "Payment was already approved.",
        data: { payment, alreadyReviewed: true },
      });
    }
    if (payment.status !== "submitted") {
      return res.status(409).json({
        success: false,
        message:
          payment.status === "pending"
            ? "The learner has not uploaded payment proof yet."
            : "This order has already been reviewed.",
      });
    }
    if (!payment.evidence?.url) {
      return res.status(409).json({
        success: false,
        message: "This order has no payment screenshot to review.",
      });
    }

    const reviewNote = cleanText(note, 500);
    if (decision === "approve") {
      await grantEnrollment(payment.userId, payment.courseId);
      payment.status = "approved";
      payment.enrollmentGrantedAt = new Date();
    } else {
      payment.status = "rejected";
    }

    payment.reviewNote =
      reviewNote ||
      (decision === "approve"
        ? "Payment verified. Enrollment activated."
        : "Proof could not be verified. Please upload a clearer screenshot.");
    payment.reviewedAt = new Date();
    payment.reviewedBy = String(admin?._id || admin?.userId || "admin");
    pushHistory(payment, payment.status, {
      by: payment.reviewedBy,
      note: payment.reviewNote,
    });
    await payment.save();

    await notifyUser(payment.userId, {
      type: "system",
      title:
        decision === "approve"
          ? "Payment approved — course unlocked"
          : "Payment proof needs attention",
      message:
        decision === "approve"
          ? `Order ${payment.orderId} was verified. You can start learning now.`
          : `Order ${payment.orderId} was not approved: ${payment.reviewNote}`,
      data: { orderId: payment.orderId, courseId: String(payment.courseId) },
    });

    return res.status(200).json({
      success: true,
      message:
        decision === "approve"
          ? "Payment approved and learner enrolled."
          : "Payment rejected. The learner can submit new proof.",
      data: { payment, alreadyReviewed: false },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getPaymentSettingsForAdmin = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    return res.status(200).json({
      success: true,
      data: { settings: await getPaymentSettings() },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updatePaymentSettingsForAdmin = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const admin = await req.auth();
    const changes = normalizePaymentSettings(req.body || {});
    if (!Object.keys(changes).length) {
      return res.status(400).json({ success: false, message: "No settings supplied." });
    }
    changes.updatedBy = String(admin?._id || admin?.userId || "admin");

    const settings = await PaymentSettings.findByIdAndUpdate(
      "global",
      { $set: changes },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    return res.status(200).json({
      success: true,
      message: "Payment settings saved.",
      data: { settings },
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const uploadPaymentQr = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Choose a QR image." });
    }

    const admin = await req.auth();
    const image = await storePaymentImage(req.file, "growgar/payment-qr");
    const current = await PaymentSettings.findById("global").lean();
    await removePaymentImage({
      publicId: current?.qrImagePublicId,
      storage: current?.qrImageUrl?.startsWith("https://res.cloudinary.com")
        ? "cloudinary"
        : "database",
    });

    const settings = await PaymentSettings.findByIdAndUpdate(
      "global",
      {
        $set: {
          qrImageUrl: image.url,
          qrImagePublicId: image.publicId,
          updatedBy: String(admin?._id || admin?.userId || "admin"),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    return res.status(200).json({
      success: true,
      message: "Custom QR code uploaded.",
      data: { settings },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const removePaymentQr = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const current = await PaymentSettings.findById("global").lean();
    if (current?.qrImagePublicId) {
      await removePaymentImage({
        publicId: current.qrImagePublicId,
        storage: "cloudinary",
      });
    }
    const settings = await PaymentSettings.findByIdAndUpdate(
      "global",
      { $set: { qrImageUrl: "", qrImagePublicId: "" } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    return res.status(200).json({
      success: true,
      message: "Custom QR code removed.",
      data: { settings },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
