import mongoose from "mongoose";

export const PAYMENT_STATUSES = [
  "pending",
  "submitted",
  "approved",
  "rejected",
  "cancelled",
  "refunded",
];

export const ACTIVE_PAYMENT_STATUSES = ["pending", "submitted"];

const statusEventSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      required: true,
    },
    at: { type: Date, default: Date.now, required: true },
    by: { type: String, default: "system" },
    note: { type: String, default: "" },
  },
  { _id: false }
);

const evidenceSchema = new mongoose.Schema(
  {
    // Stored as a data URI when Cloudinary is unavailable, or as a secure URL.
    url: { type: String, required: true },
    publicId: { type: String, default: "" },
    storage: {
      type: String,
      enum: ["cloudinary", "database"],
      default: "database",
    },
    mimeType: { type: String, default: "image/jpeg" },
    size: { type: Number, default: 0 },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true },
    userId: { type: String, ref: "User", required: true },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },

    // Price is snapshotted at checkout so later price edits cannot change an
    // order that a learner has already paid for.
    amount: { type: Number, required: true, min: 0 },
    originalAmount: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    currency: { type: String, default: "NPR", uppercase: true, trim: true },

    method: { type: String, default: "upi-qr", enum: ["upi-qr"] },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "pending",
      index: true,
    },

    upiId: { type: String, default: "" },
    transactionRef: { type: String, default: "", trim: true },
    payerNote: { type: String, default: "", trim: true },
    evidence: { type: evidenceSchema, default: null },

    submittedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: String, default: "" },
    reviewNote: { type: String, default: "" },
    enrollmentGrantedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },

    history: { type: [statusEventSchema], default: [] },
  },
  {
    timestamps: true,
    minimize: false,
    toJSON: { virtuals: true, versionKey: false },
  }
);

// A learner can only have one open order per course. Rejected, approved and
// expired orders intentionally do not block a fresh attempt.
paymentSchema.index(
  { userId: 1, courseId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ACTIVE_PAYMENT_STATUSES } },
    name: "one_active_payment_per_user_course",
  }
);
paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ userId: 1, createdAt: -1 });

paymentSchema.pre("save", function (next) {
  if (this.isNew && !this.history.length) {
    this.history.push({ status: this.status, at: new Date(), by: "system" });
  }
  next();
});

const Payment = mongoose.model("Payment", paymentSchema);
export default Payment;
