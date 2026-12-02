import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAppConfig } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { assets } from "../../assets/assets";
import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import EmptySection from "../../components/common/EmptySection";
import {
  ArrowRight,
  Book,
  Plus,
  Trend,
  Users,
} from "../../components/common/Icons";
import axios from "axios";

function Dashboard() {
  const { backendUrl } = useAppConfig();
  const { isEducator, getToken, user, userData } = useAuth();
  const [dashboardData, setDashboardData] = useState(null);
  const [error, setError] = useState(null);
  // `userData` is refreshed from the server on mount, so it carries the
  // signature photograph even when the cached session predates the upload.
  const signatureUrl = userData?.signatureUrl || user?.signatureUrl || "";

  const fetchDashboardData = useCallback(async () => {
    setError(null);
    try {
      const token = await getToken();
      const headers = { Authorization: `Bearer ${token}` };
      const dashboardResponse = await axios.get(
        `${backendUrl}/api/educator/dashboard`,
        { headers }
      );
      const data = dashboardResponse.data;
      if (data.status !== "success") throw new Error(data.message);
      setDashboardData(data.data);
    } catch (error) {
      setError(error.response?.data?.message || error.message);
    }
  }, [backendUrl, getToken]);

  useEffect(() => {
    if (isEducator) fetchDashboardData();
  }, [isEducator, fetchDashboardData]);

  const stats = dashboardData
    ? [
        {
          label: "Total enrollments",
          value: dashboardData.totalEnrollments ?? dashboardData.enrolledStudentsData?.length ?? 0,
          icon: Users,
          tone: "bg-lime text-ink",
        },
        {
          label: "Total courses",
          value: dashboardData.totalCourses ?? 0,
          icon: Book,
          tone: "bg-accent text-ink",
        },
        {
          label: "Total students",
          value: dashboardData.totalStudents ?? 0,
          icon: Trend,
          tone: "bg-ink text-paper",
        },
      ]
    : [];

  return (
    <div className="ui-page">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-ink/20 pb-6">
        <div>
          <p className="eyebrow">Studio / Overview</p>
          <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
            Welcome back{user?.firstName ? `, ${user.firstName}` : ""}
          </h1>
          <p className="mt-3 text-sm text-slate-600">
            A quick look at your courses and the learners joining them.
          </p>
        </div>
        <Link to="/educator/add-course" className="ui-btn ui-btn-primary">
          <Plus className="h-4 w-4" /> Create course
        </Link>
      </header>

      {isEducator && !signatureUrl && (
        <div
          role="status"
          className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-accent bg-ember-50 p-4"
        >
          <div className="min-w-0">
            <p className="font-semibold text-ink">Signature photograph required</p>
            <p className="mt-1 text-sm text-slate-600">
              Upload your signature before publishing a course. It is printed
              on the certificates issued for your courses.
            </p>
          </div>
          <Link to="/profile" className="ui-btn ui-btn-primary shrink-0">
            Upload signature <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {error ? (
        <div className="mt-6">
          <ErrorState
            title="Could not load your dashboard"
            message={error}
            onRetry={fetchDashboardData}
          />
        </div>
      ) : !dashboardData ? (
        <Loading label="Loading your dashboard..." compact />
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stats.map((stat) => (
              <div key={stat.label} className="ui-card ui-card-hover">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                      {stat.label}
                    </p>
                    <p className="display mt-3 text-4xl font-semibold text-ink">
                      {stat.value}
                    </p>
                  </div>
                  <span className={`flex h-10 w-10 items-center justify-center border border-ink ${stat.tone}`}>
                    <stat.icon className="h-5 w-5" />
                  </span>
                </div>
              </div>
            ))}
          </div>

          <section className="ui-card mt-6 p-0">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="ui-section-title">Latest enrollments</h2>
                <p className="ui-subtitle">Your most recent learners.</p>
              </div>
              <Link
                to="/educator/student-enrolled"
                className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
              >
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="ui-table min-w-[520px]">
                <thead className="border-b border-slate-200 bg-slate-50">
                  <tr>
                    <th className="ui-th hidden sm:table-cell">#</th>
                    <th className="ui-th">Student</th>
                    <th className="ui-th">Course</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dashboardData.enrolledStudentsData?.length ? (
                    dashboardData.enrolledStudentsData
                      .slice(0, 8)
                      .map((item, index) => (
                        <tr key={item.student?._id || index} className="hover:bg-slate-50/70">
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
                        </tr>
                      ))
                  ) : (
                    <tr>
                      <td colSpan="3" className="p-0">
                        <EmptySection
                          imageSrc={assets.cat}
                          title="No enrollments yet"
                          description="When students join your courses they'll show up here."
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default Dashboard;
