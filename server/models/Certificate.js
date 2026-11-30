import mongoose from "mongoose";

const certificateSchema = new mongoose.Schema(
  {
    certificateId: { type: String, required: true, unique: true },
    // Public six-digit number shown on the certificate. Older certificates
    // get one lazily the first time they are read.
    displayId: { type: String, unique: true, sparse: true },
    userId: { type: String, required: true },
    courseId: { type: String, required: true },
    learnerName: { type: String, required: true },
    courseTitle: { type: String, required: true },
    instructorName: { type: String, default: "" },
    quizScore: { type: Number, required: true },
    progressPercent: { type: Number, required: true },
    issuedAt: { type: Date, required: true, default: Date.now },
    completionDate: { type: Date, default: Date.now },
    valid: { type: Boolean, default: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const Certificate = mongoose.model("Certificate", certificateSchema);
export default Certificate;
