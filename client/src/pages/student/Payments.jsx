import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";

import { useAppConfig } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { useEnrollments } from "../../context/EnrollmentContext";
import { formatMoney } from "../../utils/courseHelpers";
import Footer from "../../components/students/Footer";
import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import EmptySection from "../../components/common/EmptySection";
import useAuthNavigation from "../../hooks/useAuthNavigation";
import { ArrowRight, Check, Clock, Shield } from "../../components/common/Icons";
import { assets } from "../../assets/assets";

const statusStyles = {
  pending: "border-slate-300 bg-slate-100 text-slate-600",
  submitted: "border-amber bg-amber/20 text-amber-800",
  approved: "border-ink bg-ink text-paper",
  rejected: "border-rose-300 bg-rose-50 text-rose-700",
  cancelled: "border-slate-300 bg-slate-100 text-slate-500",
  refunded: "border-indigo-300 bg-indigo-50 text-indigo-700",
};

const statusHints = {
  pending: "Pay the UPI QR using the order number as reference, then upload your screenshot.",
  submitted: "Proof uploaded. Waiting for admin verification.",
  approved: "Payment verified. The course is in your library.",
  rejected: "Proof could not be verified. Submit a clearer screenshot.",
  cancelled: "This order was cancelled. Start a new checkout anytime.",
  refunded: "This payment was refunded.",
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

function Payments() {
  const navigate = useNavigate();
  const { backendUrl } = useAppConfig();
  const { getToken, userData } = useAuth();
  const { refetchEnrollments } = useEnrollments();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("all");
  const [cancelling, setCancelling] = useState(null);
  const { goToLogin } = useAuthNavigation();

  const loadPayments = useCallback(async () => {
    if (!userData) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      const { data } = await axios.get(`${backendUrl}/api/payments/my?limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!data.success) throw new Error(data.message || "Could not load payments");
      setPayments(data.data?.payments || []);
    } catch (loadError) {
      setError(loadError.response?.data?.message || loadError.message);
    } finally {
      setLoading(false);
    }
  }, [backendUrl, getToken, userData]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const visiblePayments = useMemo(() => {
    if (filter === "all") return payments;
    return payments.filter((payment) => payment.status === filter);
  }, [filter, payments]);

  const cancelOrder = async (payment) => {
    setCancelling(payment.orderId);
    try {
      const token = await getToken();
      const { data } = await axios.post(
        `${backendUrl}/api/payments/${payment.orderId}/cancel`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(data.message || "Order cancelled");
      setPayments((current) =>
        current.map((item) =>
          item.orderId === payment.orderId ? data.data.payment : item
        )
      );
      await refetchEnrollments();
    } catch (cancelError) {
      toast.error(cancelError.response?.data?.message || "Could not cancel order");
    } finally {
      setCancelling(null);
    }
  };

  if (!userData) {
    return (
      <>
        <div className="ui-page">
          <EmptySection
            imageSrc={assets.student}
            title="Sign in to see your payments"
            description="Your course orders and verification status are private to your account."
            actionLabel="Sign in"
            onAction={() => goToLogin()}
          />
        </div>
        <Footer />
      </>
    );
  }

  return (
    <>
      <div className="ui-page">
        <header className="border-b border-ink/20 pb-6">
          <p className="eyebrow">Learner / Purchases</p>
          <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
            My payments
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-slate-600">
            Track every paid course order, upload missing proof and see when an
            admin verifies your payment.
          </p>
        </header>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {["all", "pending", "submitted", "approved", "rejected"].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                className={`ui-btn ${
                  filter === value ? "ui-btn-primary" : "ui-btn-ghost"
                } capitalize`}
              >
                {value}
              </button>
            ))}
          </div>
          <button type="button" onClick={loadPayments} className="ui-btn ui-btn-ghost">
            Refresh <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {error ? (
          <div className="mt-6">
            <ErrorState
              title="Could not load payments"
              message={error}
              onRetry={loadPayments}
              backTo="/"
              backLabel="Go home"
            />
          </div>
        ) : loading ? (
          <Loading label="Loading your payments..." compact />
        ) : visiblePayments.length === 0 ? (
          <div className="mt-6">
            <EmptySection
              imageSrc={assets.student}
              title={payments.length === 0 ? "No payments yet" : "No matching orders"}
              description={
                payments.length === 0
                  ? "Browse paid courses and complete checkout to see them here."
                  : "Try another status filter."
              }
              actionLabel={payments.length === 0 ? "Browse courses" : undefined}
              onAction={
                payments.length === 0 ? () => navigate("/course-list") : undefined
              }
            />
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {visiblePayments.map((payment) => {
              const course =
                payment.courseId && typeof payment.courseId === "object"
                  ? payment.courseId
                  : null;
              const courseId = course?._id || payment.courseId;
              const canCancel = ["pending", "submitted", "rejected"].includes(
                payment.status
              );
              return (
                <article key={payment._id} className="ui-card">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className="font-semibold text-ink">
                          {course?.courseTitle || "Course"}
                        </h2>
                        <span
                          className={`ui-badge capitalize border ${statusStyles[payment.status] || ""}`}
                        >
                          {payment.status}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-slate-500">
                        Order / reference {payment.orderId} ·{" "}
                        {formatDate(payment.createdAt)}
                      </p>
                      <p className="mt-3 flex items-center gap-2 text-sm text-slate-600">
                        {payment.status === "approved" ? (
                          <Check className="h-4 w-4 text-ink" />
                        ) : payment.status === "submitted" ? (
                          <Clock className="h-4 w-4 text-amber-700" />
                        ) : (
                          <Shield className="h-4 w-4 text-slate-500" />
                        )}
                        {statusHints[payment.status] || "Payment order recorded."}
                      </p>
                      {payment.reviewNote && (
                        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                          Admin note: {payment.reviewNote}
                        </p>
                      )}
                      {payment.evidence?.url && (
                        <a
                          href={payment.evidence.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-block text-xs font-semibold text-ink underline"
                        >
                          View uploaded screenshot
                        </a>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-semibold text-ink">
                        {formatMoney(payment.amount, payment.currency || "NPR")}
                      </p>
                      {payment.discountPercent > 0 && (
                        <p className="mt-1 text-xs text-slate-500">
                          {payment.discountPercent}% discount applied
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
                    {payment.status === "approved" && courseId ? (
                      <Link to={`/course/${courseId}`} className="ui-btn ui-btn-primary">
                        Go to course <ArrowRight className="h-4 w-4" />
                      </Link>
                    ) : (
                      courseId && (
                        <Link
                          to={`/checkout/${courseId}`}
                          className="ui-btn ui-btn-primary"
                        >
                          {payment.status === "rejected"
                            ? "Submit new proof"
                            : "View checkout"}
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      )
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => cancelOrder(payment)}
                        disabled={cancelling === payment.orderId}
                        className="ui-btn ui-btn-ghost"
                      >
                        Cancel order
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <Footer />
    </>
  );
}

export default Payments;
