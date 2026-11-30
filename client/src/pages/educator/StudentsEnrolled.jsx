import { useCallback, useEffect, useMemo, useState } from "react";
import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import EmptySection from "../../components/common/EmptySection";
import { useAppConfig } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import axios from "axios";
import { assets } from "../../assets/assets";

function StudentsEnrolled() {
  const [enrolledStudents, setEnrolledStudents] = useState(null);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const { backendUrl } = useAppConfig();
  const { getToken, isEducator } = useAuth();

  const fetchEnrolledStudents = useCallback(async () => {
    setError(null);
    try {
      const token = await getToken();
      const { data } = await axios.get(
        `${backendUrl}/api/educator/enrolled-students`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.status !== "success") throw new Error(data.message);
      setEnrolledStudents([...(data.data.enrolledStudents || [])].reverse());
    } catch (error) {
      setError(error.response?.data?.message || error.message);
    }
  }, [backendUrl, getToken]);

  useEffect(() => {
    if (isEducator) fetchEnrolledStudents();
  }, [isEducator, fetchEnrolledStudents]);

  const visibleStudents = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return enrolledStudents || [];
    return (enrolledStudents || []).filter(
      (item) =>
        item.student?.name?.toLowerCase().includes(term) ||
        item.courseTitle?.toLowerCase().includes(term)
    );
  }, [enrolledStudents, search]);

  if (error) {
    return (
      <div className="ui-page">
        <h1 className="ui-title">Enrolled students</h1>
        <div className="mt-6">
          <ErrorState
            title="Could not load students"
            message={error}
            onRetry={fetchEnrolledStudents}
          />
        </div>
      </div>
    );
  }

  if (!enrolledStudents) {
    return <Loading label="Loading students..." compact />;
  }

  return (
    <div className="ui-page">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-ink/20 pb-6">
        <div>
          <p className="eyebrow">Studio / Audience</p>
          <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
            Enrolled students
          </h1>
          <p className="mt-3 text-sm text-slate-600">
            Everyone learning from your courses, latest first.
          </p>
        </div>
        {enrolledStudents.length > 0 && (
          <span className="ui-badge bg-lime text-ink">
            {enrolledStudents.length} enrollment
            {enrolledStudents.length === 1 ? "" : "s"}
          </span>
        )}
      </header>

      <section className="ui-card mt-6 overflow-hidden p-0">
        {enrolledStudents.length > 0 && (
          <div className="border-b border-slate-200 p-4">
            <label htmlFor="student-search" className="sr-only">
              Search students or courses
            </label>
            <input
              id="student-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by student or course..."
              className="ui-input max-w-sm"
            />
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="ui-table min-w-[620px]">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="ui-th hidden sm:table-cell">#</th>
                <th className="ui-th">Student</th>
                <th className="ui-th">Course</th>
                <th className="ui-th hidden sm:table-cell">Enrolled on</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleStudents.length === 0 ? (
                <tr>
                  <td colSpan="4" className="p-0">
                    <EmptySection
                      imageSrc={assets.student}
                      title={
                        enrolledStudents.length === 0
                          ? "No students yet"
                          : "No matching students"
                      }
                      description={
                        enrolledStudents.length === 0
                          ? "Keep creating great courses and learners will find you."
                          : "Try another name or course title."
                      }
                      size="md"
                    />
                  </td>
                </tr>
              ) : (
                visibleStudents.map((item, index) => (
                  <tr
                    key={`${item.student?._id || item.student?.name}-${item.courseTitle}-${index}`}
                    className="transition hover:bg-slate-50/70"
                  >
                    <td className="ui-td hidden text-slate-400 sm:table-cell">
                      {index + 1}
                    </td>
                    <td className="ui-td">
                      <div className="flex items-center gap-3">
                        {item.student?.imageUrl ? (
                          <img
                            src={item.student.imageUrl}
                            alt=""
                            className="h-9 w-9 border border-ink/15 object-cover"
                          />
                        ) : (
                          <span className="flex h-9 w-9 items-center justify-center border border-ink bg-lime font-mono text-xs font-semibold text-ink">
                            {item.student?.name?.[0]?.toUpperCase() || "?"}
                          </span>
                        )}
                        <span className="font-medium text-slate-800">
                          {item.student?.name || "Student"}
                        </span>
                      </div>
                    </td>
                    <td className="ui-td text-slate-600">{item.courseTitle}</td>
                    <td className="ui-td hidden text-slate-500 sm:table-cell">
                      {new Date(item.enrollmentDate).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default StudentsEnrolled;
