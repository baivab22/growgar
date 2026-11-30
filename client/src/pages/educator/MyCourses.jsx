import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import axios from "axios";

import { useAppConfig } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { useCourses } from "../../context/CourseContext";
import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import EmptySection from "../../components/common/EmptySection";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { ArrowRight, Plus } from "../../components/common/Icons";
import { assets } from "../../assets/assets";

const lessonCount = (course) =>
  (course.courseContent || []).reduce(
    (total, chapter) => total + (chapter.chapterContent?.length || 0),
    0
  );

function MyCourses() {
  const { backendUrl } = useAppConfig();
  const navigate = useNavigate();
  const { isEducator, getToken } = useAuth();
  const { refetchCourses } = useCourses();

  const [courses, setCourses] = useState(null);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [deletingCourse, setDeletingCourse] = useState(null);
  const [busy, setBusy] = useState(false);

  const fetchEduCourses = useCallback(async () => {
    setError(null);
    try {
      const token = await getToken();
      const { data } = await axios.get(`${backendUrl}/api/educator/courses`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (data.status !== "success") throw new Error(data.message);
      setCourses(data.data.courses);
    } catch (error) {
      setError(error.response?.data?.message || error.message);
    }
  }, [backendUrl, getToken]);

  useEffect(() => {
    if (isEducator) fetchEduCourses();
  }, [isEducator, fetchEduCourses]);

  const visibleCourses = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return courses || [];
    return (courses || []).filter((course) =>
      course.courseTitle?.toLowerCase().includes(term)
    );
  }, [courses, search]);

  const handleDelete = async () => {
    setBusy(true);
    try {
      const token = await getToken();
      const { data } = await axios.delete(
        `${backendUrl}/api/educator/courses/${deletingCourse._id}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(data.message || "Course deleted");
      setDeletingCourse(null);
      await Promise.all([fetchEduCourses(), refetchCourses?.()]);
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async (course, isPublished) => {
    try {
      const token = await getToken();
      const { data } = await axios.patch(
        `${backendUrl}/api/educator/courses/${course._id}/publish`,
        { isPublished },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(data.message);
      setCourses((previous) =>
        previous.map((item) =>
          item._id === course._id ? { ...item, isPublished } : item
        )
      );
      refetchCourses?.();
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    }
  };

  if (!isEducator && !error) return <Loading label="Checking your account..." />;

  return (
    <div className="ui-page">
      <div className="flex flex-wrap items-end justify-between gap-5 border-b border-ink/20 pb-6">
        <div>
          <p className="eyebrow">Studio / Catalog</p>
          <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
            My courses
          </h1>
          <p className="mt-3 text-sm text-slate-600">
            Create, edit, publish and manage every course you teach.
          </p>
        </div>
        <Link to="/educator/add-course" className="ui-btn ui-btn-primary">
          <Plus className="h-4 w-4" /> New course
        </Link>
      </div>

      {error ? (
        <div className="mt-6">
          <ErrorState
            title="Could not load your courses"
            message={error}
            onRetry={fetchEduCourses}
          />
        </div>
      ) : !courses ? (
        <Loading label="Loading your courses..." compact />
      ) : (
        <div className="ui-card mt-6 overflow-hidden p-0">
          {courses.length > 0 && (
            <div className="border-b border-slate-200 p-4">
              <label htmlFor="course-search" className="sr-only">
                Search your courses
              </label>
              <input
                id="course-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search your courses..."
                className="ui-input max-w-sm"
              />
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="ui-table min-w-[720px]">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  <th className="ui-th">Course</th>
                  <th className="ui-th text-center">Lessons</th>
                  <th className="ui-th text-center">Students</th>
                  <th className="ui-th text-center">Status</th>
                  <th className="ui-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleCourses.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="p-0">
                      <EmptySection
                        imageSrc={assets.playfull_cat_vase}
                        title={
                          courses.length === 0
                            ? "No courses yet"
                            : "No matching courses"
                        }
                        description={
                          courses.length === 0
                            ? "Create your first course and share what you know."
                            : "Try a different search term."
                        }
                        actionLabel={
                          courses.length === 0 ? "Create your first course" : undefined
                        }
                        onAction={
                          courses.length === 0
                            ? () => navigate("/educator/add-course")
                            : undefined
                        }
                        size="md"
                      />
                    </td>
                  </tr>
                ) : (
                  visibleCourses.map((course) => (
                    <tr key={course._id} className="transition hover:bg-slate-50/70">
                      <td className="ui-td">
                        <Link
                          to={`/educator/courses/${course._id}/edit`}
                          className="flex items-center gap-3"
                        >
                          <img
                            src={course.courseThumbnail}
                            alt=""
                            className="h-12 w-16 shrink-0 border border-ink/15 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink hover:text-accent">
                              {course.courseTitle}
                            </p>
                            <p className="text-xs text-slate-500">
                              Created{" "}
                              {new Date(course.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        </Link>
                      </td>
                      <td className="ui-td text-center">{lessonCount(course)}</td>
                      <td className="ui-td text-center">
                        {course.enrolledStudents?.length || 0}
                      </td>
                      <td className="ui-td text-center">
                        <button
                          type="button"
                          onClick={() => handlePublish(course, !course.isPublished)}
                          title="Toggle publish state"
                          className={`ui-badge ${
                            course.isPublished
                              ? "border-ink bg-lime text-ink hover:bg-accent"
                              : "border-ink/25 bg-canvas text-slate-600 hover:border-ink"
                          }`}
                        >
                          <span
                            className={`mr-1.5 h-1.5 w-1.5 ${
                              course.isPublished ? "bg-ink" : "bg-accent"
                            }`}
                          />
                          {course.isPublished ? "Published" : "Draft"}
                        </button>
                      </td>
                      <td className="ui-td">
                        <div className="flex justify-end gap-2">
                          <Link
                            to={`/educator/courses/${course._id}/edit`}
                            className="ui-btn ui-btn-soft px-3 py-1.5 text-xs"
                          >
                            Edit <ArrowRight className="h-3 w-3" />
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              window.open(`/course/${course._id}`, "_blank")
                            }
                            className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                          >
                            Preview <ArrowRight className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingCourse(course)}
                            className="ui-btn ui-btn-danger px-3 py-1.5 text-xs"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deletingCourse)}
        title="Delete course?"
        message={`“${deletingCourse?.courseTitle || ""}” and its enrollments, progress and certificates will be removed permanently. This cannot be undone.`}
        busy={busy}
        onConfirm={handleDelete}
        onClose={() => setDeletingCourse(null)}
      />
    </div>
  );
}

export default MyCourses;
