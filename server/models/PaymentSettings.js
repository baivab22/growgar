import mongoose from "mongoose";

// One document holds the platform-wide payment configuration. Using a fixed
// _id keeps the singleton safe even if two admins save settings concurrently.
const paymentSettingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: "global" },
    enabled: { type: Boolean, default: true },
    currency: { type: String, default: "NPR", trim: true, uppercase: true },
    upiId: { type: String, default: "", trim: true },
    accountName: { type: String, default: "Growgar", trim: true },
    bankName: { type: String, default: "", trim: true },
    instructions: {
      type: String,
      default:
        "Scan the QR code (or pay the UPI ID below). In your payment app's note/reference field, enter your order number shown at checkout. Upload the confirmation screenshot — an admin verifies it before your course is unlocked.",
      trim: true,
    },
    qrImageUrl: { type: String, default: "" },
    qrImagePublicId: { type: String, default: "" },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true, minimize: false }
);

const PaymentSettings = mongoose.model("PaymentSettings", paymentSettingsSchema);
export default PaymentSettings;
