import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    notificationId: { type: String, required: true, unique: true },
    userId: { type: String, required: true, ref: "User" },
    type: {
      type: String,
      enum: [
        "enrollment",
        "announcement",
        "instructor-reply",
        "quiz-result",
        "course-completion",
        "course-update",
        "live-session",
        "system",
      ],
      default: "system",
    },
    title: { type: String, required: true },
    message: { type: String, default: "" },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    read: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, createdAt: -1 });

const Notification = mongoose.model("Notification", notificationSchema);
export default Notification;
