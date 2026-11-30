import crypto from "node:crypto";
import fs from "fs";
import path from "path";
import Course from "../models/Course.js";
import CourseProgress from "../models/CourseProgress.js";
import Enrollment from "../models/Enrollment.js";
import User from "../models/User.js";
import { ensureDb } from "../configs/mongodb.js";
import { canManageCourse } from "../utils/access.js";
import { isLessonUnlocked, orderedLectures } from "../utils/courseFlow.js";
import { normalizeResources, publicResources, safeResourcePath } from "../utils/resources.js";

const findLecture = (course, lectureId) => {
  for (const chapter of course?.courseContent || []) {
    const lecture = (chapter.chapterContent || []).find(
      (entry) => String(entry.lectureId) === String(lectureId)
    );
    if (lecture) return lecture;
  }
  return null;
};

// The Enrollment collection is authoritative; embedded arrays may be stale.
const isEnrolled = async (userId, courseId, user, course) =>
  Boolean(
    (await Enrollment.exists({ userId, courseId })) ||
      user?.enrolledCourses?.some((id) => String(id) === String(courseId)) ||
      course?.enrolledStudents?.some((id) => String(id) === String(userId))
  );

// The only route learners use for downloads. It verifies enrollment (or a free
// preview lesson) before streaming the file; static URLs are never exposed.
export const getLessonResource = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const { courseId, lectureId, resourceId } = req.params;
    const course = await Course.findById(courseId).select(
      "courseContent quiz enrolledStudents educator"
    );
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    const lecture = findLecture(course, lectureId);
    if (!lecture) return res.status(404).json({ success: false, message: "Lesson not found" });
    const resource = normalizeResources(lecture.resources).find(
      (entry) => entry.resourceId === resourceId
    );
    if (!resource) return res.status(404).json({ success: false, message: "Resource not found" });

    const user = await User.findById(userId).select("enrolledCourses role");
    const ownerOrAdmin = canManageCourse(
      { userId, role: user?.role },
      course
    );
    const enrolled = await isEnrolled(userId, course._id, user, course);

    // Free previews and course owners/admins bypass the sequential quiz gate.
    // Enrolled learners only reach resources for lessons they have unlocked.
    let unlocked = Boolean(lecture.isPreviewFree || ownerOrAdmin);
    if (!unlocked && enrolled) {
      const lessons = orderedLectures(course);
      const index = lessons.findIndex(
        (item) => item.lectureId === String(lectureId)
      );
      const progress = await CourseProgress.findOne({ userId, courseId }).lean();
      unlocked = index >= 0 && isLessonUnlocked(progress, lessons, index);
    }

    if (!unlocked) {
      return res.status(403).json({
        success: false,
        message: "Complete the previous lesson's quiz to unlock this resource.",
      });
    }

    if (resource.storagePath) {
      const filePath = safeResourcePath(resource.storagePath);
      if (!filePath || !fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, message: "Resource file is unavailable" });
      }
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${path.basename(resource.title).replace(/"/g, "")}"`
      );
      if (resource.mimeType) res.setHeader("Content-Type", resource.mimeType);
      return res.sendFile(filePath);
    }

    // External storage (Cloudinary/S3) is redirected only after the same
    // authorisation check, so the private URL is not present in course JSON.
    return res.redirect(resource.url);
  } catch (error) {
    console.error("Get lesson resource error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const uploadLessonResource = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId, role } = await req.auth();
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Select a resource file to upload." });
    }
    const course = await Course.findById(req.params.id).select("courseContent educator");
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    if (role !== "admin" && String(course.educator) !== String(userId)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to add resources to this course.",
      });
    }
    const lecture = findLecture(course, req.params.lectureId);
    if (!lecture) return res.status(404).json({ success: false, message: "Lesson not found" });

    const resource = {
      resourceId: `res_${crypto.randomUUID()}`,
      title: String(req.body?.title || req.file.originalname),
      url: `/api/user/resources/${course.id}/${req.params.lectureId}/res_${crypto.randomUUID()}`,
      storagePath: req.file.path,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      uploadedAt: new Date(),
      uploadedBy: String(userId),
    };
    // Keep the proxy URL in sync with the generated resourceId.
    resource.url = `/api/user/resources/${course.id}/${encodeURIComponent(
      req.params.lectureId
    )}/${encodeURIComponent(resource.resourceId)}`;
    if (!Array.isArray(lecture.resources)) lecture.resources = [];
    lecture.resources.push(resource);
    await course.save();

    return res.status(201).json({
      status: "success",
      success: true,
      message: "Resource uploaded",
      data: {
        resource: publicResources([resource], course.id, req.params.lectureId)[0],
      },
    });
  } catch (error) {
    if (req.file?.path) fs.unlinkSync(req.file.path);
    console.error("Upload resource error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteLessonResource = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId, role } = await req.auth();
    const course = await Course.findById(req.params.id).select("courseContent educator");
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    if (role !== "admin" && String(course.educator) !== String(userId)) {
      return res.status(403).json({ success: false, message: "Not allowed" });
    }
    const lecture = findLecture(course, req.params.lectureId);
    if (!lecture) return res.status(404).json({ success: false, message: "Lesson not found" });
    const resources = normalizeResources(lecture.resources);
    const target = resources.find((entry) => entry.resourceId === req.params.resourceId);
    if (!target) return res.status(404).json({ success: false, message: "Resource not found" });
    const filePath = safeResourcePath(target.storagePath);
    lecture.resources = resources.filter((entry) => entry.resourceId !== req.params.resourceId);
    await course.save();
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return res.status(200).json({ status: "success", success: true, message: "Resource deleted" });
  } catch (error) {
    console.error("Delete resource error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};
