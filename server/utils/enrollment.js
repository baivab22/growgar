import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import User from "../models/User.js";
import { notifyUser } from "./notifications.js";

// One canonical way to activate an enrollment: keep the user's library, the
// course's student list and the Enrollment record in sync.
export const enrollUserInCourse = async (userId, course) => {
  if (!userId || !course) return false;

  const courseId = course._id || course;
  const user = await User.findById(userId);
  if (!user) return false;

  const alreadyOnUser = user.enrolledCourses.some(
    (id) => String(id) === String(courseId)
  );
  const enrollmentExists = await Enrollment.exists({ userId, courseId });
  if (alreadyOnUser && enrollmentExists) return false;

  if (!alreadyOnUser) {
    user.enrolledCourses.push(courseId);
    await user.save();
  }

  const courseDoc = course._id ? course : await Course.findById(courseId);
  if (
    courseDoc &&
    !courseDoc.enrolledStudents.some((id) => String(id) === String(userId))
  ) {
    courseDoc.enrolledStudents.push(String(userId));
    await courseDoc.save();
  }

  await Enrollment.findOneAndUpdate(
    { userId, courseId },
    { $setOnInsert: { userId, courseId } },
    { upsert: true, new: true }
  );

  await notifyUser(userId, {
    type: "enrollment",
    title: "You're enrolled",
    message: `You can now start learning ${courseDoc?.courseTitle || "this course"}.`,
    data: { courseId: String(courseId) },
  });

  return true;
};
