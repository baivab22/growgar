/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import axios from "axios";
import { useAuth } from "./AuthContext";
import { useAppConfig } from "./AppContext";

const EnrollmentContext = createContext();

export const EnrollmentProvider = ({ children }) => {
  const { getToken, userData } = useAuth();
  const { backendUrl } = useAppConfig();
  const userId = userData?._id || null;

  // Enrollment is server-owned. Client-side caches can only display data that
  // the API confirmed; they must never grant access to a paid course.
  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchEnrolledCourses = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setEnrolledCourses([]);
      return;
    }

    try {
      setLoading(true);
      const { data } = await axios.get(
        `${backendUrl}/api/user/enrolled-courses`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data?.status !== "success") throw new Error(data?.message);
      setEnrolledCourses([...(data.data.enrolledCourses || [])].reverse());
    } catch (error) {
      console.warn("Could not load enrollments:", error.message);
      setEnrolledCourses([]);
    } finally {
      setLoading(false);
    }
  }, [backendUrl, getToken]);

  useEffect(() => {
    // Never let one account's library leak into another account's session.
    setEnrolledCourses([]);
    fetchEnrolledCourses();
  }, [fetchEnrolledCourses, userId]);

  const value = {
    enrolledCourses,
    loading,
    refetchEnrollments: fetchEnrolledCourses,
  };

  return (
    <EnrollmentContext.Provider value={value}>
      {children}
    </EnrollmentContext.Provider>
  );
};

export const useEnrollments = () => {
  const context = useContext(EnrollmentContext);
  if (!context) {
    throw new Error("useEnrollments must be used within EnrollmentProvider");
  }
  return context;
};
