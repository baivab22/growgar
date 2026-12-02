import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import supertest from "supertest";
import User from "../models/User.js";
import { pngBuffer, startTestDatabase } from "./helpers.js";

process.env.NODE_ENV = "test";
process.env.AUTH_SECRET = "phase2-test-secret-long-enough-for-hmac";
process.env.ADMIN_EMAIL = "phase2-admin@tests.growgar.local";

let app;
let request;
let database;
let adminToken;
let educatorToken;
let studentToken;
let outsiderToken;
let courseId;
let lectureOne;
let lectureTwo;
let certificateId;
let questionId;
let notificationId;

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const pdfBuffer = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n");

const signup = async (name, email, role) => {
  const response = await request.post("/api/auth/signup").send({
    name,
    email,
    password: "Test@123",
    role,
  });
  assert.equal(response.status, 200, response.body.message);
  return response.body.data.token;
};

const makeLecture = (lectureId, lectureOrder, quiz, extra = {}) => ({
  lectureId,
  lectureTitle: `Lesson ${lectureOrder}`,
  lectureDescription: `Description ${lectureOrder}`,
  lectureDuration: 10,
  lectureUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  videoSource: "youtube",
  isPreviewFree: false,
  lectureOrder,
  quiz,
  ...extra,
});

const createCourse = async (token, title, lectures, extra = {}) => {
  const courseData = {
    courseTitle: title,
    courseDescription: "<p>Phase 2 test course.</p>",
    coursePrice: 0,
    discount: 0,
    classMode: "recorded",
    quizSettings: { passScore: 70 },
    courseContent: [
      {
        chapterId: "chapter-1",
        chapterOrder: 1,
        chapterTitle: "Chapter 1",
        chapterContent: lectures,
      },
    ],
    liveSessions: [],
    ...extra,
  };
  const response = await request
    .post("/api/educator/add-course")
    .set(auth(token))
    .field("courseData", JSON.stringify(courseData))
    .attach("image", pngBuffer, {
      filename: "thumbnail.png",
      contentType: "image/png",
    });
  assert.equal(response.status, 201, response.body.message);
  return String(response.body.data._id);
};

