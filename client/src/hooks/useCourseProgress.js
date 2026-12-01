import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";

import { useAuth } from "../context/AuthContext";

// All learning flow endpoints use the shared AuthContext request helper. The
// fallback keeps older callers (that pass backendUrl/getToken explicitly)
// working when the helper is not available in a test harness.
const unwrap = (data) => {
  if (data?.success === false || (data?.status && data.status !== "success")) {
    throw new Error(data?.message || "Request failed. Please try again.");
  }
  return data;
};

const messageOf = (error) =>
  error?.response?.data?.message || error?.message || "Something went wrong";

const mergeLessonProgress = (previous, incoming) => {
  if (!previous) return incoming || null;
  if (!incoming) return previous;

  const byId = new Map(
    (previous.lessonProgress || []).map((entry) => [String(entry.lectureId), entry])
  );
  (incoming.lessonProgress || []).forEach((entry) => {
    const key = String(entry.lectureId);
    byId.set(key, { ...(byId.get(key) || {}), ...entry });
  });

  return {
    ...previous,
    ...incoming,
    lessonProgress: [...byId.values()],
    lectureCompleted: incoming.lectureCompleted
      ? [...new Set([...(previous.lectureCompleted || []), ...incoming.lectureCompleted])]
      : previous.lectureCompleted,
  };
};

