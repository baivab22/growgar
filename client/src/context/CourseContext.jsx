/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { dummyCourses, dummyEducatorData } from "../assets/assets";
import { useAppConfig } from "./AppContext";

const CourseContext = createContext();

export const EMPTY_PAGINATION = { page: 1, limit: 12, total: 0, pages: 0 };

const EMPTY_FACETS = { categories: [], instructors: [], tags: [] };

const sampleCourses = () =>
  dummyCourses.map((course) => ({ ...course, educator: dummyEducatorData }));

// Used as a graceful fallback when the facets endpoint is unavailable.
const deriveFacets = (courses = []) => {
  const categories = new Set();
  const tags = new Set();
  const instructors = new Map();

  (Array.isArray(courses) ? courses : []).forEach((course) => {
    if (course?.category) categories.add(String(course.category));
    (Array.isArray(course?.tags) ? course.tags : []).forEach((tag) => {
      if (tag) tags.add(String(tag));
    });

    const educator = course?.educator;
    if (!educator) return;
    const id =
      typeof educator === "string"
        ? educator
        : educator._id || educator.id || educator.name;
    if (!id || instructors.has(id)) return;
    const isObject = typeof educator === "object" && educator !== null;
    const name =
      typeof educator === "string"
        ? educator
        : educator.name || "Growgar educator";
    instructors.set(id, {
      id,
      name,
      imageUrl: isObject && educator.imageUrl ? String(educator.imageUrl) : "",
      bio: isObject && educator.bio ? String(educator.bio) : "",
    });
  });

  const alphabetically = (a, b) => String(a).localeCompare(String(b));

  return {
    categories: [...categories].sort(alphabetically),
    instructors: [...instructors.values()].sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
    tags: [...tags].sort(alphabetically).slice(0, 60),
  };
};

const normalizePagination = (pagination, total = 0) => ({
  page: Number(pagination?.page) || 1,
  limit: Number(pagination?.limit) || EMPTY_PAGINATION.limit,
  total: Number(pagination?.total) || Number(total) || 0,
  pages: Number(pagination?.pages) || 0,
});

const cleanParams = (params) =>
  Object.entries(params || {}).reduce((clean, [key, value]) => {
    if (value === undefined || value === null) return clean;
    const next = typeof value === "string" ? value.trim() : value;
    if (next === "") return clean;
    clean[key] = next;
    return clean;
  }, {});

export const CourseProvider = ({ children }) => {
  const { backendUrl } = useAppConfig();

  const [allCourses, setAllCourses] = useState([]);
  const [courseFacets, setCourseFacets] = useState(EMPTY_FACETS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const notifiedRef = useRef(false);

  // Marketplace listing state is kept separate from the home-page catalog so
  // filtering the library never replaces the sample-course fallback.
  const [listingCourses, setListingCourses] = useState([]);
  const [listingPagination, setListingPagination] = useState(EMPTY_PAGINATION);
  const [listingLoading, setListingLoading] = useState(true);
  const [listingError, setListingError] = useState(null);
  const listingRequestRef = useRef(0);

  const fetchAllCourses = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await axios.get(`${backendUrl}/api/courses/all`);

      if (data?.status !== "success") {
        throw new Error(data?.message || "Failed to fetch courses");
      }
      setAllCourses(data.data.courses || []);
    } catch (error) {
      console.error("Failed to fetch courses:", error);
      setError("Database unavailable - showing sample courses");
      setAllCourses(sampleCourses());
      // StrictMode runs effects twice in development; don't duplicate the toast.
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        toast.info("Database unavailable - showing sample courses");
      }
    } finally {
      setLoading(false);
    }
  }, [backendUrl]);

  // Distinct filter values are fetched from the whole catalog so every
  // instructor/mentor is selectable, not only those on the first page.
  const fetchCourseFacets = useCallback(async () => {
    try {
      const { data } = await axios.get(`${backendUrl}/api/courses/facets`);
      if (data?.status !== "success") {
        throw new Error(data?.message || "Failed to fetch course filters");
      }
      setCourseFacets({
        categories: Array.isArray(data?.data?.categories)
          ? data.data.categories
          : [],
        instructors: Array.isArray(data?.data?.instructors)
          ? data.data.instructors
          : [],
        tags: Array.isArray(data?.data?.tags) ? data.data.tags : [],
      });
    } catch (facetsError) {
      console.error("Failed to fetch course facets:", facetsError);
    }
  }, [backendUrl]);

  /**
   * Server-driven marketplace query. Accepts the query params supported by
   * GET /api/courses/all and resolves to { courses, pagination } so callers
   * can render immediately without waiting for a context re-render.
   */
  const fetchCourses = useCallback(
    async (params = {}) => {
      const requestId = ++listingRequestRef.current;
      const emptyResult = {
        courses: [],
        pagination: { ...EMPTY_PAGINATION },
      };

      setListingLoading(true);
      setListingError(null);

      try {
        const { data } = await axios.get(`${backendUrl}/api/courses/all`, {
          params: cleanParams(params),
        });

        if (data?.status !== "success") {
          throw new Error(data?.message || "Failed to fetch courses");
        }

        const result = {
          courses: Array.isArray(data?.data?.courses) ? data.data.courses : [],
          pagination: normalizePagination(
            data?.data?.pagination,
            data?.resultsNum
          ),
        };

        if (requestId === listingRequestRef.current) {
          setListingCourses(result.courses);
          setListingPagination(result.pagination);
        }
        return result;
      } catch (fetchError) {
        const message =
          fetchError?.response?.data?.message ||
          fetchError?.message ||
          "Unable to load courses right now.";

        if (requestId === listingRequestRef.current) {
          setListingCourses(emptyResult.courses);
          setListingPagination(emptyResult.pagination);
          setListingError(message);
        }
        return emptyResult;
      } finally {
        if (requestId === listingRequestRef.current) {
          setListingLoading(false);
        }
      }
    },
    [backendUrl]
  );

  useEffect(() => {
    fetchAllCourses();
  }, [fetchAllCourses]);

  useEffect(() => {
    fetchCourseFacets();
  }, [fetchCourseFacets]);

  // If the facets endpoint is down, derive the same values from the catalog
  // already loaded for the home page.
  useEffect(() => {
    const hasFacets =
      courseFacets.categories.length ||
      courseFacets.instructors.length ||
      courseFacets.tags.length;
    if (hasFacets || !allCourses.length) return;
    setCourseFacets(deriveFacets(allCourses));
  }, [allCourses, courseFacets]);

  const value = {
    allCourses,
    courseFacets,
    loading,
    error,
    refetchCourses: fetchAllCourses,
    fetchCourses,
    listingCourses,
    listingPagination,
    listingLoading,
    listingError,
  };

  return (
    <CourseContext.Provider value={value}>{children}</CourseContext.Provider>
  );
};

export const useCourses = () => {
  const context = useContext(CourseContext);
  if (!context) {
    throw new Error("useCourses must be used within CourseProvider");
  }
  return context;
};
