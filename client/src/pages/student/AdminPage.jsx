import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import { useAppConfig } from "../../context/AppContext";
import Footer from "../../components/students/Footer";
import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import EmptySection from "../../components/common/EmptySection";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { ArrowRight, Check, Clock, Close, Search, Shield, Trend } from "../../components/common/Icons";
import { courseCategoryLabel } from "../../utils/courseHelpers";
import { assets } from "../../assets/assets";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "payments", label: "Payments" },
  { id: "settings", label: "Payment settings" },
  { id: "users", label: "Users" },
  { id: "courses", label: "Courses" },
  { id: "reviews", label: "Reviews" },
];

const PAYMENT_STATUSES = [
  "all",
  "submitted",
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "refunded",
];

const EMPTY_SETTINGS = {
  enabled: true,
  currency: "NPR",
  upiId: "",
  accountName: "Growgar",
  bankName: "",
  instructions: "",
};

const formatMoney = (amount, currency = "NPR") => {
  const value = Number(amount) || 0;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const statusClasses = (status) => {
  const map = {
    submitted: "border-amber bg-amber/20 text-amber-800",
    pending: "border-slate-300 bg-slate-100 text-slate-600",
    approved: "border-emerald-300 bg-emerald-50 text-emerald-700",
    rejected: "border-rose-300 bg-rose-50 text-rose-700",
    cancelled: "border-slate-300 bg-slate-100 text-slate-500",
    refunded: "border-indigo-300 bg-indigo-50 text-indigo-700",
  };
  return map[status] || "border-slate-300 bg-slate-100 text-slate-600";
};

function StatusBadge({ status }) {
  return (
    <span className={`ui-badge capitalize ${statusClasses(status)}`}>{status}</span>
  );
}

function PaymentReviewDialog({ payment, currency, busy, onReview, onClose }) {
  const [note, setNote] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    setNote("");
    setPreviewOpen(false);
  }, [payment?._id]);

  if (!payment) return null;

  const canReview = payment.status === "submitted";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Review payment"
    >
      <div className="ui-card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="eyebrow">Verify payment</p>
            <h2 className="display mt-1 text-2xl font-semibold text-ink">
              {payment.orderId}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {payment.learnerName || payment.learnerEmail || "Learner"} ·{" "}
              {payment.courseTitle || "Course"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ui-btn ui-btn-ghost ui-btn-icon"
            aria-label="Close review"
          >
            <Close className="h-4 w-4" />
          </button>
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="font-mono text-xs uppercase tracking-wide text-slate-500">Amount</dt>
            <dd className="mt-1 font-semibold text-ink">
              {formatMoney(payment.amount, payment.currency || currency)}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-xs uppercase tracking-wide text-slate-500">Status</dt>
            <dd className="mt-1"><StatusBadge status={payment.status} /></dd>
          </div>
          <div>
            <dt className="font-mono text-xs uppercase tracking-wide text-slate-500">
              Payment reference
            </dt>
            <dd className="mt-1 break-all text-sm text-slate-700">
              {payment.transactionRef || "Not provided"}
            </dd>
            <dd className="mt-1 text-xs text-slate-500">
              Must match order {payment.orderId}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-xs uppercase tracking-wide text-slate-500">Submitted</dt>
            <dd className="mt-1 text-sm text-slate-700">{formatDate(payment.submittedAt)}</dd>
          </div>
          {payment.payerNote && (
            <div className="sm:col-span-2">
              <dt className="font-mono text-xs uppercase tracking-wide text-slate-500">Learner note</dt>
              <dd className="mt-1 text-sm text-slate-700">{payment.payerNote}</dd>
            </div>
          )}
        </dl>

        <div className="mt-6">
          <p className="font-mono text-xs uppercase tracking-wide text-slate-500">
            Payment screenshot
          </p>
          {payment.evidence?.url ? (
            <>
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="mt-2 block overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-ink"
              >
                <img
                  src={payment.evidence.url}
                  alt="Payment proof"
                  className="h-48 w-full object-contain bg-slate-50"
                />
                <span className="block px-3 py-2 text-xs font-medium text-slate-600">
                  Click to view full size
                </span>
              </button>
              {previewOpen && (
                <div
                  className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Payment screenshot"
                  onClick={() => setPreviewOpen(false)}
                >
                  <img
                    src={payment.evidence.url}
                    alt="Payment proof full size"
                    className="max-h-[90vh] max-w-full rounded-lg bg-white object-contain"
                  />
                </div>
              )}
            </>
          ) : (
            <p className="mt-2 rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">
              The learner has not uploaded a screenshot yet.
            </p>
          )}
        </div>

        {payment.reviewNote && (
          <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
            <span className="font-semibold text-ink">Previous review: </span>
            {payment.reviewNote}
          </p>
        )}

        <label htmlFor="review-note" className="mt-6 block text-sm font-medium text-ink">
          Review note (optional)
        </label>
        <textarea
          id="review-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
          maxLength={500}
          placeholder="Add a note for the learner..."
          className="ui-input mt-2"
          disabled={!canReview || busy}
        />

        <p className="mt-4 rounded-xl bg-lime/15 px-3 py-2 text-xs text-ink">
          Confirm the order number appears in the screenshot before approving.
          Approval activates enrollment for this learner only.
        </p>

        <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5">
          <button type="button" onClick={onClose} className="ui-btn ui-btn-ghost">
            Close
          </button>
          <button
            type="button"
            onClick={() => onReview("reject", note)}
            disabled={!canReview || busy}
            className="ui-btn border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
          >
            Reject proof
          </button>
          <button
            type="button"
            onClick={() => onReview("approve", note)}
            disabled={!canReview || busy}
            className="ui-btn ui-btn-primary"
          >
            <Check className="h-4 w-4" /> Approve & enroll
          </button>
        </div>
      </div>
    </div>
  );
}