export const useCourseProgress = (courseId, backendUrl, getToken) => {
  const { apiRequest } = useAuth();

  // One server payload is the only source of truth: the summary and the
  // per-lesson view are derived from it instead of being stored twice.
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setProgress(null);
    setError(null);
  }, [courseId]);

  const request = useCallback(
    async (path, config = {}) => {
      if (apiRequest) return unwrap(await apiRequest(path, config));

      const token = await getToken?.();
      const { data } = await axios({
        url: `${backendUrl || ""}${path}`,
        ...config,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(config.headers || {}),
        },
      });
      return unwrap(data);
    },
    [apiRequest, backendUrl, getToken]
  );

  const courseProgress = useMemo(() => progress?.progressData || null, [progress]);
  const progressSummary = useMemo(
    () =>
      progress
        ? {
            totalLectures: Number(progress.totalLectures) || 0,
            completedLectures: Number(progress.completedLectures) || 0,
            progressPercent: Number(progress.progressPercent) || 0,
            completed: Boolean(progress.progressData?.completed),
            eligibleForCompletion: Boolean(
              progress.completionReadiness?.eligible ||
                progress.progressData?.eligibleForCompletion
            ),
            completionReadiness: progress.completionReadiness || null,
            certificateId: progress.progressData?.certificateId || null,
          }
        : null,
    [progress]
  );

  const applyProgressPercent = useCallback((percent) => {
    if (!Number.isFinite(Number(percent))) return;
    setProgress((previous) =>
      previous
        ? { ...previous, progressPercent: Number(percent) }
        : {
            progressData: null,
            totalLectures: 0,
            completedLectures: 0,
            progressPercent: Number(percent),
          }
    );
  }, []);

  const loadProgress = useCallback(
    async ({ silent = false } = {}) => {
      if (!courseId) return null;
      if (!silent) {
        setLoading(true);
        setError(null);
      }

      try {
        const response = await request(`/api/user/get-course-progress`, {
          method: "post",
          data: { courseId },
        });
        const payload = response?.data;
        if (!payload) throw new Error("Progress response was empty");
        setProgress({
          progressData: payload.progressData || null,
          totalLectures: Number(payload.totalLectures) || 0,
          completedLectures: Number(payload.completedLectures) || 0,
          progressPercent: Number(payload.progressPercent) || 0,
          completionReadiness: payload.completionReadiness || null,
        });
        return payload;
      } catch (loadError) {
        if (!silent) setError(messageOf(loadError));
        console.warn("Failed to fetch progress:", messageOf(loadError));
        return null;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [courseId, request]
  );

  const fetchProgress = useCallback(() => loadProgress(), [loadProgress]);

  const getLessonAccess = useCallback(
    async (lectureId) => {
      if (!courseId || !lectureId) return null;
      const response = await request(`/api/user/lesson-access`, {
        method: "post",
        data: { courseId, lectureId },
      });
      return response?.data || null;
    },
    [courseId, request]
  );

  // Lightweight playback checkpoint. Errors stay in the console so a flaky
  // connection never interrupts the video or raises a toast every 10 seconds.
  const savePosition = useCallback(
    async (lectureId, options = {}) => {
      const payload =
        lectureId && typeof lectureId === "object"
          ? lectureId
          : { ...options, lectureId };
      if (!courseId || !payload.lectureId) return null;

      try {
        const response = await request(`/api/user/save-video-position`, {
          method: "post",
          data: {
            courseId,
            lectureId: payload.lectureId,
            positionSeconds: payload.positionSeconds || 0,
            durationSeconds: payload.durationSeconds || 0,
          },
        });
        const entry = response?.data?.lessonProgress;
        if (entry) {
          setProgress((previous) =>
            previous
              ? {
                  ...previous,
                  progressData: mergeLessonProgress(previous.progressData, {
                    lessonProgress: [entry],
                    lastAccessedLessonId: String(payload.lectureId),
                  }),
                }
              : previous
          );
        }
        return entry || null;
      } catch (saveError) {
        console.warn("Failed to save video position:", messageOf(saveError));
        return null;
      }
    },
    [courseId, request]
  );

  const markLectureCompleted = useCallback(
    async (lectureId, playback = {}) => {
      if (!courseId || !lectureId) return null;
      try {
        const body = { courseId, lectureId };
        if (playback.positionSeconds !== undefined) {
          body.positionSeconds = playback.positionSeconds;
        }
        if (playback.durationSeconds !== undefined) {
          body.durationSeconds = playback.durationSeconds;
        }
        if (playback.percentWatched !== undefined) {
          body.percentWatched = playback.percentWatched;
        }

        const response = await request(`/api/user/update-course-progress`, {
          method: "post",
          data: body,
        });
        const result = response?.data;
        toast.success(response?.message || "Lesson marked as completed");
        applyProgressPercent(result?.progressPercent);
        // The server is authoritative for unlocked lessons and the certificate.
        await loadProgress({ silent: true });
        return result || null;
      } catch (completeError) {
        const message = messageOf(completeError);
        setError(message);
        toast.error(message);
        return null;
      }
    },
    [applyProgressPercent, courseId, loadProgress, request]
  );

  const submitLessonQuiz = useCallback(
    async (lectureId, answers, options = {}) => {
      if (!courseId || !lectureId) return null;
      try {
        const durationSeconds =
          typeof options === "number" ? options : options?.durationSeconds;
        const response = await request(`/api/user/submit-lesson-quiz`, {
          method: "post",
          data: {
            courseId,
            lectureId,
            answers,
            durationSeconds: durationSeconds || 0,
          },
        });
        const result = response?.data;
        toast.success(response?.message || "Quiz submitted");
        applyProgressPercent(result?.progressPercent);
        await loadProgress({ silent: true });
        return result || null;
      } catch (quizError) {
        const message = messageOf(quizError);
        toast.error(message);
        return null;
      }
    },
    [applyProgressPercent, courseId, loadProgress, request]
  );

  // Finishing a course is a separate learner action. The server refuses until
  // every lesson has been watched and every lesson quiz has been passed.
  const completeCourse = useCallback(async () => {
    if (!courseId) return null;
    try {
      const response = await request(`/api/user/complete-course`, {
        method: "post",
        data: { courseId },
      });
      toast.success(response?.message || "Course marked as complete");
      await loadProgress({ silent: true });
      return response?.data || null;
    } catch (completeError) {
      const message = messageOf(completeError);
      setError(message);
      toast.error(message);
      return null;
    }
  }, [courseId, loadProgress, request]);

  const fetchQuizHistory = useCallback(
    async (lectureId) => {
      if (!courseId) return [];
      const query = new URLSearchParams({ courseId: String(courseId) });
      if (lectureId) query.set("lectureId", String(lectureId));
      try {
        const response = await request(`/api/user/quiz-history?${query}`, {
          method: "get",
        });
        return response?.data?.attempts || [];
      } catch (historyError) {
        console.warn("Failed to load quiz history:", messageOf(historyError));
        return [];
      }
    },
    [courseId, request]
  );

  return {
    courseProgress,
    progressSummary,
    loading,
    error,
    loaded: Boolean(progress),
    fetchProgress,
    refreshProgress: fetchProgress,
    getLessonAccess,
    savePosition,
    saveVideoPosition: savePosition,
    markLectureCompleted,
    completeCourse,
    submitLessonQuiz,
    fetchQuizHistory,
    clearError: () => setError(null),
  };
};
