import crypto from "node:crypto";
import Course from "../models/Course.js";
import User from "../models/User.js";
import { ensureDb } from "../configs/mongodb.js";
import { notifyMany } from "../utils/notifications.js";
import {
  createZoomMeeting,
  isZoomConfigured,
} from "../services/zoomService.js";
import {
  createGoogleMeetEvent,
  isGoogleMeetConfigured,
} from "../services/googleMeetService.js";
import { canManageCourse } from "../utils/access.js";
import {
  categoryForCourse,
  courseModeForCategory,
  normalizeCourseCategory,
  normalizeCourseMode as normalizeCourseModeValue,
} from "../utils/courseCategories.js";

const newId = () => crypto.randomBytes(8).toString("hex");
const MEETING_PROVIDERS = ["zoom", "google_meet", "offline", "manual"];

const cleanText = (value) => String(value ?? "").trim();

const SAFE_URL_PROTOCOLS = ["http:", "https:"];
const isSafeUrl = (value) => {
  if (!value) return true;
  try {
    return SAFE_URL_PROTOCOLS.includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

/**
 * Hide meeting credentials from payloads.
 * - public: schedule only
 * - learner: schedule plus the join link for enrolled students
 * - host: owner/admin view, including host URL and passcode
 * `true`/`false` are accepted for older callers as learner/public.
 */
export const sanitizeLiveSessions = (sessions = [], access = "public") => {
  const mode =
    access === true
      ? "learner"
      : access === false || access == null
        ? "public"
        : access;

  return (Array.isArray(sessions) ? sessions : []).map((session) => {
    const safe = {
      sessionId: session.sessionId,
      title: session.title,
      startsAt: session.startsAt,
      durationMinutes: session.durationMinutes,
      timezone: session.timezone || "UTC",
      host: session.host || "",
      description: session.description || "",
      provider: session.provider || "manual",
      venue: session.venue || "",
      sessionOrder: session.sessionOrder || 1,
      startedAt: session.startedAt || null,
      hasJoinLink: Boolean(session.joinUrl),
    };
    if (mode !== "learner" && mode !== "host") return safe;

    const learnerView = {
      ...safe,
      meetingId: session.meetingId || "",
      joinUrl: session.joinUrl || "",
    };
    if (mode === "learner") return learnerView;
    return {
      ...learnerView,
      hostUrl: session.hostUrl || "",
      passcode: session.passcode || "",
    };
  });
};

export const normalizeClassMode = (mode, fallback = "recorded") =>
  normalizeCourseCategory(mode, fallback);

export const normalizeCourseMode = (mode, fallback = "online") =>
  normalizeCourseModeValue(mode, fallback);

export const normalizeLiveSessions = (sessions) => {
  const list = Array.isArray(sessions) ? sessions : [];
  const normalized = [];

  for (const [index, session] of list.entries()) {
    const title = cleanText(session?.title);
    const startsAt = new Date(session?.startsAt);
    const durationMinutes = Number(session?.durationMinutes);

    if (!title || Number.isNaN(startsAt.getTime()) || !(durationMinutes > 0)) {
      return {
        valid: false,
        message: `Session ${index + 1} needs a title, a valid date and a duration above zero.`,
      };
    }

    const requestedProvider = session?.provider;
    const provider = MEETING_PROVIDERS.includes(requestedProvider)
      ? requestedProvider
      : "manual";
    const hasMeeting = provider === "zoom" || provider === "google_meet";
    const joinUrl = provider === "offline" ? "" : cleanText(session?.joinUrl);
    const hostUrl = hasMeeting ? cleanText(session?.hostUrl) : "";
    if (!isSafeUrl(joinUrl) || !isSafeUrl(hostUrl)) {
      return {
        valid: false,
        message: `Session ${index + 1} has an invalid meeting link. Use an http(s) URL.`,
      };
    }
    normalized.push({
      sessionId: cleanText(session?.sessionId) || newId(),
      title,
      startsAt: startsAt.toISOString(),
      durationMinutes: Math.round(durationMinutes),
      timezone: cleanText(session?.timezone) || "UTC",
      host: cleanText(session?.host),
      description: cleanText(session?.description),
      provider,
      meetingId: hasMeeting ? cleanText(session?.meetingId) : "",
      joinUrl,
      hostUrl,
      passcode: hasMeeting ? cleanText(session?.passcode) : "",
      venue: cleanText(session?.venue),
      sessionOrder: Number(session?.sessionOrder) || index + 1,
    });
  }

  normalized.sort(
    (a, b) => new Date(a.startsAt) - new Date(b.startsAt)
  );
  normalized.forEach((session, index) => {
    session.sessionOrder = index + 1;
  });

  return { valid: true, sessions: normalized };
};

const loadManageableCourse = async (req, res) => {
  const user = await req.auth();
  const course = await Course.findById(req.params.id);
  if (!course) {
    res.status(404).json({ success: false, message: "Course not found" });
    return null;
  }
  if (!canManageCourse(user, course)) {
    res
      .status(403)
      .json({ success: false, message: "You do not manage this course" });
    return null;
  }
  return course;
};

const respondCourse = (res, course, message, status = 200, extra = {}) =>
  res.status(status).json({
    status: "success",
    success: true,
    message,
    data: { course, ...extra },
  });

// When an instructor starts an online class, enrolled learners need the
// meeting link in their notification inbox, not only on the course page.
// Notification errors are swallowed by notifyMany so scheduling still works.
export const notifyGoogleMeetSession = async (course, session) => {
  if (!session || session.provider !== "google_meet" || !session.joinUrl) {
    return 0;
  }
  try {
    const recipients = [
      ...new Set([
        ...(course.enrolledStudents || []).map(String),
        ...(
          await User.find({ enrolledCourses: String(course._id) }).select("_id")
        ).map((user) => String(user._id)),
      ]),
    ];
    if (!recipients.length) return 0;

    const startsAt = new Date(session.startsAt).toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    });
    await notifyMany(recipients, {
      type: "live-session",
      title: "Live class scheduled",
      message: `${course.courseTitle}: ${session.title} on ${startsAt}. Join on Google Meet: ${session.joinUrl}`,
      data: {
        courseId: String(course._id),
        sessionId: String(session.sessionId),
        provider: "google_meet",
        joinUrl: String(session.joinUrl),
        startsAt: session.startsAt,
        title: String(session.title),
      },
    });
    return recipients.length;
  } catch (error) {
    console.error("Live session notification error:", error?.message || error);
    return 0;
  }
};

