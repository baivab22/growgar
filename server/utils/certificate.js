import crypto from "node:crypto";
import Certificate from "../models/Certificate.js";
import Course from "../models/Course.js";
import CourseProgress from "../models/CourseProgress.js";
import User from "../models/User.js";
import { AUTH_SECRET } from "../configs/secrets.js";
import {
  completionReadiness,
  orderedLectures,
  syncLessonProgress,
} from "./courseFlow.js";
import { notifyUser } from "./notifications.js";

export const COMPLETION_THRESHOLD = 70;
export const QUIZ_PASS_THRESHOLD = 70;

// Certificate IDs are six digits, e.g. 042713. They are easy to read, say and
// type on the verification page, and the unique index keeps them one of a kind.
const NUMERIC_ID_PATTERN = /^\d{6}$/;
const PREVIOUS_SHORT_ID_PATTERN = /^MC-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/;

// Older certificates used a signed, base64-encoded payload. Keep the HMAC
// check around so those IDs remain verifiable after the format change.
const sign = (body) =>
  crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(body)
    .digest("base64url")
    .slice(0, 20);

// IDs are random numbers rather than embedded payloads: verification looks the
// certificate up in the database anyway. Collisions are retried at issue time.
export const createCertificateId = () =>
  String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");

export const normalizeCertificateId = (value) => {
  if (typeof value !== "string") return "";
  const id = value.trim();
  if (PREVIOUS_SHORT_ID_PATTERN.test(id.toUpperCase())) return id.toUpperCase();
  return id;
};

export const decodeCertificateId = (certificateId) => {
  if (typeof certificateId !== "string") return null;

  const id = certificateId.trim();
  if (NUMERIC_ID_PATTERN.test(id)) return { format: "numeric" };
  if (PREVIOUS_SHORT_ID_PATTERN.test(id)) return { format: "short" };
  if (!id.startsWith("MC-")) return null;

  const [body, signature] = id.slice(3).split(".");
  if (!body || !signature || sign(body) !== signature) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload.u || !payload.c || !payload.i) return null;
    return { ...payload, format: "legacy" };
  } catch {
    return null;
  }
};

export const calculateProgress = (course, lectureCompleted = []) => {
  const lectureIds = new Set(
    (course?.courseContent || []).flatMap((chapter) =>
      (chapter.chapterContent || []).map((lecture) => String(lecture.lectureId))
    )
  );
  const completedLectures = [
    ...new Set((lectureCompleted || []).map(String)),
  ].filter((id) => lectureIds.has(id)).length;
  const totalLectures = lectureIds.size;
  const progressPercent = totalLectures
    ? Math.min(100, Math.round((completedLectures * 100) / totalLectures))
    : 0;

  return { totalLectures, completedLectures, progressPercent };
};

// Give every certificate a six-digit public number, including records created
// before IDs were shortened. It must not clash with another display number or
// with a legacy certificate's stored ID, since both are accepted on lookup.
export const ensureDisplayId = async (certificate) => {
  if (certificate.displayId) return certificate;

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = createCertificateId();
    const taken = await Certificate.exists({
      _id: { $ne: certificate._id },
      $or: [{ certificateId: candidate }, { displayId: candidate }],
    });
    if (taken) continue;

    certificate.displayId = candidate;
    try {
      await certificate.save();
      return certificate;
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  throw new Error("Could not allocate a unique certificate number. Please try again.");
};

// With a six-digit space, two learners can occasionally draw the same number.
// Retry on a duplicate ID; if the duplicate came from another request issuing
// the same course certificate, reuse that record instead.
const createCertificateRecord = async (data, attempts = 10) => {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const certificateId = createCertificateId();
    const taken = await Certificate.findOne({ displayId: certificateId });
    if (taken) {
      // Another request may have issued this same course certificate.
      if (taken.userId === data.userId && taken.courseId === data.courseId) {
        return taken;
      }
      continue;
    }

    try {
      return await Certificate.create({
        ...data,
        certificateId,
        displayId: certificateId,
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const existing = await Certificate.findOne({
        userId: data.userId,
        courseId: data.courseId,
      });
      if (existing) return ensureDisplayId(existing);
    }
  }
  throw new Error("Could not allocate a unique certificate ID. Please try again.");
};

// The instructor's signature photograph is read live from their profile so a
// newly uploaded image also shows up on certificates issued earlier. An
// instructor without a signature simply yields an empty string.
export const instructorSignatureFor = async (certificate) => {
  try {
    const course = await Course.findById(certificate?.courseId).select(
      "educator"
    );
    if (!course?.educator) return "";
    const instructor = await User.findById(course.educator).select(
      "signatureUrl"
    );
    return instructor?.signatureUrl || "";
  } catch {
    return "";
  }
};

// A certificate is earned only after the learner explicitly completes the
// course and every lesson has been watched and its quiz passed. The per-lesson
// records are the source of truth; legacy fields stay in sync for reports and
// older screens. Safe to call after every progress/quiz/completion update.
export const maybeIssueCertificate = async (userId, courseId) => {
  const progress = await CourseProgress.findOne({ userId, courseId });
  if (!progress) return null;

  const course = await Course.findById(courseId).select(
    "courseTitle courseContent educator"
  );
  if (!course) return progress;

  const lectures = orderedLectures(course);
  syncLessonProgress(progress, lectures);

  const { progressPercent } = calculateProgress(
    course,
    progress.lectureCompleted
  );
  const readiness = completionReadiness(progress, course);
  progress.progressPercent = progressPercent;
  progress.eligibleForCompletion = readiness.eligible;

  if (!progress.certificateId && progress.completed && readiness.eligible) {
    const user = await User.findById(userId).select("name");
    if (user) {
      const instructor = await User.findById(course.educator).select("name");
      const certificate = await createCertificateRecord({
        userId,
        courseId,
        learnerName: user.name,
        courseTitle: course.courseTitle,
        instructorName: instructor?.name || "Growgar Instructor",
        quizScore: progress.quizScore || 0,
        progressPercent,
        issuedAt: new Date(),
        completionDate: progress.completedAt || new Date(),
      });
      progress.certificateId = certificate.certificateId;
      progress.certificateIssuedAt = certificate.issuedAt;
      await notifyUser(userId, {
        type: "course-completion",
        title: "Course completed",
        message: `Congratulations! You completed ${course.courseTitle}.`,
        data: { courseId: String(courseId), certificateId: certificate.certificateId },
      });
    }
  }

  await progress.save();
  return progress;
};