function AdminPage() {
  const { isAdmin, getToken, userData } = useAuth();
  const { backendUrl } = useAppConfig();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState(
    TABS.some((tab) => tab.id === requestedTab) ? requestedTab : "overview"
  );
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [userPagination, setUserPagination] = useState({
    page: 1,
    pages: 0,
    total: 0,
  });
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearchInput, setUserSearchInput] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [userPage, setUserPage] = useState(1);
  const [courses, setCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [courseSearch, setCourseSearch] = useState("");
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewSearch, setReviewSearch] = useState("");
  const [payments, setPayments] = useState([]);
  const [paymentMeta, setPaymentMeta] = useState({ total: 0, page: 1, pages: 0 });
  const [paymentStatus, setPaymentStatus] = useState("submitted");
  const [paymentSearchInput, setPaymentSearchInput] = useState("");
  const [paymentSearch, setPaymentSearch] = useState("");
  const [paymentPage, setPaymentPage] = useState(1);
  const [settings, setSettings] = useState(null);
  const [settingsForm, setSettingsForm] = useState(EMPTY_SETTINGS);
  const [qrFile, setQrFile] = useState(null);
  const [reviewPayment, setReviewPayment] = useState(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [error, setError] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [roleChange, setRoleChange] = useState(null);

  const changeTab = (tab) => {
    setActiveTab(tab);
    setSearchParams(tab === "overview" ? {} : { tab });
  };

  const authHeaders = useCallback(async () => ({
    Authorization: `Bearer ${await getToken()}`,
  }), [getToken]);

  const loadOverview = useCallback(async () => {
    const headers = await authHeaders();
    const { data } = await axios.get(`${backendUrl}/api/admin/overview`, { headers });
    if (!data?.success && data?.status !== "success") {
      throw new Error("Could not load admin overview");
    }
    setOverview(data.data || null);
  }, [authHeaders, backendUrl]);

  const loadUsers = useCallback(async () => {
    const headers = await authHeaders();
    const params = new URLSearchParams({
      page: String(userPage),
      limit: "20",
    });
    if (userSearch) params.set("search", userSearch);

    setUsersLoading(true);
    try {
      const { data } = await axios.get(`${backendUrl}/api/admin/users?${params}`, {
        headers,
      });
      if (!data?.success && data?.status !== "success") {
        throw new Error("Could not load users");
      }
      setUsers(data.data?.users || []);
      setUserPagination({
        page: data.data?.pagination?.page || 1,
        pages: data.data?.pagination?.pages || 0,
        total: data.data?.pagination?.total || 0,
      });
    } finally {
      setUsersLoading(false);
    }
  }, [authHeaders, backendUrl, userPage, userSearch]);

  const loadCourses = useCallback(async () => {
    setCoursesLoading(true);
    try {
      const headers = await authHeaders();
      const { data } = await axios.get(`${backendUrl}/api/admin/courses?limit=100`, {
        headers,
      });
      if (data?.status !== "success" && data?.success !== true) {
        throw new Error("Could not load courses");
      }
      setCourses(data.data?.courses || []);
    } finally {
      setCoursesLoading(false);
    }
  }, [authHeaders, backendUrl]);

  const loadReviews = useCallback(async () => {
    setReviewsLoading(true);
    try {
      const headers = await authHeaders();
      const { data } = await axios.get(`${backendUrl}/api/admin/reviews?limit=100`, {
        headers,
      });
      if (data?.status !== "success" && data?.success !== true) {
        throw new Error("Could not load reviews");
      }
      setReviews(data.data?.reviews || []);
    } finally {
      setReviewsLoading(false);
    }
  }, [authHeaders, backendUrl]);

  const loadPayments = useCallback(async () => {
    const headers = await authHeaders();
    const params = new URLSearchParams({
      page: String(paymentPage),
      limit: "20",
    });
    if (paymentStatus !== "all") params.set("status", paymentStatus);
    if (paymentSearch) params.set("search", paymentSearch);
    const { data } = await axios.get(`${backendUrl}/api/admin/payments?${params}`, { headers });
    if (!data?.success) throw new Error("Could not load payments");
    setPayments(data.data?.payments || []);
    setPaymentMeta({
      total: data.data?.total || 0,
      page: data.data?.page || 1,
      pages: data.data?.pages || 0,
    });
  }, [authHeaders, backendUrl, paymentPage, paymentSearch, paymentStatus]);

  const loadSettings = useCallback(async () => {
    const headers = await authHeaders();
    const { data } = await axios.get(`${backendUrl}/api/admin/payment-settings`, { headers });
    if (!data?.success) throw new Error("Could not load payment settings");
    setSettings(data.data?.settings || null);
  }, [authHeaders, backendUrl]);

  const loadActiveTab = useCallback(async () => {
    if (activeTab === "payments") return loadPayments();
    if (activeTab === "settings") return loadSettings();
    if (activeTab === "courses") return loadCourses();
    if (activeTab === "reviews") return loadReviews();
    if (activeTab === "users") return loadUsers();
    return loadOverview();
  }, [activeTab, loadOverview, loadUsers, loadCourses, loadReviews, loadPayments, loadSettings]);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      await loadActiveTab();
    } catch (loadError) {
      setError(
        loadError.response?.data?.message ||
          loadError.message ||
          "Could not load admin data"
      );
    }
  }, [loadActiveTab]);

  useEffect(() => {
    setActiveTab(TABS.some((tab) => tab.id === requestedTab) ? requestedTab : "overview");
  }, [requestedTab]);

  useEffect(() => {
    if (!isAdmin) return;
    refresh();
  }, [isAdmin, refresh]);

  // User search is handled by the server, so wait for a short pause before
  // asking for a new page of results.
  useEffect(() => {
    const timer = setTimeout(() => {
      setUserSearch(userSearchInput.trim());
      setUserPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [userSearchInput]);

  useEffect(() => {
    if (settings) {
      setSettingsForm({
        enabled: Boolean(settings.enabled),
        currency: settings.currency || "NPR",
        upiId: settings.upiId || "",
        accountName: settings.accountName || "Growgar",
        bankName: settings.bankName || "",
        instructions: settings.instructions || "",
      });
    }
  }, [settings]);

  const visibleCourses = useMemo(() => {
    const term = courseSearch.trim().toLowerCase();
    if (!term) return courses;
    return courses.filter(
      (course) =>
        course.courseTitle?.toLowerCase().includes(term) ||
        course.educator?.name?.toLowerCase().includes(term)
    );
  }, [courses, courseSearch]);

  const visibleReviews = useMemo(() => {
    const term = reviewSearch.trim().toLowerCase();
    if (!term) return reviews;
    return reviews.filter(
      (review) =>
        review.courseTitle?.toLowerCase().includes(term) ||
        review.educatorName?.toLowerCase().includes(term) ||
        review.userName?.toLowerCase().includes(term) ||
        review.title?.toLowerCase().includes(term) ||
        review.body?.toLowerCase().includes(term)
    );
  }, [reviews, reviewSearch]);

  const submitRoleChange = async () => {
    const { userId, role } = roleChange || {};
    setRoleChange(null);
    if (!userId) return;

    setSavingId(userId);
    try {
      const headers = await authHeaders();
      const { data } = await axios.put(
        `${backendUrl}/api/admin/users/${userId}/role`,
        { role },
        { headers }
      );
      toast.success(data.message || "Role updated");
      await Promise.all([loadOverview(), loadUsers()]);
    } catch (roleError) {
      toast.error(roleError.response?.data?.message || "Could not update role");
    } finally {
      setSavingId(null);
    }
  };

  const toggleUserStatus = async (user) => {
    const isActive = user.isActive === false;
    setSavingId(user._id);
    try {
      const headers = await authHeaders();
      const { data } = await axios.put(
        `${backendUrl}/api/admin/users/${user._id}/status`,
        { isActive },
        { headers }
      );
      toast.success(data.message || `User ${isActive ? "activated" : "deactivated"}`);
      await Promise.all([loadOverview(), loadUsers()]);
    } catch (statusError) {
      toast.error(
        statusError.response?.data?.message || "Could not update account status"
      );
    } finally {
      setSavingId(null);
    }
  };

  const submitReview = async (decision, note) => {
    const payment = reviewPayment;
    setReviewBusy(true);
    try {
      const headers = await authHeaders();
      const { data } = await axios.put(
        `${backendUrl}/api/admin/payments/${payment._id}/review`,
        { decision, note },
        { headers }
      );
      toast.success(data.message || "Payment reviewed");
      setReviewPayment(null);
      await Promise.all([loadPayments(), loadOverview()]);
    } catch (reviewError) {
      toast.error(reviewError.response?.data?.message || "Could not review payment");
    } finally {
      setReviewBusy(false);
    }
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    setSettingsBusy(true);
    try {
      const headers = await authHeaders();
      const { data } = await axios.put(
        `${backendUrl}/api/admin/payment-settings`,
        settingsForm,
        { headers }
      );
      toast.success(data.message || "Payment settings saved");
      setSettings(data.data?.settings || null);
    } catch (settingsError) {
      toast.error(settingsError.response?.data?.message || "Could not save settings");
    } finally {
      setSettingsBusy(false);
    }
  };

  const uploadQr = async () => {
    if (!qrFile) return;
    setSettingsBusy(true);
    try {
      const headers = await authHeaders();
      const body = new FormData();
      body.append("qrImage", qrFile);
      const { data } = await axios.post(
        `${backendUrl}/api/admin/payment-settings/qr`,
        body,
        { headers }
      );
      toast.success(data.message || "QR code uploaded");
      setQrFile(null);
      setSettings(data.data?.settings || null);
    } catch (uploadError) {
      toast.error(uploadError.response?.data?.message || "Could not upload QR code");
    } finally {
      setSettingsBusy(false);
    }
  };

  const removeQr = async () => {
    setSettingsBusy(true);
    try {
      const headers = await authHeaders();
      const { data } = await axios.delete(
        `${backendUrl}/api/admin/payment-settings/qr`,
        { headers }
      );
      toast.success(data.message || "Custom QR removed");
      setSettings(data.data?.settings || null);
    } catch (removeError) {
      toast.error(removeError.response?.data?.message || "Could not remove QR code");
    } finally {
      setSettingsBusy(false);
    }
  };

  if (!isAdmin) {
    return (
      <>
        <div className="ui-page">
          <ErrorState
            title="Admin access required"
            message="Only the main admin account can manage users, roles and payments."
            backTo="/"
            backLabel="Back to home"
          />
        </div>
        <Footer />
      </>
    );
  }

  const currency = settingsForm.currency || "NPR";
  const roleCounts = overview?.usersByRole || {};
  const instructorCount = roleCounts.instructor ?? roleCounts.educator ?? 0;
  const totalUsers =
    (roleCounts.student || 0) + instructorCount + (roleCounts.admin || 0);
  const recentActivities = overview?.recentActivities || [];

  return (
    <>
      <div className="ui-page">
        <header className="flex flex-wrap items-end justify-between gap-5 border-b border-ink/20 pb-6">
          <div>
            <p className="eyebrow">System / Control room</p>
            <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
              Admin dashboard
            </h1>
            <p className="mt-3 text-sm text-slate-600">
              Signed in as {userData?.name || "admin"} · Manage learners, creators
              and course payments.
            </p>
          </div>
          <button type="button" onClick={refresh} className="ui-btn ui-btn-ghost">
            Refresh <ArrowRight className="h-4 w-4" />
          </button>
        </header>

        <nav
          className="mt-6 flex gap-2 overflow-x-auto pb-2"
          aria-label="Admin sections"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => changeTab(tab.id)}
              className={`ui-btn shrink-0 ${
                activeTab === tab.id ? "ui-btn-primary" : "ui-btn-ghost"
              }`}
            >
              {tab.label}
              {tab.id === "payments" && overview?.paymentsAwaitingReview > 0 && (
                <span className="ml-1 rounded-full bg-amber px-2 py-0.5 text-xs font-semibold text-ink">
                  {overview.paymentsAwaitingReview}
                </span>
              )}
            </button>
          ))}
        </nav>

        {error ? (
          <div className="mt-6">
            <ErrorState
              title="Could not load admin data"
              message={error}
              onRetry={refresh}
              backTo="/"
              backLabel="Go home"
            />
          </div>
        ) : (
          <>
            {activeTab === "overview" &&
              (!overview ? (
                <Loading label="Loading admin dashboard..." compact />
              ) : (
                <>
                  <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      ["Total users", totalUsers],
                      ["Instructors", instructorCount],
                      ["Students", roleCounts.student],
                      ["Admins", roleCounts.admin],
                      ["Courses", overview.totalCourses],
                      ["Published courses", overview.publishedCourses],
                      ["Draft courses", overview.draftCourses],
                      ["Total enrollments", overview.totalEnrollments],
                      ["Certificates", overview.totalCertificates],
                      ["Course reviews", overview.totalReviews],
                      ["Payments awaiting review", overview.paymentsAwaitingReview],
                      ["Approved payments", overview.approvedPayments],
                    ].map(([label, value]) => (
                      <div key={label} className="ui-card ui-card-hover">
                        <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                          {label}
                        </p>
                        <p className="display mt-3 text-4xl font-semibold text-ink">
                          {value ?? 0}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="ui-card mt-6 flex flex-wrap items-center justify-between gap-4 border-lime bg-lime/10">
                    <div>
                      <p className="eyebrow">Revenue</p>
                      <p className="display mt-2 text-3xl font-semibold text-ink">
                        {formatMoney(overview.approvedRevenue, currency)}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        Verified payments across all courses.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => changeTab("payments")}
                      className="ui-btn ui-btn-primary"
                    >
                      <Trend className="h-4 w-4" /> Review payments
                    </button>
                  </div>

                  <div className="ui-card mt-6">
                    <div>
                      <h2 className="ui-section-title">Recent activity</h2>
                      <p className="ui-subtitle">
                        Latest accounts, courses and enrollments.
                      </p>
                    </div>
                    {recentActivities.length === 0 ? (
                      <EmptySection
                        imageSrc={assets.student}
                        title="No activity yet"
                        description="New accounts, courses and enrollments will appear here."
                        size="sm"
                      />
                    ) : (
                      <ul className="mt-5 divide-y divide-slate-100 border-t border-slate-200">
                        {recentActivities.map((activity, index) => (
                          <li
                            key={`${activity.type}-${activity.at}-${index}`}
                            className="flex flex-wrap items-center justify-between gap-3 py-3"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="ui-badge shrink-0 capitalize">
                                <Clock className="mr-1 h-3 w-3" />
                                {activity.type}
                              </span>
                              <span className="min-w-0 text-sm text-slate-700">
                                {activity.label}
                              </span>
                            </div>
                            <span className="font-mono text-xs text-slate-500">
                              {formatDate(activity.at)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              ))}

            {activeTab === "users" && (
              <section className="ui-card mt-6 overflow-hidden p-0">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                  <div>
                    <h2 className="ui-section-title">Users</h2>
                    <p className="ui-subtitle">
                      {userPagination.total} registered account
                      {userPagination.total === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="admin-user-search" className="sr-only">
                      Search users
                    </label>
                    <input
                      id="admin-user-search"
                      value={userSearchInput}
                      onChange={(event) => setUserSearchInput(event.target.value)}
                      placeholder="Search name or email..."
                      className="ui-input w-56"
                    />
                  </div>
                </div>
                {usersLoading && users.length === 0 ? (
                  <Loading label="Loading users..." compact />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="ui-table min-w-[760px]">
                      <thead className="border-b border-slate-200 bg-slate-50">
                        <tr>
                          <th className="ui-th">Name</th>
                          <th className="ui-th">Email</th>
                          <th className="ui-th">Role</th>
                          <th className="ui-th">Status</th>
                          <th className="ui-th">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {users.length === 0 ? (
                          <tr>
                            <td colSpan="5" className="p-0">
                              <EmptySection
                                imageSrc={assets.student}
                                title={
                                  userPagination.total === 0
                                    ? "No users yet"
                                    : "No matching users"
                                }
                                description={
                                  userPagination.total === 0
                                    ? "Accounts will appear here once people sign up."
                                    : "Try another name or email."
                                }
                                size="sm"
                              />
                            </td>
                          </tr>
                        ) : (
                          users.map((user) => {
                            const isActive = user.isActive !== false;
                            const isAdminUser = user.role === "admin";
                            return (
                              <tr key={user._id} className="hover:bg-slate-50/70">
                                <td className="ui-td font-medium text-slate-800">
                                  {user.name}
                                </td>
                                <td className="ui-td text-slate-500">{user.email}</td>
                                <td className="ui-td">
                                  {isAdminUser ? (
                                    <span className="ui-badge border-ink bg-lime text-ink">
                                      <Shield className="mr-1 h-3 w-3" /> admin
                                    </span>
                                  ) : (
                                    <select
                                      value={
                                        user.role === "educator" ? "instructor" : user.role
                                      }
                                      disabled={savingId === user._id}
                                      onChange={(event) =>
                                        setRoleChange({
                                          userId: user._id,
                                          name: user.name,
                                          role: event.target.value,
                                        })
                                      }
                                      aria-label={`Role for ${user.name}`}
                                      className="ui-input w-auto py-1.5"
                                    >
                                      <option value="student">student</option>
                                      <option value="instructor">Instructor</option>
                                    </select>
                                  )}
                                </td>
                                <td className="ui-td">
                                  <span
                                    className={`ui-badge ${
                                      isActive
                                        ? "border-ink bg-lime text-ink"
                                        : "border-rose-300 bg-rose-50 text-rose-700"
                                    }`}
                                  >
                                    {isActive ? "Active" : "Deactivated"}
                                  </span>
                                </td>
                                <td className="ui-td">
                                  {isAdminUser ? (
                                    <span className="text-xs text-slate-500">
                                      Always active
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => toggleUserStatus(user)}
                                      disabled={savingId === user._id}
                                      className={`ui-btn px-3 py-1.5 text-xs ${
                                        isActive ? "ui-btn-ghost" : "ui-btn-soft"
                                      }`}
                                    >
                                      {isActive ? "Deactivate" : "Activate"}
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
                {userPagination.pages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3">
                    <span className="text-xs text-slate-500">
                      Page {userPagination.page} of {userPagination.pages}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setUserPage((page) => Math.max(1, page - 1))}
                        disabled={userPagination.page <= 1}
                        className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setUserPage((page) => Math.min(userPagination.pages, page + 1))
                        }
                        disabled={userPagination.page >= userPagination.pages}
                        className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {activeTab === "courses" && (
              <section className="ui-card mt-6 overflow-hidden p-0">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                  <div>
                    <h2 className="ui-section-title">All courses</h2>
                    <p className="ui-subtitle">
                      {courses.length} course{courses.length === 1 ? "" : "s"} across every educator
                    </p>
                  </div>
                  {courses.length > 0 && (
                    <input
                      id="admin-course-search"
                      value={courseSearch}
                      onChange={(event) => setCourseSearch(event.target.value)}
                      placeholder="Search course or educator..."
                      className="ui-input max-w-xs"
                      aria-label="Search courses"
                    />
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="ui-table min-w-[820px]">
                    <thead className="border-b border-slate-200 bg-slate-50">
                      <tr>
                        <th className="ui-th">Course</th>
                        <th className="ui-th">Educator</th>
                        <th className="ui-th">Category</th>
                        <th className="ui-th">Venue</th>
                        <th className="ui-th">Lessons</th>
                        <th className="ui-th">Status</th>
                        <th className="ui-th">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {coursesLoading ? (
                        <tr>
                          <td colSpan="7" className="p-6">
                            <Loading label="Loading courses..." compact />
                          </td>
                        </tr>
                      ) : visibleCourses.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="p-0">
                            <EmptySection
                              imageSrc={assets.student}
                              title={courses.length === 0 ? "No courses yet" : "No matching courses"}
                              description={
                                courses.length === 0
                                  ? "Courses will appear here once educators publish them."
                                  : "Try another course or educator name."
                              }
                              size="sm"
                            />
                          </td>
                        </tr>
                      ) : (
                        visibleCourses.map((course) => (
                          <tr key={course._id} className="hover:bg-slate-50/70">
                            <td className="ui-td font-medium text-slate-800">
                              {course.courseTitle}
                            </td>
                            <td className="ui-td text-slate-500">
                              {course.educator?.name || "—"}
                            </td>
                            <td className="ui-td">
                              <span className="ui-badge bg-lime text-ink">
                                {courseCategoryLabel(course)}
                              </span>
                            </td>
                            <td className="ui-td text-slate-500">
                              {course.courseMode === "offline"
                                ? course.venue || "To be announced"
                                : "—"}
                            </td>
                            <td className="ui-td text-slate-500">
                              {(course.courseContent || []).reduce(
                                (total, chapter) =>
                                  total + (chapter.chapterContent?.length || 0),
                                0
                              )}
                            </td>
                            <td className="ui-td">
                              <span
                                className={`ui-badge ${
                                  course.isPublished
                                    ? "border-ink bg-lime text-ink"
                                    : "text-slate-500"
                                }`}
                              >
                                {course.isPublished ? "Published" : "Draft"}
                              </span>
                            </td>
                            <td className="ui-td">
                              <Link
                                to={`/educator/courses/${course._id}/edit`}
                                className="link-underline inline-flex items-center gap-1 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent"
                              >
                                Manage <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {activeTab === "reviews" && (
              <section className="ui-card mt-6 overflow-hidden p-0">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                  <div>
                    <h2 className="ui-section-title">Teacher &amp; course reviews</h2>
                    <p className="ui-subtitle">
                      Every rating and review submitted by learners, including
                      courses created by other educators.
                    </p>
                  </div>
                  <label htmlFor="admin-review-search" className="sr-only">
                    Search reviews
                  </label>
                  <input
                    id="admin-review-search"
                    value={reviewSearch}
                    onChange={(event) => setReviewSearch(event.target.value)}
                    placeholder="Course, teacher or student..."
                    className="ui-input max-w-xs"
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="ui-table min-w-[900px]">
                    <thead className="border-b border-slate-200 bg-slate-50">
                      <tr>
                        <th className="ui-th">Course / teacher</th>
                        <th className="ui-th">Student</th>
                        <th className="ui-th">Rating</th>
                        <th className="ui-th">Review</th>
                        <th className="ui-th">Submitted</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reviewsLoading && reviews.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="p-6">
                            <Loading label="Loading reviews..." compact />
                          </td>
                        </tr>
                      ) : visibleReviews.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="p-0">
                            <EmptySection
                              imageSrc={assets.student}
                              title={
                                reviews.length === 0
                                  ? "No reviews yet"
                                  : "No matching reviews"
                              }
                              description={
                                reviews.length === 0
                                  ? "Learner reviews will appear here once they are posted."
                                  : "Try another course, teacher or student name."
                              }
                              size="sm"
                            />
                          </td>
                        </tr>
                      ) : (
                        visibleReviews.map((review) => (
                          <tr key={review.reviewId || review._id} className="hover:bg-slate-50/70">
                            <td className="ui-td">
                              <p className="font-medium text-slate-800">
                                {review.courseTitle}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                Teacher: {review.educatorName}
                              </p>
                            </td>
                            <td className="ui-td text-slate-600">{review.userName}</td>
                            <td className="ui-td">
                              <span className="ui-badge border-ink bg-lime text-ink">
                                {review.rating} / 5
                              </span>
                            </td>
                            <td className="ui-td max-w-md">
                              {review.title && (
                                <p className="font-semibold text-slate-800">
                                  {review.title}
                                </p>
                              )}
                              {review.body && (
                                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                                  {review.body}
                                </p>
                              )}
                            </td>
                            <td className="ui-td text-xs text-slate-500">
                              {formatDate(review.createdAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {activeTab === "payments" && (
              <section className="ui-card mt-6 overflow-hidden p-0">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                  <div>
                    <h2 className="ui-section-title">Course payments</h2>
                    <p className="ui-subtitle">
                      {paymentMeta.total} order{paymentMeta.total === 1 ? "" : "s"} ·
                      verify screenshots to activate enrollment
                    </p>
                  </div>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      setPaymentPage(1);
                      setPaymentSearch(paymentSearchInput.trim());
                    }}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <label htmlFor="admin-payment-search" className="sr-only">
                      Search payments
                    </label>
                    <input
                      id="admin-payment-search"
                      value={paymentSearchInput}
                      onChange={(event) => setPaymentSearchInput(event.target.value)}
                      placeholder="Order, email or course..."
                      className="ui-input w-56"
                    />
                    <label htmlFor="admin-payment-status" className="sr-only">
                      Payment status
                    </label>
                    <select
                      id="admin-payment-status"
                      value={paymentStatus}
                      onChange={(event) => {
                        setPaymentStatus(event.target.value);
                        setPaymentPage(1);
                      }}
                      className="ui-input w-auto capitalize"
                    >
                      {PAYMENT_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                    <button type="submit" className="ui-btn ui-btn-primary">
                      <Search className="h-4 w-4" /> Search
                    </button>
                  </form>
                </div>
                <div className="overflow-x-auto">
                  <table className="ui-table min-w-[820px]">
                    <thead className="border-b border-slate-200 bg-slate-50">
                      <tr>
                        <th className="ui-th">Order</th>
                        <th className="ui-th">Learner / course</th>
                        <th className="ui-th">Amount</th>
                        <th className="ui-th">Status</th>
                        <th className="ui-th">Submitted</th>
                        <th className="ui-th">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payments.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="p-0">
                            <EmptySection
                              imageSrc={assets.student}
                              title="No payments found"
                              description="Try another filter or wait for learners to submit payment proof."
                              size="sm"
                            />
                          </td>
                        </tr>
                      ) : (
                        payments.map((payment) => (
                          <tr key={payment._id} className="hover:bg-slate-50/70">
                            <td className="ui-td">
                              <p className="font-mono text-xs font-semibold text-ink">
                                {payment.orderId}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {formatDate(payment.createdAt)}
                              </p>
                            </td>
                            <td className="ui-td">
                              <p className="font-medium text-slate-800">
                                {payment.learnerName || payment.learnerEmail || "Learner"}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {payment.courseTitle || "Course"}
                              </p>
                            </td>
                            <td className="ui-td font-semibold text-ink">
                              {formatMoney(payment.amount, payment.currency)}
                            </td>
                            <td className="ui-td"><StatusBadge status={payment.status} /></td>
                            <td className="ui-td text-xs text-slate-500">
                              {formatDate(payment.submittedAt)}
                            </td>
                            <td className="ui-td">
                              <button
                                type="button"
                                onClick={() => setReviewPayment(payment)}
                                className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                              >
                                {payment.status === "submitted" ? "Review" : "View"}
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                {paymentMeta.pages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3">
                    <span className="text-xs text-slate-500">
                      Page {paymentMeta.page} of {paymentMeta.pages}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentPage((page) => Math.max(1, page - 1))}
                        disabled={paymentMeta.page <= 1}
                        className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentPage((page) => Math.min(paymentMeta.pages, page + 1))
                        }
                        disabled={paymentMeta.page >= paymentMeta.pages}
                        className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {activeTab === "settings" && (
              <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
                {!settings ? (
                  <Loading label="Loading payment settings..." compact />
                ) : (
                  <>
                    <form onSubmit={saveSettings} className="ui-card space-y-5">
                      <div>
                        <h2 className="ui-section-title">Payment settings</h2>
                        <p className="ui-subtitle">
                          These details are shown to learners at checkout.
                        </p>
                      </div>

                      <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4">
                        <input
                          type="checkbox"
                          checked={settingsForm.enabled}
                          onChange={(event) =>
                            setSettingsForm((form) => ({
                              ...form,
                              enabled: event.target.checked,
                            }))
                          }
                          className="mt-1 h-4 w-4 accent-ink"
                        />
                        <span>
                          <span className="block text-sm font-semibold text-ink">
                            Accept paid course payments
                          </span>
                          <span className="mt-1 block text-xs text-slate-500">
                            Turn off to pause new paid checkouts. Verification of
                            existing orders stays available.
                          </span>
                        </span>
                      </label>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label htmlFor="setting-currency" className="ui-label">
                            Currency code
                          </label>
                          <input
                            id="setting-currency"
                            value={settingsForm.currency}
                            onChange={(event) =>
                              setSettingsForm((form) => ({
                                ...form,
                                currency: event.target.value.toUpperCase(),
                              }))
                            }
                            maxLength={3}
                            className="ui-input"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="setting-upi" className="ui-label">
                            UPI ID
                          </label>
                          <input
                            id="setting-upi"
                            value={settingsForm.upiId}
                            onChange={(event) =>
                              setSettingsForm((form) => ({
                                ...form,
                                upiId: event.target.value,
                              }))
                            }
                            placeholder="growgar@okhdfcbank"
                            className="ui-input"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="setting-account" className="ui-label">
                            Account name
                          </label>
                          <input
                            id="setting-account"
                            value={settingsForm.accountName}
                            onChange={(event) =>
                              setSettingsForm((form) => ({
                                ...form,
                                accountName: event.target.value,
                              }))
                            }
                            className="ui-input"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="setting-bank" className="ui-label">
                            Bank name (optional)
                          </label>
                          <input
                            id="setting-bank"
                            value={settingsForm.bankName}
                            onChange={(event) =>
                              setSettingsForm((form) => ({
                                ...form,
                                bankName: event.target.value,
                              }))
                            }
                            className="ui-input"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="setting-instructions" className="ui-label">
                          Payment instructions
                        </label>
                        <textarea
                          id="setting-instructions"
                          value={settingsForm.instructions}
                          onChange={(event) =>
                            setSettingsForm((form) => ({
                              ...form,
                              instructions: event.target.value,
                            }))
                          }
                          rows={4}
                          maxLength={1200}
                          className="ui-input"
                        />
                        <p className="mt-1.5 text-xs text-slate-500">
                          Checkout always asks learners to use their order number
                          as the payment reference. Keep that instruction here.
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={settingsBusy}
                        className="ui-btn ui-btn-primary"
                      >
                        Save settings
                      </button>
                    </form>

                    <div className="space-y-6">
                      <div className="ui-card">
                        <h2 className="ui-section-title">Payment QR</h2>
                        <p className="ui-subtitle">
                          Leave empty to auto-generate a QR from your UPI ID.
                        </p>
                        {settings.qrImageUrl ? (
                          <img
                            src={settings.qrImageUrl}
                            alt="Custom payment QR"
                            className="mx-auto mt-4 h-40 w-40 rounded-xl border border-slate-200 bg-white object-contain p-2"
                          />
                        ) : (
                          <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                            Auto-generated from UPI ID
                          </div>
                        )}
                        <label htmlFor="qr-upload" className="ui-label mt-4 block">
                          Upload custom QR image
                        </label>
                        <input
                          id="qr-upload"
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={(event) => setQrFile(event.target.files?.[0] || null)}
                          className="ui-input"
                        />
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={uploadQr}
                            disabled={!qrFile || settingsBusy}
                            className="ui-btn ui-btn-primary"
                          >
                            Upload QR
                          </button>
                          {settings.qrImageUrl && (
                            <button
                              type="button"
                              onClick={removeQr}
                              disabled={settingsBusy}
                              className="ui-btn ui-btn-ghost"
                            >
                              Use auto-generated
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="ui-card bg-slate-50">
                        <h3 className="text-sm font-semibold text-ink">Quick tip</h3>
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">
                          Use a UPI ID you can access on a phone. Test one payment
                          end-to-end before promoting paid courses to learners.
                        </p>
                        <Link
                          to="/payments"
                          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-ink underline"
                        >
                          Learner payment history <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        isOpen={Boolean(roleChange)}
        title="Change user role?"
        message={`Change ${roleChange?.name || "this user"} to ${
          roleChange?.role === "instructor" ? "an instructor" : "a student"
        }? This affects what they can access immediately.`}
        confirmLabel="Change role"
        busy={Boolean(savingId)}
        onConfirm={submitRoleChange}
        onClose={() => setRoleChange(null)}
      />
      <PaymentReviewDialog
        payment={reviewPayment}
        currency={currency}
        busy={reviewBusy}
        onReview={submitReview}
        onClose={() => setReviewPayment(null)}
      />
      <Footer />
    </>
  );
}

export default AdminPage;
