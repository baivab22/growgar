import Course from "../models/Course.js";
import CourseQuestion from "../models/CourseQuestion.js";
import User from "../models/User.js";
import { ensureDb } from "../configs/mongodb.js";
import { notifyUser } from "../utils/notifications.js";

const decorate = async (questions) => {
  const userIds = [
    ...new Set([
      ...questions.map((question) => String(question.userId)),
      ...questions.flatMap((question) => question.answers.map((answer) => String(answer.userId))),
    ]),
  ];
  const users = await User.find({ _id: { $in: userIds } }).select("name role");
  const userMap = new Map(users.map((user) => [String(user._id), user]));
  return questions.map((question) => ({
    questionId: question.questionId,
    userId: question.userId,
    userName: userMap.get(String(question.userId))?.name || "Student",
    courseId: question.courseId,
    lessonId: question.lessonId,
    title: question.title,
    body: question.body,
    resolved: question.resolved,
    createdAt: question.createdAt,
    updatedAt: question.updatedAt,
    answers: question.answers.map((answer) => ({
      answerId: answer.answerId,
      userId: answer.userId,
      userName: userMap.get(String(answer.userId))?.name || "Instructor",
      isInstructor: userMap.get(String(answer.userId))?.role === "educator",
      body: answer.body,
      createdAt: answer.createdAt,
      updatedAt: answer.updatedAt,
    })),
  }));
};

const canManageCourse = async (courseId, userId, role) => {
  const course = await Course.findById(courseId).select("educator");
  if (!course) return { allowed: false, course: null };
  if (role === "admin" || String(course.educator) === String(userId)) {
    return { allowed: true, course };
  }
  return { allowed: false, course };
};

export const getCourseQuestions = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const questions = await CourseQuestion.find({
      courseId: String(req.params.courseId || req.params.id || ""),
    })
      .sort({ createdAt: -1 })
      .limit(200);
    return res.status(200).json({
      status: "success",
      success: true,
      data: { questions: await decorate(questions) },
    });
  } catch (error) {
    console.error("Get questions error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const askQuestion = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const courseId = String(req.params.courseId || req.body?.courseId || "");
    const title = String(req.body?.title || "").trim();
    const body = String(req.body?.body || "").trim();
    if (title.length < 5 || body.length < 10) {
      return res.status(400).json({
        success: false,
        message: "Question title and details are too short.",
      });
    }
    const [course, user] = await Promise.all([
      Course.findById(courseId).select("enrolledStudents"),
      User.findById(userId).select("enrolledCourses"),
    ]);
    const enrolled = Boolean(
      course &&
        (user?.enrolledCourses?.some((id) => String(id) === courseId) ||
          course.enrolledStudents?.some((id) => String(id) === String(userId)))
    );
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    if (!enrolled) {
      return res.status(403).json({
        success: false,
        message: "Only enrolled students can ask course questions.",
      });
    }
    const question = await CourseQuestion.create({
      questionId: `question_${crypto.randomUUID()}`,
      userId,
      courseId,
      lessonId: String(req.body?.lessonId || ""),
      title,
      body,
    });
    return res.status(201).json({ status: "success", success: true, data: { question } });
  } catch (error) {
    console.error("Ask question error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateQuestion = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId, role } = await req.auth();
    const question = await CourseQuestion.findOne({ questionId: (req.params.questionId || req.params.id) });
    if (!question) return res.status(404).json({ success: false, message: "Question not found" });
    const { allowed } = await canManageCourse(question.courseId, userId, role);
    const owner = String(question.userId) === String(userId);
    if (!owner && !allowed) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to edit this question.",
      });
    }
    const title = String(req.body?.title || "").trim();
    const body = String(req.body?.body || "").trim();
    if (title.length < 5 || body.length < 10) {
      return res.status(400).json({ success: false, message: "Question title and details are too short." });
    }
    question.title = title;
    question.body = body;
    await question.save();
    return res.status(200).json({ status: "success", success: true, data: { question } });
  } catch (error) {
    console.error("Update question error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteQuestion = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId, role } = await req.auth();
    const question = await CourseQuestion.findOne({ questionId: (req.params.questionId || req.params.id) });
    if (!question) return res.status(404).json({ success: false, message: "Question not found" });
    const { allowed } = await canManageCourse(question.courseId, userId, role);
    const owner = String(question.userId) === String(userId);
    if (!owner && !allowed) {
      return res.status(403).json({ success: false, message: "You are not allowed to delete this question." });
    }
    await question.deleteOne();
    return res.status(200).json({ status: "success", success: true, message: "Question deleted" });
  } catch (error) {
    console.error("Delete question error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const answerQuestion = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId, role } = await req.auth();
    const question = await CourseQuestion.findOne({ questionId: (req.params.questionId || req.params.id) });
    if (!question) return res.status(404).json({ success: false, message: "Question not found" });
    const { allowed } = await canManageCourse(question.courseId, userId, role);
    if (!allowed) {
      return res.status(403).json({ success: false, message: "Only the course instructor can answer." });
    }
    const body = String(req.body?.body || "").trim();
    if (body.length < 3) {
      return res.status(400).json({ success: false, message: "Answer is too short." });
    }
    question.answers.push({
      answerId: `answer_${crypto.randomUUID()}`,
      userId,
      body,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    question.resolved = true;
    await question.save();
    await notifyUser(question.userId, {
      type: "instructor-reply",
      title: "Instructor replied to your question",
      message: String(req.body?.title || question.title).slice(0, 120),
      data: { courseId: question.courseId, questionId: question.questionId },
    });
    return res.status(200).json({ status: "success", success: true, data: { question } });
  } catch (error) {
    console.error("Answer question error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateAnswer = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId, role } = await req.auth();
    const question = await CourseQuestion.findOne({ questionId: (req.params.questionId || req.params.id) });
    if (!question) return res.status(404).json({ success: false, message: "Question not found" });
    const { allowed } = await canManageCourse(question.courseId, userId, role);
    if (!allowed) return res.status(403).json({ success: false, message: "Not allowed" });
    const answer = question.answers.find((entry) => entry.answerId === req.params.answerId);
    if (!answer) return res.status(404).json({ success: false, message: "Answer not found" });
    const body = String(req.body?.body || "").trim();
    if (body.length < 3) return res.status(400).json({ success: false, message: "Answer is too short." });
    answer.body = body;
    answer.updatedAt = new Date();
    await question.save();
    return res.status(200).json({ status: "success", success: true, data: { question } });
  } catch (error) {
    console.error("Update answer error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteAnswer = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId, role } = await req.auth();
    const question = await CourseQuestion.findOne({ questionId: (req.params.questionId || req.params.id) });
    if (!question) return res.status(404).json({ success: false, message: "Question not found" });
    const { allowed } = await canManageCourse(question.courseId, userId, role);
    if (!allowed) return res.status(403).json({ success: false, message: "Not allowed" });
    question.answers = question.answers.filter((entry) => entry.answerId !== req.params.answerId);
    question.resolved = question.answers.length > 0;
    await question.save();
    return res.status(200).json({ status: "success", success: true, data: { question } });
  } catch (error) {
    console.error("Delete answer error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};
