import Course from "../models/Course.js";
import User from "../models/User.js";
import { ensureDb } from "../configs/mongodb.js";
import { notifyMany, notifyUser } from "../utils/notifications.js";

export const announceCourse = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId, role } = await req.auth();
    const course = await Course.findById(req.params.id).select(
      "courseTitle educator enrolledStudents"
    );
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    if (role !== "admin" && String(course.educator) !== String(userId)) {
      return res.status(403).json({
        success: false,
        message: "Only the course instructor can post announcements.",
      });
    }
    const title = String(req.body?.title || "").trim();
    const message = String(req.body?.message || "").trim();
    if (title.length < 3 || message.length < 5) {
      return res.status(400).json({
        success: false,
        message: "Announcement title and message are required.",
      });
    }
    const recipients = [
      ...new Set([
        ...(course.enrolledStudents || []).map(String),
        ...((await User.find({ enrolledCourses: String(req.params.id) }).select("_id")) || []).map(
          (user) => String(user._id)
        ),
      ]),
    ];
    await notifyMany(recipients, {
      type: "announcement",
      title,
      message,
      data: { courseId: String(req.params.id), announcedBy: String(userId) },
    });
    return res.status(200).json({
      status: "success",
      success: true,
      message: `Announcement sent to ${recipients.length} learner(s)`,
      data: { recipients: recipients.length },
    });
  } catch (error) {
    console.error("Announce course error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const notifyCourseUpdate = async (course, title, message) => {
  const recipients = [
    ...new Set([
      ...(course?.enrolledStudents || []).map(String),
      ...((await User.find({ enrolledCourses: String(course?._id) }).select("_id")) || []).map(
        (user) => String(user._id)
      ),
    ]),
  ];
  await notifyMany(recipients, {
    type: "course-update",
    title,
    message,
    data: { courseId: String(course?._id) },
  });
  return recipients.length;
};

export { notifyUser };
