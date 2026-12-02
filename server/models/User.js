import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    imageUrl: { type: String, required: true },
    // Short educator introduction shown on course pages and educator cards.
    bio: { type: String, default: "", trim: true, maxlength: 500 },
    // Photograph of the instructor's handwritten signature. Certificates for
    // the courses they teach print this image as the signatory block.
    signatureUrl: { type: String, default: "", trim: true },
    role: {
      type: String,
      enum: ["student", "educator", "admin"],
      default: "student",
    },
    authProvider: { type: String, enum: ["local", "google"], default: "local" },
    // Admins can temporarily deactivate an account without deleting its data.
    isActive: { type: Boolean, default: true },
    passwordHash: { type: String, select: false },
    salt: { type: String, select: false },
    googleId: { type: String, select: false },
    // Hashed reset token; the plain token is never stored.
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    enrolledCourses: [{ type: mongoose.Schema.Types.ObjectId, ref: "Course" }],
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
export default User;
