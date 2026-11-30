import { useEffect, useCallback, useState } from "react";
import { useAppConfig } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { useEnrollments } from "../context/EnrollmentContext";
import axios from "axios";
import { toast } from "react-toastify";
import { dummyCourses, dummyEducatorData } from "../assets/assets";

export const useCourseData = (courseId, source = "all_courses") => {
  const { backendUrl } = useAppConfig();
  const { userData, getToken } = useAuth();
  const { enrolledCourses } = useEnrollments();
  const [courseData, setCourseData] = useState(null);
  const [initRating, setInitRating] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Never carry a rating (or course) from the previously viewed course.
  useEffect(() => {
    setCourseData(null);
    setInitRating(0);
    setError(null);
  }, [courseId]);

  const fetchCourseData = useCallback(async () => {
    if (!courseId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const cached = enrolledCourses.find(
      (course) => String(course._id) === String(courseId)
    );

    try {
      let loaded;

      if (source === "enrolled") {
        // Public course data hides video URLs. Enrolled learners need the
        // full lesson list plus the quiz prompts (never the answer key).
        const token = await getToken();
        if (token) {
          const { data } = await axios.get(
            `${backendUrl}/api/user/enrolled-courses`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (data?.status !== "success") {
            throw new Error(data?.message || "Failed to load course");
          }
          loaded = (data.data.enrolledCourses || []).find(
            (course) => String(course._id) === String(courseId)
          );
        }
        loaded = loaded || cached;
        if (!loaded) throw new Error("You are not enrolled in this course");
      } else {
        // An optional token lets enrolled learners receive Zoom join links
        // while anonymous visitors only get the public session schedule.
        const token = await getToken();
        const { data } = await axios.get(`${backendUrl}/api/courses/${courseId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!data?.success) {
          throw new Error(data?.message || "Failed to load course");
        }
        loaded = data.data.course;
      }

      setCourseData(loaded);
      const userRating = (loaded.courseRatings || []).find(
        (rating) => String(rating.userId) === String(userData?._id)
      );
      setInitRating(userRating?.rating || 0);
    } catch (error) {
      const sample = dummyCourses.find(
        (course) => String(course._id) === String(courseId)
      );
      if (sample) {
        setCourseData({ ...sample, educator: dummyEducatorData });
      } else if (cached) {
        setCourseData(cached);
      } else {
        setError(error.response?.data?.message || error.message);
      }
    } finally {
      setLoading(false);
    }
  }, [source, enrolledCourses, courseId, backendUrl, userData, getToken]);

  useEffect(() => {
    fetchCourseData();
  }, [fetchCourseData]);

  const handleRate = async (rating) => {
    try {
      const token = await getToken();
      const { data } = await axios.post(
        `${backendUrl}/api/user/add-rating`,
        { courseId, rating },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.status === "success") {
        toast.success(data.message);
        setInitRating(rating);
        fetchCourseData();
      }
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    }
  };

  return { initRating, handleRate, courseData, loading, error, refetch: fetchCourseData };
};