export const createZoomMeetingHandler = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    if (!isZoomConfigured()) {
      return res.status(503).json({
        success: false,
        message:
          "Zoom is not configured on this server. Enter the meeting link manually instead.",
      });
    }

    const meeting = await createZoomMeeting(req.body || {});
    return res.status(201).json({
      status: "success",
      success: true,
      message: "Zoom meeting created",
      data: { meeting },
    });
  } catch (error) {
    return res.status(502).json({
      success: false,
      message: error.message || "Could not create Zoom meeting",
    });
  }
};

export const createGoogleMeetHandler = async (req, res) => {
  try {
    if (!isGoogleMeetConfigured()) {
      return res.status(503).json({
        success: false,
        message:
          "Google Meet is not configured on this server. Paste a Meet link manually instead.",
      });
    }

    const meeting = await createGoogleMeetEvent(req.body || {});
    return res.status(201).json({
      status: "success",
      success: true,
      message: "Google Meet created",
      data: { meeting },
    });
  } catch (error) {
    return res.status(502).json({
      success: false,
      message: error.message || "Could not create Google Meet",
    });
  }
};

export const addLiveSession = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await loadManageableCourse(req, res);
    if (!course) return;

    // Scheduling a session turns a recorded course into an online one; an
    // offline course keeps its in-person provider.
    const category = categoryForCourse(course);
    const payload = { ...(req.body || {}) };
    if (category === "offline") payload.provider = "offline";
    else if (payload.provider === "offline") payload.provider = "manual";
    const result = normalizeLiveSessions([payload]);
    if (!result.valid) {
      return res.status(400).json({ success: false, message: result.message });
    }

    course.liveSessions = normalizeLiveSessions([
      ...(course.liveSessions || []),
      result.sessions[0],
    ]).sessions;
    if (category !== "offline") course.classMode = "online";
    course.courseMode = courseModeForCategory(category);
    await course.save();

    return respondCourse(res, course, "Live session added", 201);
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateLiveSession = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await loadManageableCourse(req, res);
    if (!course) return;

    const existing = (course.liveSessions || []).find(
      (session) => String(session.sessionId) === String(req.params.sessionId)
    );
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "Live session not found" });
    }

    const plain = typeof existing.toObject === "function" ? existing.toObject() : existing;
    const merged = { ...plain, ...(req.body || {}) };
    const result = normalizeLiveSessions([merged]);
    if (!result.valid) {
      return res.status(400).json({ success: false, message: result.message });
    }
    result.sessions[0].startedAt = existing.startedAt || null;

    course.liveSessions = normalizeLiveSessions([
      ...(course.liveSessions || []).filter(
        (session) => String(session.sessionId) !== String(req.params.sessionId)
      ),
      result.sessions[0],
    ]).sessions;
    await course.save();

    return respondCourse(res, course, "Live session updated");
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const startLiveSession = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await loadManageableCourse(req, res);
    if (!course) return;

    const session = (course.liveSessions || []).find(
      (item) => String(item.sessionId) === String(req.params.sessionId)
    );
    if (!session) {
      return res.status(404).json({ success: false, message: "Live session not found" });
    }
    if (session.provider !== "google_meet" || !session.joinUrl) {
      return res.status(400).json({
        success: false,
        message: "Add a Google Meet link before starting this session.",
      });
    }
    if (session.startedAt) {
      return respondCourse(res, course, "Session already started", 200, { notifiedLearners: 0 });
    }

    session.startedAt = new Date();
    await course.save();
    const notifiedLearners = await notifyGoogleMeetSession(course, session);
    return respondCourse(
      res,
      course,
      `Session started and notification sent to ${notifiedLearners} learner(s)`,
      200,
      { notifiedLearners }
    );
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteLiveSession = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await loadManageableCourse(req, res);
    if (!course) return;

    const before = course.liveSessions?.length || 0;
    course.liveSessions = (course.liveSessions || []).filter(
      (session) => String(session.sessionId) !== String(req.params.sessionId)
    );
    if (course.liveSessions.length === before) {
      return res
        .status(404)
        .json({ success: false, message: "Live session not found" });
    }
    await course.save();
    return respondCourse(res, course, "Live session removed");
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