describe("Growgar LMS Phase 2", () => {
  before(async () => {
    database = await startTestDatabase();
    process.env.MONGODB_URI = database.uri;
    ({ default: app } = await import("../app.js"));
    request = supertest(app);
  });

  after(async () => {
    if (database) await database.stop();
  });

  it("sets up an instructor, learners and a two-lesson course", async () => {
    adminToken = await signup("Phase2 Admin", process.env.ADMIN_EMAIL, "student");
    await User.findOneAndUpdate(
      { email: process.env.ADMIN_EMAIL },
      { $set: { role: "admin" } }
    );
    educatorToken = await signup("Phase2 Instructor", "phase2-instructor@tests.local", "educator");
    studentToken = await signup("Phase2 Learner", "phase2-student@tests.local", "student");
    outsiderToken = await signup("Phase2 Outsider", "phase2-outsider@tests.local", "student");

    // Publishing a course requires the instructor's signature photograph; it
    // is also printed on every certificate issued for their courses.
    const signature = await request
      .put("/api/educator/signature")
      .set(auth(educatorToken))
      .attach("signature", pngBuffer, {
        filename: "signature.png",
        contentType: "image/png",
      });
    assert.equal(signature.status, 200, signature.body.message);

    lectureOne = "p2-lesson-1";
    lectureTwo = "p2-lesson-2";
    courseId = await createCourse(
      educatorToken,
      "Phase 2 Learning Course",
      [
        makeLecture(lectureOne, 1, [
          {
            questionId: "p2-q1",
            question: "Pick the correct answer",
            type: "single",
            options: ["Right", "Wrong"],
            correctIndex: 0,
            correctIndices: [0],
            points: 1,
          },
        ]),
        makeLecture(lectureTwo, 2, [
          {
            questionId: "p2-q2",
            question: "Pick two correct answers",
            type: "multiple",
            options: ["One", "Two", "Three"],
            correctIndices: [0, 2],
            points: 1,
          },
        ]),
      ],
      { quizSettings: { passScore: 70, maxAttempts: 0, showFeedback: true } }
    );

    const enrolled = await request
      .post("/api/user/enroll")
      .set(auth(studentToken))
      .send({ courseId });
    assert.equal(enrolled.status, 200, enrolled.body.message);
  });

  it("persists playback position, gates lessons and calculates progress", async () => {
    const saved = await request
      .post("/api/user/save-video-position")
      .set(auth(studentToken))
      .send({ courseId, lectureId: lectureOne, positionSeconds: 30, durationSeconds: 100 });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal(saved.body.data.lessonProgress.lastPositionSeconds, 30);

    const access = await request
      .post("/api/user/lesson-access")
      .set(auth(studentToken))
      .send({ courseId, lectureId: lectureOne });
    assert.equal(access.status, 200);
    assert.equal(access.body.data.resumeSeconds, 30);
    assert.equal(access.body.data.allowed, true);

    const watched = await request
      .post("/api/user/update-course-progress")
      .set(auth(studentToken))
      .send({ courseId, lectureId: lectureOne, positionSeconds: 45, durationSeconds: 100 });
    assert.equal(watched.status, 200, JSON.stringify(watched.body));

    const earlyQuiz = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(studentToken))
      .send({ courseId, lectureId: lectureTwo, answers: [{ questionId: "p2-q2", selectedIndices: [0, 2] }] });
    assert.equal(earlyQuiz.status, 403);

    const firstQuiz = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(studentToken))
      .send({ courseId, lectureId: lectureOne, answers: [0] });
    assert.equal(firstQuiz.status, 200, JSON.stringify(firstQuiz.body));
    assert.equal(firstQuiz.body.data.passed, true);
    assert.equal(firstQuiz.body.data.progressPercent, 50);
    assert.equal(firstQuiz.body.data.nextLectureId, lectureTwo);

    const watchedTwo = await request
      .post("/api/user/update-course-progress")
      .set(auth(studentToken))
      .send({ courseId, lectureId: lectureTwo });
    assert.equal(watchedTwo.status, 200);

    const secondQuiz = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(studentToken))
      .send({
        courseId,
        lectureId: lectureTwo,
        answers: [{ questionId: "p2-q2", selectedIndices: [0, 2] }],
      });
    assert.equal(secondQuiz.status, 200, JSON.stringify(secondQuiz.body));
    assert.equal(secondQuiz.body.data.passed, true);
    assert.equal(secondQuiz.body.data.progressPercent, 100);
    assert.equal(secondQuiz.body.data.certificateId, null);

    const completion = await request
      .post("/api/user/complete-course")
      .set(auth(studentToken))
      .send({ courseId });
    assert.equal(completion.status, 200, JSON.stringify(completion.body));
    assert.match(completion.body.data.certificateId, /^\d{6}$/);
    certificateId = completion.body.data.certificateId;

    const progress = await request
      .post("/api/user/get-course-progress")
      .set(auth(studentToken))
      .send({ courseId });
    assert.equal(progress.status, 200);
    assert.equal(progress.body.data.progressPercent, 100);
  });

  it("stores quiz history and exposes instructor performance", async () => {
    const history = await request
      .get(`/api/user/quiz-history?courseId=${courseId}`)
      .set(auth(studentToken));
    assert.equal(history.status, 200);
    assert.equal(history.body.data.attempts.length, 2);

    const performance = await request
      .get(`/api/educator/courses/${courseId}/quiz-performance`)
      .set(auth(educatorToken));
    assert.equal(performance.status, 200, JSON.stringify(performance.body));
    assert.equal(performance.body.data.totalAttempts, 2);
    assert.equal(performance.body.data.perLesson.length, 2);

    const denied = await request
      .get(`/api/educator/courses/${courseId}/quiz-performance`)
      .set(auth(outsiderToken));
    assert.equal(denied.status, 403);
  });

  it("uploads, protects and deletes lesson resources", async () => {
    const upload = await request
      .post(`/api/educator/courses/${courseId}/lectures/${lectureOne}/resources`)
      .set(auth(educatorToken))
      .field("title", "Lesson notes")
      .attach("resource", pdfBuffer, {
        filename: "notes.pdf",
        contentType: "application/pdf",
      });
    assert.equal(upload.status, 201, JSON.stringify(upload.body));
    const resourceId = upload.body.data.resource.resourceId;
    assert.ok(resourceId);

    const access = await request
      .post("/api/user/lesson-access")
      .set(auth(studentToken))
      .send({ courseId, lectureId: lectureOne });
    assert.equal(access.body.data.resources.length, 1);
    assert.match(access.body.data.resources[0].url, new RegExp(resourceId));
    assert.equal(access.body.data.resources[0].mimeType, "application/pdf");

    const download = await request
      .get(`/api/user/resources/${courseId}/${lectureOne}/${resourceId}`)
      .set(auth(studentToken));
    assert.equal(download.status, 200);

    const denied = await request
      .get(`/api/user/resources/${courseId}/${lectureOne}/${resourceId}`)
      .set(auth(outsiderToken));
    assert.equal(denied.status, 403);

    const removed = await request
      .delete(`/api/educator/courses/${courseId}/lectures/${lectureOne}/resources/${resourceId}`)
      .set(auth(educatorToken));
    assert.equal(removed.status, 200);
  });

  it("enforces quiz attempt limits and grading for multiple-select questions", async () => {
    const limitedCourse = await createCourse(
      educatorToken,
      "Limited Attempts Course",
      [
        makeLecture("limited-1", 1, [
          {
            questionId: "limited-q1",
            question: "Select one",
            type: "boolean",
            options: ["True", "False"],
            correctIndices: [0],
            optionExplanations: [
              "True is right because the lesson says so.",
              "False is wrong because it contradicts the lesson.",
            ],
          },
        ], { quizSettings: { passScore: 70, maxAttempts: 1 } }),
      ],
      { quizSettings: { passScore: 70, maxAttempts: 0 } }
    );
    await request
      .post("/api/user/enroll")
      .set(auth(studentToken))
      .send({ courseId: limitedCourse });
    await request
      .post("/api/user/update-course-progress")
      .set(auth(studentToken))
      .send({ courseId: limitedCourse, lectureId: "limited-1" });

    const first = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(studentToken))
      .send({
        courseId: limitedCourse,
        lectureId: "limited-1",
        answers: [{ questionId: "limited-q1", selectedIndices: [1] }],
      });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.data.passed, false);
    assert.equal(first.body.data.remainingAttempts, 0);
    assert.deepEqual(
      first.body.data.answers[0].optionFeedback.map(
        ({ index, selected, isCorrect, explanation }) => ({
          index,
          selected,
          isCorrect,
          explanation,
        })
      ),
      [
        {
          index: 0,
          selected: false,
          isCorrect: true,
          explanation: "True is right because the lesson says so.",
        },
        {
          index: 1,
          selected: true,
          isCorrect: false,
          explanation: "False is wrong because it contradicts the lesson.",
        },
      ]
    );

    const second = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(studentToken))
      .send({
        courseId: limitedCourse,
        lectureId: "limited-1",
        answers: [{ questionId: "limited-q1", selectedIndices: [0] }],
      });
    assert.equal(second.status, 403);
  });

  it("requires every lesson quiz for unlocking lessons and for the certificate", async () => {
    const quizRequiredCourseId = await createCourse(
      educatorToken,
      "Quiz Required Course",
      [
        makeLecture("required-1", 1, [
          {
            questionId: "required-q1",
            question: "Lesson one check",
            type: "single",
            options: ["Yes", "No"],
            correctIndex: 0,
            correctIndices: [0],
            points: 1,
          },
        ]),
      ],
      {
        quiz: [
          {
            questionId: "legacy-q1",
            question: "Course level practice question",
            type: "single",
            options: ["Yes", "No"],
            correctIndex: 0,
            correctIndices: [0],
            points: 1,
          },
        ],
      }
    );

    // Simulate a lesson added in the editor before its quiz was attached.
    const added = await request
      .post(`/api/educator/courses/${quizRequiredCourseId}/chapters/chapter-1/lectures`)
      .set(auth(educatorToken))
      .send({
        lectureTitle: "Lesson two without a quiz",
        lectureDuration: 10,
        lectureUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        videoSource: "youtube",
        lectureOrder: 2,
        quiz: [],
      });
    assert.equal(added.status, 201, JSON.stringify(added.body));
    const quizlessLectureId =
      added.body.data.course.courseContent[0].chapterContent[1].lectureId;

    const learnerToken = await signup(
      "Quiz Required Learner",
      "phase2-quiz-required@tests.local",
      "student"
    );
    const enrolled = await request
      .post("/api/user/enroll")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId });
    assert.equal(enrolled.status, 200, enrolled.body.message);

    const blockedAccess = await request
      .post("/api/user/lesson-access")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId, lectureId: quizlessLectureId });
    assert.equal(blockedAccess.status, 200, JSON.stringify(blockedAccess.body));
    assert.equal(blockedAccess.body.data.allowed, false);
    assert.equal(blockedAccess.body.data.locked, true);
    assert.equal(blockedAccess.body.data.missingQuiz, true);

    const earlyMark = await request
      .post("/api/user/update-course-progress")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId, lectureId: quizlessLectureId });
    assert.equal(earlyMark.status, 403);

    const startBeforeWatching = await request
      .post("/api/user/start-lesson-quiz")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId, lectureId: "required-1" });
    assert.equal(startBeforeWatching.status, 403);

    const watched = await request
      .post("/api/user/update-course-progress")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId, lectureId: "required-1" });
    assert.equal(watched.status, 200, JSON.stringify(watched.body));

    const startedAfterWatching = await request
      .post("/api/user/start-lesson-quiz")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId, lectureId: "required-1" });
    assert.equal(startedAfterWatching.status, 200, JSON.stringify(startedAfterWatching.body));

    const earlyStart = await request
      .post("/api/user/start-lesson-quiz")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId, lectureId: quizlessLectureId });
    assert.equal(earlyStart.status, 400);

    const firstQuiz = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(learnerToken))
      .send({
        courseId: quizRequiredCourseId,
        lectureId: "required-1",
        answers: [0],
      });
    assert.equal(firstQuiz.status, 200, JSON.stringify(firstQuiz.body));
    assert.equal(firstQuiz.body.data.courseComplete, false);
    assert.equal(firstQuiz.body.data.certificateId, null);

    const noQuizMark = await request
      .post("/api/user/update-course-progress")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId, lectureId: quizlessLectureId });
    assert.equal(noQuizMark.status, 400);

    const noQuizAccess = await request
      .post("/api/user/lesson-access")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId, lectureId: quizlessLectureId });
    assert.equal(noQuizAccess.body.data.allowed, false);
    assert.equal(noQuizAccess.body.data.missingQuiz, true);

    const progressBefore = await request
      .post("/api/user/get-course-progress")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId });
    assert.equal(progressBefore.body.data.progressPercent, 50);
    assert.equal(progressBefore.body.data.progressData.quizPassed, false);
    assert.equal(progressBefore.body.data.progressData.certificateId, null);

    // A course-level quiz is practice only; it never completes the course.
    const legacyQuiz = await request
      .post("/api/user/submit-quiz")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId, answers: [0] });
    assert.equal(legacyQuiz.status, 200, JSON.stringify(legacyQuiz.body));
    const progressAfterLegacy = await request
      .post("/api/user/get-course-progress")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId });
    assert.equal(progressAfterLegacy.body.data.progressData.quizPassed, false);
    assert.equal(progressAfterLegacy.body.data.progressData.certificateId, null);

    // Once a quiz is attached, the learner can finish and earn a certificate.
    const quizAttached = await request
      .put(
        `/api/educator/courses/${quizRequiredCourseId}/chapters/chapter-1/lectures/${quizlessLectureId}`
      )
      .set(auth(educatorToken))
      .send({
        lectureTitle: "Lesson two with a quiz",
        lectureDuration: 10,
        lectureUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        videoSource: "youtube",
        quiz: [
          {
            questionId: "required-q2",
            question: "Lesson two check",
            type: "single",
            options: ["Yes", "No"],
            correctIndex: 0,
            correctIndices: [0],
            points: 1,
          },
        ],
      });
    assert.equal(quizAttached.status, 200, JSON.stringify(quizAttached.body));

    const unlockedAccess = await request
      .post("/api/user/lesson-access")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId, lectureId: quizlessLectureId });
    assert.equal(unlockedAccess.body.data.allowed, true);
    assert.equal(unlockedAccess.body.data.missingQuiz, false);

    const watchedTwo = await request
      .post("/api/user/update-course-progress")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId, lectureId: quizlessLectureId });
    assert.equal(watchedTwo.status, 200);

    const finalQuiz = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(learnerToken))
      .send({
        courseId: quizRequiredCourseId,
        lectureId: quizlessLectureId,
        answers: [0],
      });
    assert.equal(finalQuiz.status, 200, JSON.stringify(finalQuiz.body));
    assert.equal(finalQuiz.body.data.courseComplete, false);
    assert.equal(finalQuiz.body.data.certificateId, null);

    const completion = await request
      .post("/api/user/complete-course")
      .set(auth(learnerToken))
      .send({ courseId: quizRequiredCourseId });
    assert.equal(completion.status, 200, JSON.stringify(completion.body));
    assert.match(completion.body.data.certificateId, /^\d{6}$/);

    const dashboard = await request
      .get("/api/user/dashboard")
      .set(auth(learnerToken));
    assert.equal(dashboard.status, 200, JSON.stringify(dashboard.body));
    const dashboardCourse = dashboard.body.data.courses.find(
      (item) => String(item._id) === String(quizRequiredCourseId)
    );
    assert.ok(dashboardCourse);
    assert.equal(dashboardCourse.progressPercent, 100);
    assert.equal(dashboardCourse.completed, true);
    assert.equal(dashboardCourse.certificateId, completion.body.data.certificateId);
  });

  it("lets only enrolled students create, edit and delete one review", async () => {
    const denied = await request
      .post("/api/user/reviews")
      .set(auth(outsiderToken))
      .send({ courseId, rating: 5, title: "Great", body: "I wish I could review this." });
    assert.equal(denied.status, 403);

    const created = await request
      .post("/api/user/reviews")
      .set(auth(studentToken))
      .send({ courseId, rating: 5, title: "Great course", body: "Very clear lessons." });
    assert.equal(created.status, 200, JSON.stringify(created.body));

    const updated = await request
      .put(`/api/user/reviews/${courseId}`)
      .set(auth(studentToken))
      .send({ courseId, rating: 4, title: "Still great", body: "Updated review body." });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.ratingCount, 1);
    assert.equal(updated.body.data.ratingAverage, 4);

    const listed = await request.get(`/api/courses/${courseId}/reviews`);
    assert.equal(listed.status, 200);
    assert.equal(listed.body.data.reviews.length, 1);
    assert.equal(listed.body.data.reviews[0].rating, 4);

    const adminReviews = await request
      .get("/api/admin/reviews?limit=100")
      .set(auth(adminToken));
    assert.equal(adminReviews.status, 200, JSON.stringify(adminReviews.body));
    const adminReview = adminReviews.body.data.reviews.find(
      (item) => item.courseId === String(courseId)
    );
    assert.ok(adminReview);
    assert.equal(adminReview.rating, 4);
    assert.equal(adminReview.courseTitle, "Phase 2 Learning Course");
    assert.equal(adminReview.educatorName, "Phase2 Instructor");
    assert.equal(adminReview.userName, "Phase2 Learner");

    const removed = await request
      .delete(`/api/user/reviews/${courseId}`)
      .set(auth(studentToken));
    assert.equal(removed.status, 200);
    assert.equal(removed.body.data.ratingCount, 0);
  });

  it("prevents duplicate wishlist entries", async () => {
    const added = await request
      .post("/api/user/wishlist")
      .set(auth(studentToken))
      .send({ courseId });
    assert.equal(added.status, 200);

    const duplicate = await request
      .post("/api/user/wishlist")
      .set(auth(studentToken))
      .send({ courseId });
    assert.equal(duplicate.status, 200);

    const listed = await request.get("/api/user/wishlist").set(auth(studentToken));
    assert.equal(listed.status, 200);
    assert.equal(listed.body.data.items.length, 1);

    const removed = await request
      .delete(`/api/user/wishlist/${courseId}`)
      .set(auth(studentToken));
    assert.equal(removed.status, 200);
  });

  it("handles course Q&A threads, instructor replies and notifications", async () => {
    const denied = await request
      .post(`/api/user/courses/${courseId}/questions`)
      .set(auth(outsiderToken))
      .send({ title: "Can I ask?", body: "I am not enrolled in this course." });
    assert.equal(denied.status, 403);

    const asked = await request
      .post(`/api/user/courses/${courseId}/questions`)
      .set(auth(studentToken))
      .send({ title: "How do resources work?", body: "I need more detail about downloads." });
    assert.equal(asked.status, 201, JSON.stringify(asked.body));
    questionId = asked.body.data.question.questionId;

    const answered = await request
      .post(`/api/educator/courses/${courseId}/questions/${questionId}/answers`)
      .set(auth(educatorToken))
      .send({ body: "Downloads appear under each lesson." });
    assert.equal(answered.status, 200, JSON.stringify(answered.body));
    assert.equal(answered.body.data.question.answers.length, 1);

    const edited = await request
      .put(`/api/user/questions/${questionId}`)
      .set(auth(studentToken))
      .send({ title: "Resource downloads", body: "Where can I find lesson downloads?" });
    assert.equal(edited.status, 200);

    const forbidden = await request
      .put(`/api/user/questions/${questionId}`)
      .set(auth(outsiderToken))
      .send({ title: "Nope", body: "This should be rejected by the server." });
    assert.equal(forbidden.status, 403);

    const notifications = await request
      .get("/api/user/notifications")
      .set(auth(studentToken));
    assert.equal(notifications.status, 200);
    const reply = notifications.body.data.notifications.find(
      (item) => item.type === "instructor-reply"
    );
    assert.ok(reply);
    notificationId = reply.notificationId;
  });

  it("marks notifications read individually and in bulk", async () => {
    const single = await request
      .put(`/api/user/notifications/${notificationId}/read`)
      .set(auth(studentToken));
    assert.equal(single.status, 200);
    assert.equal(single.body.data.notification.read, true);

    const all = await request
      .put("/api/user/notifications/read-all")
      .set(auth(studentToken));
    assert.equal(all.status, 200);

    const listed = await request
      .get("/api/user/notifications")
      .set(auth(studentToken));
    assert.equal(listed.body.data.unreadCount, 0);
  });

  it("generates a PDF certificate and verifies completion details", async () => {
    const pdf = await request
      .get(`/api/certificates/${certificateId}/pdf`)
      .set(auth(studentToken))
      .buffer(true)
      .parse((res, callback) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => callback(null, Buffer.concat(chunks)));
      });
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers["content-type"], /application\/pdf/);
    assert.match(pdf.body.toString("latin1"), /%PDF/);

    const denied = await request
      .get(`/api/certificates/${certificateId}/pdf`)
      .set(auth(outsiderToken));
    assert.equal(denied.status, 403);

    const verification = await request.get(`/api/certificates/verify/${certificateId}`);
    assert.equal(verification.status, 200);
    assert.equal(verification.body.data.valid, true);
    assert.equal(verification.body.data.certificate.instructorName, "Phase2 Instructor");
    // The instructor's signature photograph travels with the certificate so
    // the verification sheet can print it.
    assert.match(
      verification.body.data.certificate.instructorSignature,
      /^data:image\/png;base64,/
    );
    assert.ok(verification.body.data.certificate.completionDate);
  });
});
