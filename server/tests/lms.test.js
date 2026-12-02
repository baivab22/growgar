import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import supertest from "supertest";
import Course from "../models/Course.js";
import User from "../models/User.js";
import { pngBuffer, startTestDatabase } from "./helpers.js";

process.env.NODE_ENV = "test";
process.env.AUTH_SECRET = "test-secret-that-is-long-enough-for-hmac";
process.env.ADMIN_EMAIL = "admin@tests.growgar.local";
// The test UI exercises the local-only reset flow; production never enables it.
process.env.ALLOW_RESET_TOKEN_RESPONSE = "true";

let app;
let request;
let database;
let adminToken;
let educatorToken;
let studentToken;
let otherStudentToken;
let freeCourseId;
let paidCourseId;
let staffCourseId;
let orderId;

const auth = (token) => ({ Authorization: `Bearer ${token}` });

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

const makeLecture = (lectureId, lectureTitle, lectureOrder = 1) => ({
  lectureId,
  lectureTitle,
  lectureDuration: 10,
  lectureUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  videoSource: "youtube",
  isPreviewFree: false,
  lectureOrder,
  quiz: [
    {
      question: "Is this a quiz?",
      options: ["Yes", "No"],
      correctIndex: 0,
    },
  ],
});

const createCourse = async (
  token,
  title,
  price,
  discount = 0,
  extra = {},
  lectures = null
) => {
  const courseData = {
    ...extra,
    courseTitle: title,
    courseDescription: "<p>A test course.</p>",
    coursePrice: price,
    discount,
    classMode: extra.classMode || "recorded",
    quizSettings: extra.quizSettings || { passScore: 70 },
    courseContent: [
      {
        chapterId: "chapter-1",
        chapterOrder: 1,
        chapterTitle: "Chapter 1",
        chapterContent: lectures || [makeLecture("lecture-1", "Lesson 1")],
      },
    ],
    liveSessions: [],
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

describe("Growgar LMS API", () => {
  before(async () => {
    database = await startTestDatabase();
    process.env.MONGODB_URI = database.uri;
    ({ default: app } = await import("../app.js"));
    request = supertest(app);
  });

  after(async () => {
    if (database) await database.stop();
  });

  it("reports a healthy API", async () => {
    const response = await request.get("/api/health");
    assert.equal(response.status, 200);
    assert.equal(response.body.status, "ok");
    assert.equal(response.body.database, "connected");
  });

  it("creates accounts with the correct roles and rejects duplicate signups", async () => {
    // Admin is assignment-only: bootstrap it directly rather than relying on
    // public signup to promote a configured email address.
    adminToken = await signup("Test Admin", process.env.ADMIN_EMAIL, "student");
    await User.findOneAndUpdate(
      { email: process.env.ADMIN_EMAIL },
      { $set: { role: "admin" } }
    );
    educatorToken = await signup("Test Teacher", "teacher@tests.growgar.local", "educator");
    studentToken = await signup("Test Student", "student@tests.growgar.local", "student");
    otherStudentToken = await signup("Other Student", "other@tests.growgar.local", "student");

    // Publishing requires the instructor's signature photograph on file.
    const signature = await request
      .put("/api/educator/signature")
      .set(auth(educatorToken))
      .attach("signature", pngBuffer, {
        filename: "signature.png",
        contentType: "image/png",
      });
    assert.equal(signature.status, 200, signature.body.message);

    const profile = await request.get("/api/user/profile").set(auth(adminToken));
    assert.equal(profile.body.data.user.role, "admin");

    const duplicate = await request.post("/api/auth/signup").send({
      name: "Impersonator",
      email: "student@tests.growgar.local",
      password: "NewPass123",
    });
    assert.equal(duplicate.status, 409);

    const takeover = await request.post("/api/auth/signin").send({
      email: "student@tests.growgar.local",
      password: "Test@123",
    });
    assert.equal(takeover.status, 200, "the original password must still work");
  });

  it("enforces role-based access on admin and educator endpoints", async () => {
    assert.equal((await request.get("/api/admin/overview")).status, 401);
    assert.equal((await request.get("/api/admin/overview").set(auth(studentToken))).status, 403);
    assert.equal((await request.get("/api/admin/overview").set(auth(educatorToken))).status, 403);
    assert.equal((await request.get("/api/educator/courses").set(auth(studentToken))).status, 403);

    assert.equal((await request.get("/api/admin/overview").set(auth(adminToken))).status, 200);
    assert.equal((await request.get("/api/educator/courses").set(auth(educatorToken))).status, 200);
    assert.equal((await request.get("/api/educator/courses").set(auth(adminToken))).status, 200);

    const selfPromotion = await request
      .post("/api/educator/update-role")
      .set(auth(studentToken))
      .send({ role: "educator" });
    assert.equal(selfPromotion.status, 404, "role changes are admin-only");
  });

  it("requires an instructor signature photograph before publishing", async () => {
    const unsigned = await signup(
      "Unsigned Instructor",
      "unsigned-instructor@tests.growgar.local",
      "educator"
    );

    const courseData = {
      courseTitle: "Signature Gate Course",
      courseDescription: "<p>A test course.</p>",
      coursePrice: 0,
      discount: 0,
      classMode: "recorded",
      quizSettings: { passScore: 70 },
      courseContent: [
        {
          chapterId: "chapter-1",
          chapterOrder: 1,
          chapterTitle: "Chapter 1",
          chapterContent: [makeLecture("lecture-1", "Lesson 1")],
        },
      ],
      liveSessions: [],
    };
    const attachCourse = (token) =>
      request
        .post("/api/educator/add-course")
        .set(auth(token))
        .field("courseData", JSON.stringify(courseData))
        .attach("image", pngBuffer, {
          filename: "thumbnail.png",
          contentType: "image/png",
        });

    // No signature on file: the course must not go live.
    const blocked = await attachCourse(unsigned);
    assert.equal(blocked.status, 400, JSON.stringify(blocked.body));
    assert.match(blocked.body.message, /signature/i);

    const uploaded = await request
      .put("/api/educator/signature")
      .set(auth(unsigned))
      .attach("signature", pngBuffer, {
        filename: "signature.png",
        contentType: "image/png",
      });
    assert.equal(uploaded.status, 200, uploaded.body.message);
    assert.match(uploaded.body.data.user.signatureUrl, /^data:image\/png;base64,/);

    // With the signature on file the same course publishes normally.
    const created = await attachCourse(unsigned);
    assert.equal(created.status, 201, created.body.message);

    // Remove the proof course so later course-list assertions stay stable.
    const removed = await request
      .delete(`/api/educator/courses/${created.body.data._id}`)
      .set(auth(unsigned));
    assert.equal(removed.status, 200, removed.body.message);
  });

  it("lets educators create free and paid courses, but not students", async () => {
    const denied = await request
      .post("/api/educator/add-course")
      .set(auth(studentToken))
      .field("courseData", JSON.stringify({ courseTitle: "Nope" }))
      .attach("image", pngBuffer, {
        filename: "thumbnail.png",
        contentType: "image/png",
      });
    assert.equal(denied.status, 403);

    const educatorProfile = await request
      .put("/api/user/profile")
      .set(auth(educatorToken))
      .send({
        name: "Test Teacher",
        bio: "Backend engineer who teaches practical APIs.",
      });
    assert.equal(educatorProfile.status, 200, educatorProfile.body.message);
    assert.equal(
      educatorProfile.body.data.user.bio,
      "Backend engineer who teaches practical APIs."
    );

    freeCourseId = await createCourse(educatorToken, "Free Course", 0);
    paidCourseId = await createCourse(educatorToken, "Paid Course", 499, 10);
    assert.ok(freeCourseId);
    assert.ok(paidCourseId);
  });

  it("requires the instructor to set a course pass mark when creating a course", async () => {
    const courseData = {
      courseTitle: "No Pass Mark Course",
      courseDescription: "<p>A test course.</p>",
      coursePrice: 0,
      classMode: "recorded",
      courseContent: [
        {
          chapterId: "chapter-1",
          chapterOrder: 1,
          chapterTitle: "Chapter 1",
          chapterContent: [makeLecture("no-pass-1", "No pass mark lesson")],
        },
      ],
      liveSessions: [],
    };

    const missing = await request
      .post("/api/educator/add-course")
      .set(auth(educatorToken))
      .field("courseData", JSON.stringify(courseData))
      .attach("image", pngBuffer, {
        filename: "thumbnail.png",
        contentType: "image/png",
      });
    assert.equal(missing.status, 400);
    assert.match(missing.body.message, /pass mark/i);

    const passMarkCourseId = await createCourse(
      educatorToken,
      "Pass Mark Course",
      0,
      0,
      { quizSettings: { passScore: 85 } }
    );
    const detail = await request
      .get(`/api/educator/courses/${passMarkCourseId}`)
      .set(auth(educatorToken));
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.course.quizSettings.passScore, 85);
  });

  it("categorizes courses as online or offline and lets admins manage any course", async () => {
    const offlineCourseId = await createCourse(
      educatorToken,
      "Offline Workshop",
      0,
      0,
      { classMode: "offline", venue: "Studio 4, Market Street" }
    );

    const online = await request.get(`/api/courses/${freeCourseId}`);
    assert.equal(online.status, 200);
    assert.equal(online.body.data.course.courseMode, "online");

    const offline = await request.get(`/api/courses/${offlineCourseId}`);
    assert.equal(offline.status, 200);
    assert.equal(offline.body.data.course.courseMode, "offline");
    assert.equal(offline.body.data.course.venue, "Studio 4, Market Street");

    const catalog = await request.get("/api/courses/all");
    assert.equal(catalog.status, 200);
    assert.ok(catalog.body.data.courses.some((course) => course.courseMode === "online"));
    assert.ok(catalog.body.data.courses.some((course) => course.courseMode === "offline"));
    assert.equal(
      catalog.body.data.courses.find((course) => course._id === freeCourseId).educator.bio,
      "Backend engineer who teaches practical APIs."
    );

    const adminRead = await request
      .get(`/api/educator/courses/${freeCourseId}`)
      .set(auth(adminToken));
    assert.equal(adminRead.status, 200);
    assert.equal(adminRead.body.data.course.courseTitle, "Free Course");
  });

  it("hides quiz answers and paid content from the public course API", async () => {
    const response = await request.get(`/api/courses/${paidCourseId}`);
    assert.equal(response.status, 200);
    const lesson = response.body.data.course.courseContent[0].chapterContent[0];
    const question = lesson.quiz[0];
    assert.equal(response.body.data.course.educator.name, "Test Teacher");
    assert.equal(
      response.body.data.course.educator.bio,
      "Backend engineer who teaches practical APIs."
    );
    assert.equal(question.question, "Is this a quiz?");
    assert.equal(question.correctIndex, undefined);
    assert.equal(lesson.lectureUrl, "");

    const denied = await request
      .get(`/api/educator/courses/${paidCourseId}`)
      .set(auth(otherStudentToken));
    assert.equal(denied.status, 403);

    const owner = await request
      .get(`/api/educator/courses/${paidCourseId}`)
      .set(auth(educatorToken));
    assert.equal(owner.status, 200);
    assert.equal(
      owner.body.data.course.courseContent[0].chapterContent[0].quiz[0].correctIndex,
      0
    );
  });

  it("enrolls learners in free courses but never in paid courses directly", async () => {
    const free = await request
      .post("/api/user/enroll")
      .set(auth(studentToken))
      .send({ courseId: freeCourseId });
    assert.equal(free.status, 200);

    const paid = await request
      .post("/api/user/enroll")
      .set(auth(studentToken))
      .send({ courseId: paidCourseId });
    assert.equal(paid.status, 402);
    assert.equal(paid.body.code, "PAYMENT_REQUIRED");

    const enrolled = await request
      .get("/api/user/enrolled-courses")
      .set(auth(studentToken));
    assert.deepEqual(
      enrolled.body.data.enrolledCourses.map((course) => String(course._id)),
      [freeCourseId]
    );
  });

  it("notifies enrolled learners when an online class is scheduled", async () => {
    const joinUrl = "https://meet.google.com/abc-defg-hij";
    const scheduled = await request
      .post(`/api/educator/courses/${freeCourseId}/sessions`)
      .set(auth(educatorToken))
      .send({
        title: "Live kickoff",
        startsAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        durationMinutes: 30,
        provider: "google_meet",
        joinUrl,
      });
    assert.equal(scheduled.status, 201, JSON.stringify(scheduled.body));
    assert.equal(scheduled.body.data.notifiedLearners, undefined);

    const startPath = `/api/educator/courses/${freeCourseId}/sessions/${scheduled.body.data.course.liveSessions[0].sessionId}/start`;
    const started = await request
      .post(startPath)
      .set(auth(educatorToken));
    assert.equal(started.status, 200, JSON.stringify(started.body));
    assert.equal(started.body.data.notifiedLearners, 1);

    const duplicateStart = await request
      .post(startPath)
      .set(auth(educatorToken));
    assert.equal(duplicateStart.status, 200);
    assert.equal(duplicateStart.body.data.notifiedLearners, 0);

    const notifications = await request
      .get("/api/user/notifications")
      .set(auth(studentToken));
    assert.equal(notifications.status, 200);
    const sessionNotification = notifications.body.data.notifications.find(
      (item) =>
        item.type === "live-session" &&
        item.data?.courseId === String(freeCourseId)
    );
    assert.ok(sessionNotification, JSON.stringify(notifications.body));
    assert.equal(sessionNotification.data.joinUrl, joinUrl);
    assert.match(sessionNotification.message, /meet\.google\.com/);
  });

  it("keeps enrollment and payments out of staff accounts", async () => {
    staffCourseId = await createCourse(
      educatorToken,
      "Staff Access Course",
      499
    );

    for (const [label, token] of [
      ["educator", educatorToken],
      ["admin", adminToken],
    ]) {
      const enrolled = await request
        .post("/api/user/enroll")
        .set(auth(token))
        .send({ courseId: staffCourseId });
      assert.equal(enrolled.status, 403, `${label}: ${JSON.stringify(enrolled.body)}`);

      const library = await request
        .get("/api/user/enrolled-courses")
        .set(auth(token));
      assert.equal(library.status, 403, `${label} should not have a learner library`);
    }

    // Course owners still preview their own classroom through studio access.
    const preview = await request
      .post("/api/user/lesson-access")
      .set(auth(educatorToken))
      .send({ courseId: staffCourseId, lectureId: "lecture-1" });
    assert.equal(preview.status, 200);
    assert.equal(preview.body.data.allowed, true);
  });

  it("restricts payment configuration to admins and generates a QR", async () => {
    const denied = await request
      .put("/api/admin/payment-settings")
      .set(auth(educatorToken))
      .send({ upiId: "teacher@bank" });
    assert.equal(denied.status, 403);

    const invalid = await request
      .put("/api/admin/payment-settings")
      .set(auth(adminToken))
      .send({ upiId: "not-a-upi-id" });
    assert.equal(invalid.status, 400);

    const saved = await request
      .put("/api/admin/payment-settings")
      .set(auth(adminToken))
      .send({
        upiId: "growgar@testbank",
        accountName: "Growgar Tests",
        bankName: "Test Bank",
        currency: "NPR",
      });
    assert.equal(saved.status, 200, saved.body.message);

    const config = await request.get(
      `/api/payments/config?courseId=${paidCourseId}`
    );
    assert.equal(config.status, 200);
    assert.equal(config.body.data.upiId, "growgar@testbank");
    assert.equal(config.body.data.currency, "NPR");
    assert.equal(config.body.data.amount, 449.1);
    assert.match(config.body.data.qrDataUrl, /^data:image\/png;base64,/);
    assert.match(config.body.data.qrValue, /am=449\.1/);
    assert.match(config.body.data.instructions, /order number/i);
  });

  it("does not allow staff accounts to create checkout orders", async () => {
    const checkoutCourseId = await createCourse(
      educatorToken,
      "Staff Checkout Course",
      399
    );

    for (const [label, token] of [
      ["educator", educatorToken],
      ["admin", adminToken],
    ]) {
      const checkout = await request
        .post("/api/payments/checkout")
        .set(auth(token))
        .send({ courseId: checkoutCourseId });
      assert.equal(checkout.status, 403, `${label}: ${JSON.stringify(checkout.body)}`);
    }

    const educatorOrders = await request
      .get("/api/payments/my")
      .set(auth(educatorToken));
    assert.equal(educatorOrders.status, 403);
    const adminOrders = await request.get("/api/payments/my").set(auth(adminToken));
    assert.equal(adminOrders.status, 403);
  });

  it("creates one reusable checkout order for a paid course", async () => {
    const first = await request
      .post("/api/payments/checkout")
      .set(auth(studentToken))
      .send({ courseId: paidCourseId });
    assert.equal(first.status, 200, first.body.message);
    assert.equal(first.body.data.requiresPayment, true);
    assert.equal(first.body.data.order.amount, 449.1);
    orderId = first.body.data.order.orderId;
    assert.equal(first.body.data.config.orderId, orderId);
    assert.ok(
      decodeURIComponent(first.body.data.config.qrValue).includes(`tn=${orderId}`),
      "the QR must prefill the order number as the payment reference"
    );

    const second = await request
      .post("/api/payments/checkout")
      .set(auth(studentToken))
      .send({ courseId: paidCourseId });
    assert.equal(second.status, 200);
    assert.equal(second.body.data.order.orderId, orderId);

    const freeCheckout = await request
      .post("/api/payments/checkout")
      .set(auth(studentToken))
      .send({ courseId: freeCourseId });
    assert.equal(freeCheckout.status, 200);
    assert.equal(freeCheckout.body.data.requiresPayment, false);
  });

  it("accepts only the order owner's screenshot and validates uploads", async () => {
    const stranger = await request
      .post(`/api/payments/${orderId}/evidence`)
      .set(auth(otherStudentToken))
      .attach("screenshot", pngBuffer, {
        filename: "proof.png",
        contentType: "image/png",
      });
    assert.equal(stranger.status, 403, JSON.stringify(stranger.body));

    const missing = await request
      .post(`/api/payments/${orderId}/evidence`)
      .set(auth(studentToken))
      .send({ transactionRef: "UPI123456" });
    assert.equal(missing.status, 400);

    const wrongType = await request
      .post(`/api/payments/${orderId}/evidence`)
      .set(auth(studentToken))
      .attach("screenshot", Buffer.from("hello"), {
        filename: "proof.txt",
        contentType: "text/plain",
      });
    assert.equal(wrongType.status, 400);

    const wrongReference = await request
      .post(`/api/payments/${orderId}/evidence`)
      .set(auth(studentToken))
      .field("transactionRef", "NOT-THE-ORDER")
      .attach("screenshot", pngBuffer, {
        filename: "proof.png",
        contentType: "image/png",
      });
    assert.equal(wrongReference.status, 400);
    assert.match(wrongReference.body.message, /order number/i);

    const submitted = await request
      .post(`/api/payments/${orderId}/evidence`)
      .set(auth(studentToken))
      .field("transactionRef", orderId)
      .field("note", "Paid via UPI")
      .attach("screenshot", pngBuffer, {
        filename: "proof.png",
        contentType: "image/png",
      });
    assert.equal(submitted.status, 200, submitted.body.message);
    assert.equal(submitted.body.data.payment.status, "submitted");
  });

  it("lets only admins review, and rejected payments do not enroll anyone", async () => {
    const list = await request.get("/api/admin/payments").set(auth(adminToken));
    assert.equal(list.status, 200, JSON.stringify(list.body));
    assert.ok(list.body.data.payments.some((item) => item.orderId === orderId));
    assert.equal(list.body.data.payments[0].learnerEmail, "student@tests.growgar.local");

    const studentReview = await request
      .put(`/api/admin/payments/${orderId}/review`)
      .set(auth(studentToken))
      .send({ decision: "approve" });
    assert.equal(studentReview.status, 403);

    const rejected = await request
      .put(`/api/admin/payments/${orderId}/review`)
      .set(auth(adminToken))
      .send({ decision: "reject", note: "Screenshot was unreadable." });
    assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
    assert.equal(rejected.body.data.payment.status, "rejected");

    const enrollment = await request
      .get("/api/user/enrolled-courses")
      .set(auth(studentToken));
    assert.equal(
      enrollment.body.data.enrolledCourses.some(
        (course) => String(course._id) === paidCourseId
      ),
      false
    );
  });

  it("activates enrollment only after an admin approves the resubmitted proof", async () => {
    const resubmit = await request
      .post(`/api/payments/${orderId}/evidence`)
      .set(auth(studentToken))
      .field("transactionRef", orderId)
      .attach("screenshot", pngBuffer, {
        filename: "proof-2.png",
        contentType: "image/png",
      });
    assert.equal(resubmit.status, 200, JSON.stringify(resubmit.body));
    assert.equal(resubmit.body.data.payment.status, "submitted");

    const approved = await request
      .put(`/api/admin/payments/${orderId}/review`)
      .set(auth(adminToken))
      .send({ decision: "approve", note: "Verified." });
    assert.equal(approved.status, 200, approved.body.message);
    assert.equal(approved.body.data.payment.status, "approved");

    const enrolled = await request
      .get("/api/user/enrolled-courses")
      .set(auth(studentToken));
    assert.equal(
      enrolled.body.data.enrolledCourses.some(
        (course) => String(course._id) === paidCourseId
      ),
      true
    );

    const retry = await request
      .put(`/api/admin/payments/${orderId}/review`)
      .set(auth(adminToken))
      .send({ decision: "approve" });
    assert.equal(retry.status, 200);
    assert.equal(retry.body.data.alreadyReviewed, true);

    const newCheckout = await request
      .post("/api/payments/checkout")
      .set(auth(studentToken))
      .send({ courseId: paidCourseId });
    assert.equal(newCheckout.status, 200);
    assert.equal(newCheckout.body.data.alreadyEnrolled, true);
  });

  it("keeps payment review and revenue data away from educators", async () => {
    const sales = await request.get("/api/educator/sales").set(auth(educatorToken));
    assert.equal(sales.status, 404, "educators must not have a payment sales feed");

    const adminQueue = await request
      .get("/api/admin/payments")
      .set(auth(educatorToken));
    assert.equal(adminQueue.status, 403);

    const ownPayments = await request
      .get("/api/payments/my?limit=100")
      .set(auth(educatorToken));
    assert.equal(ownPayments.status, 403);

    const adminQueueAllowed = await request
      .get("/api/admin/payments")
      .set(auth(adminToken));
    assert.equal(adminQueueAllowed.status, 200);
    assert.ok(adminQueueAllowed.body.data.payments.some((item) => item.orderId === orderId));
  });

  it("unlocks each lesson only after the previous lesson quiz is passed", async () => {
    const courseId = await createCourse(
      educatorToken,
      "Gated Course",
      0,
      0,
      {},
      [makeLecture("gate-1", "Gate 1", 1), makeLecture("gate-2", "Gate 2", 2)]
    );

    const enrolled = await request
      .post("/api/user/enroll")
      .set(auth(otherStudentToken))
      .send({ courseId });
    assert.equal(enrolled.status, 200, enrolled.body.message);

    const early = await request
      .post("/api/user/update-course-progress")
      .set(auth(otherStudentToken))
      .send({ courseId, lectureId: "gate-2" });
    assert.equal(early.status, 403);

    const quizBeforeWatch = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(otherStudentToken))
      .send({ courseId, lectureId: "gate-1", answers: [0] });
    assert.equal(quizBeforeWatch.status, 403);

    const watched = await request
      .post("/api/user/update-course-progress")
      .set(auth(otherStudentToken))
      .send({ courseId, lectureId: "gate-1" });
    assert.equal(watched.status, 200);
    assert.equal(watched.body.data.requiresQuiz, true);

    const failed = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(otherStudentToken))
      .send({ courseId, lectureId: "gate-1", answers: [1] });
    assert.equal(failed.status, 200, JSON.stringify(failed.body));
    assert.equal(failed.body.data.passed, false);

    const stillLocked = await request
      .post("/api/user/update-course-progress")
      .set(auth(otherStudentToken))
      .send({ courseId, lectureId: "gate-2" });
    assert.equal(stillLocked.status, 403);

    const passed = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(otherStudentToken))
      .send({ courseId, lectureId: "gate-1", answers: [0] });
    assert.equal(passed.status, 200);
    assert.equal(passed.body.data.passed, true);
    assert.equal(passed.body.data.certificateId, null);

    const unlocked = await request
      .post("/api/user/update-course-progress")
      .set(auth(otherStudentToken))
      .send({ courseId, lectureId: "gate-2" });
    assert.equal(unlocked.status, 200, unlocked.body.message);
  });

  it("issues and verifies a certificate after explicit course completion", async () => {
    const progress = await request
      .post("/api/user/update-course-progress")
      .set(auth(studentToken))
      .send({ courseId: paidCourseId, lectureId: "lecture-1" });
    assert.equal(progress.status, 200, JSON.stringify(progress.body));
    assert.equal(progress.body.data.requiresQuiz, true);
    assert.equal(progress.body.data.progressPercent, 0);

    const missed = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(studentToken))
      .send({ courseId: paidCourseId, lectureId: "lecture-1", answers: [1] });
    assert.equal(missed.status, 200, JSON.stringify(missed.body));
    assert.equal(missed.body.data.passed, false);
    assert.equal(missed.body.data.certificateId, null);

    const quiz = await request
      .post("/api/user/submit-lesson-quiz")
      .set(auth(studentToken))
      .send({ courseId: paidCourseId, lectureId: "lecture-1", answers: [0] });
    assert.equal(quiz.status, 200, JSON.stringify(quiz.body));
    assert.equal(quiz.body.data.passed, true);
    assert.equal(quiz.body.data.progressPercent, 100);
    assert.equal(quiz.body.data.certificateId, null);

    const completion = await request
      .post("/api/user/complete-course")
      .set(auth(studentToken))
      .send({ courseId: paidCourseId });
    assert.equal(completion.status, 200, JSON.stringify(completion.body));
    assert.match(completion.body.data.certificateId, /^\d{6}$/);

    const verification = await request.get(
      `/api/certificates/verify/${completion.body.data.certificateId}`
    );
    assert.equal(verification.status, 200);
    assert.equal(verification.body.data.valid, true);
    assert.match(verification.body.data.certificate.displayId, /^\d{6}$/);
  });

  it("accepts instructor as an alias and keeps role changes admin-only", async () => {
    const instructorToken = await signup(
      "Alias Instructor",
      "alias-instructor@tests.growgar.local",
      "instructor"
    );
    const profile = await request
      .get("/api/user/profile")
      .set(auth(instructorToken));
    assert.equal(profile.body.data.user.role, "educator");

    const students = await request
      .get("/api/admin/users")
      .set(auth(adminToken));
    const target = students.body.data.users.find(
      (user) => user.email === "alias-instructor@tests.growgar.local"
    );
    assert.ok(target);

    const demote = await request
      .put(`/api/admin/users/${target._id}/role`)
      .set(auth(adminToken))
      .send({ role: "student" });
    assert.equal(demote.status, 200);

    const selfPromote = await request
      .put(`/api/admin/users/${target._id}/role`)
      .set(auth(instructorToken))
      .send({ role: "instructor" });
    assert.equal(selfPromote.status, 403);
  });

  it("supports password reset, profile updates and account activation", async () => {
    const email = "lifecycle@tests.growgar.local";
    const token = await signup("Lifecycle Learner", email, "student");

    const forgot = await request
      .post("/api/auth/forgot-password")
      .send({ email });
    assert.equal(forgot.status, 200);
    assert.match(forgot.body.data.resetToken, /^[a-f0-9]{48}$/);

    const invalidReset = await request.post("/api/auth/reset-password").send({
      token: "not-a-token",
      password: "Changed@123",
    });
    assert.equal(invalidReset.status, 400);

    const reset = await request.post("/api/auth/reset-password").send({
      token: forgot.body.data.resetToken,
      password: "Changed@123",
    });
    assert.equal(reset.status, 200);

    const oldSignIn = await request
      .post("/api/auth/signin")
      .send({ email, password: "Test@123" });
    assert.equal(oldSignIn.status, 401);
    const newSignIn = await request
      .post("/api/auth/signin")
      .send({ email, password: "Changed@123" });
    assert.equal(newSignIn.status, 200);

    const updated = await request
      .put("/api/user/profile")
      .set(auth(token))
      .field("name", "Renamed Learner")
      .field("bio", "I build learning tools.")
      .attach("image", pngBuffer, {
        filename: "avatar.png",
        contentType: "image/png",
      });
    assert.equal(updated.status, 200, updated.body.message);
    assert.equal(updated.body.data.user.name, "Renamed Learner");
    assert.equal(updated.body.data.user.bio, "I build learning tools.");
    assert.ok(updated.body.data.user.imageUrl);

    const longBio = await request
      .put("/api/user/profile")
      .set(auth(token))
      .send({ bio: "x".repeat(501) });
    assert.equal(longBio.status, 400);

    const changed = await request.post("/api/user/change-password").set(auth(token)).send({
      currentPassword: "Changed@123",
      newPassword: "Final@123",
    });
    assert.equal(changed.status, 200);

    const users = await request
      .get("/api/admin/users?search=lifecycle")
      .set(auth(adminToken));
    const user = users.body.data.users[0];
    assert.ok(user);
    assert.equal(user.isActive, true);

    const deactivate = await request
      .put(`/api/admin/users/${user._id}/status`)
      .set(auth(adminToken))
      .send({ isActive: false });
    assert.equal(deactivate.status, 200);

    const blocked = await request.get("/api/user/profile").set(auth(token));
    assert.equal(blocked.status, 401);
    const blockedSignIn = await request
      .post("/api/auth/signin")
      .send({ email, password: "Final@123" });
    assert.equal(blockedSignIn.status, 403);

    const reactivate = await request
      .put(`/api/admin/users/${user._id}/status`)
      .set(auth(adminToken))
      .send({ isActive: true });
    assert.equal(reactivate.status, 200);
  });

  it("filters, sorts and paginates the public catalog", async () => {
    const courseId = await createCourse(
      educatorToken,
      "Design Basics",
      0,
      0,
      {
        courseSubtitle: "A practical introduction",
        category: "Design",
        level: "intermediate",
        language: "English",
        tags: ["ux", "fundamentals"],
        objectives: ["Understand layout"],
        requirements: ["A browser"],
      }
    );

    const filtered = await request.get(
      "/api/courses/all?search=Design&category=Design&level=intermediate&price=free&sort=newest&page=1&limit=1"
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.data.courses.length, 1);
    assert.equal(filtered.body.data.pagination.limit, 1);
    assert.ok(filtered.body.data.pagination.total >= 1);
    assert.equal(filtered.body.data.courses[0].category, "Design");
    assert.equal(filtered.body.data.courses[0].courseSubtitle, "A practical introduction");

    const paidOnly = await request.get("/api/courses/all?price=paid&limit=50");
    assert.ok(paidOnly.body.data.courses.length > 0);
    assert.ok(
      paidOnly.body.data.courses.every((course) => course.isFree === false)
    );

    const draft = await createCourse(
      educatorToken,
      "Hidden Draft",
      0,
      0,
      { status: "draft", visibility: "public" }
    );
    const draftCatalog = await request.get("/api/courses/all?search=Hidden%20Draft");
    assert.equal(draftCatalog.body.data.courses.length, 0);
    const draftDetail = await request.get(`/api/courses/${draft}`);
    assert.equal(draftDetail.status, 404);
    const ownerDetail = await request
      .get(`/api/courses/${draft}`)
      .set(auth(educatorToken));
    assert.equal(ownerDetail.status, 200);
    const adminDetail = await request
      .get(`/api/courses/${draft}`)
      .set(auth(adminToken));
    assert.equal(adminDetail.status, 200);

    const facets = await request.get("/api/courses/facets");
    assert.equal(facets.status, 200);
    assert.ok(facets.body.data.categories.includes("Design"));
    assert.ok(facets.body.data.instructors.length > 0);
    assert.ok(courseId);
  });

  it("keeps live-session host credentials out of learner payloads", async () => {
    const liveCourseId = await createCourse(
      educatorToken,
      "Live Session Privacy Course",
      0
    );
    await Course.findByIdAndUpdate(liveCourseId, {
      $set: {
        liveSessions: [
          {
            sessionId: "session-1",
            sessionOrder: 1,
            title: "Live walkthrough",
            startsAt: new Date().toISOString(),
            durationMinutes: 60,
            provider: "zoom",
            meetingId: "meeting-1",
            joinUrl: "https://meet.example.com/live",
            hostUrl: "https://host.example.com/start",
            passcode: "secret-passcode",
          },
          {
            sessionId: "session-2",
            sessionOrder: 2,
            title: "Google Meet Q&A",
            startsAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            durationMinutes: 30,
            provider: "google_meet",
            meetingId: "event-123",
            joinUrl: "https://meet.google.com/abc-defg-hij",
            hostUrl: "https://calendar.google.com/event?eid=event-123",
            passcode: "",
          },
        ],
      },
    });

    const publicDetail = await request.get(`/api/courses/${liveCourseId}`);
    assert.equal(publicDetail.status, 200);
    const [publicZoom, publicMeet] =
      publicDetail.body.data.course.liveSessions;
    assert.equal(publicZoom.hasJoinLink, true);
    assert.equal(publicZoom.joinUrl, undefined);
    assert.equal(publicZoom.hostUrl, undefined);
    assert.equal(publicZoom.passcode, undefined);
    assert.equal(publicMeet.hasJoinLink, true);
    assert.equal(publicMeet.joinUrl, undefined);
    assert.equal(publicMeet.hostUrl, undefined);

    const enrolled = await request
      .post("/api/user/enroll")
      .set(auth(studentToken))
      .send({ courseId: liveCourseId });
    assert.equal(enrolled.status, 200);

    const library = await request
      .get("/api/user/enrolled-courses")
      .set(auth(studentToken));
    const enrolledCourse = library.body.data.enrolledCourses.find(
      (course) => String(course._id) === liveCourseId
    );
    const [learnerZoom, learnerMeet] = enrolledCourse.liveSessions;
    assert.equal(learnerZoom.joinUrl, "https://meet.example.com/live");
    assert.equal(learnerZoom.hostUrl, undefined);
    assert.equal(learnerZoom.passcode, undefined);
    assert.equal(learnerMeet.joinUrl, "https://meet.google.com/abc-defg-hij");
    assert.equal(learnerMeet.hostUrl, undefined);
    assert.equal(learnerMeet.passcode, undefined);

    const ownerCourses = await request
      .get("/api/educator/courses")
      .set(auth(educatorToken));
    const ownerCourse = ownerCourses.body.data.courses.find(
      (course) => String(course._id) === liveCourseId
    );
    assert.equal(ownerCourse.liveSessions[0].hostUrl, "https://host.example.com/start");
    assert.equal(
      ownerCourse.liveSessions[1].hostUrl,
      "https://calendar.google.com/event?eid=event-123"
    );
  });

  it("schedules a Google Meet session through the educator API", async () => {
    const courseId = await createCourse(
      educatorToken,
      "Google Meet Scheduling Course",
      0
    );

    const response = await request
      .post(`/api/educator/courses/${courseId}/sessions`)
      .set(auth(educatorToken))
      .send({
        title: "Meet intro",
        startsAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        durationMinutes: 30,
        provider: "google_meet",
        meetingId: "event-123",
        joinUrl: "https://meet.google.com/abc-defg-hij",
      });

    assert.equal(response.status, 201, response.body.message);
    const course = response.body.data.course;
    assert.equal(course.classMode, "online");
    assert.equal(course.liveSessions.length, 1);
    assert.equal(course.liveSessions[0].provider, "google_meet");
    assert.equal(
      course.liveSessions[0].joinUrl,
      "https://meet.google.com/abc-defg-hij"
    );
  });

  it("gives the student dashboard and lesson access endpoints real data", async () => {
    const dashboard = await request
      .get("/api/user/dashboard")
      .set(auth(studentToken));
    assert.equal(dashboard.status, 200);
    assert.ok(dashboard.body.data.summary.enrolledCourses >= 1);
    assert.ok(Array.isArray(dashboard.body.data.continueLearning));
    assert.ok(Array.isArray(dashboard.body.data.recentlyAccessed));

    const protectedLesson = await request
      .post("/api/user/lesson-access")
      .set(auth(otherStudentToken))
      .send({ courseId: freeCourseId, lectureId: "lecture-1" });
    assert.equal(protectedLesson.status, 200);
    assert.equal(protectedLesson.body.data.allowed, false);
    assert.equal(protectedLesson.body.data.lectureUrl, "");

    const previewCourseId = await createCourse(
      educatorToken,
      "Preview Lesson Course",
      0,
      0,
      {},
      [
        {
          ...makeLecture("preview-1", "Free Preview"),
          isPreviewFree: true,
        },
      ]
    );
    const preview = await request
      .post("/api/user/lesson-access")
      .set(auth(otherStudentToken))
      .send({ courseId: previewCourseId, lectureId: "preview-1" });
    assert.equal(preview.status, 200);
    assert.equal(preview.body.data.allowed, true);
    assert.ok(preview.body.data.lectureUrl);
  });

  it("adds course overview counts and recent activity for admins", async () => {
    const overview = await request
      .get("/api/admin/overview")
      .set(auth(adminToken));
    assert.equal(overview.status, 200);
    assert.ok("publishedCourses" in overview.body.data);
    assert.ok("draftCourses" in overview.body.data);
    assert.ok(Array.isArray(overview.body.data.recentActivities));
    assert.equal(overview.body.data.usersByRole.instructor, overview.body.data.usersByRole.educator);
  });
});
