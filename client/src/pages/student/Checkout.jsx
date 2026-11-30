import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";

import { useAppConfig } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { useEnrollments } from "../../context/EnrollmentContext";
import { useCourseData } from "../../hooks/useCourseData";
import { currencySymbol, formatMoney } from "../../utils/courseHelpers";
import Footer from "../../components/students/Footer";
import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import useAuthNavigation from "../../hooks/useAuthNavigation";
import EmptySection from "../../components/common/EmptySection";
import { ArrowRight, Check, Clock, Shield } from "../../components/common/Icons";
import { assets } from "../../assets/assets";

const statusStyles = {
  pending: "bg-canvas text-slate-600",
  submitted: "bg-lime text-ink",
  approved: "bg-ink text-paper",
  rejected: "bg-amber-100 text-amber-800",
  cancelled: "bg-canvas text-slate-500",
  refunded: "bg-canvas text-slate-500",
};

function Checkout() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { backendUrl, currency } = useAppConfig();
  const { getToken, userData } = useAuth();
  const { refetchEnrollments } = useEnrollments();
  const { courseData, loading: courseLoading, error: courseError, refetch } = useCourseData(id);

  const [order, setOrder] = useState(null);
  const [config, setConfig] = useState(null);
  const [loadingOrder, setLoadingOrder] = useState(true);
  const [orderError, setOrderError] = useState(null);
  const [alreadyEnrolled, setAlreadyEnrolled] = useState(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [transactionRef, setTransactionRef] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { goToLogin } = useAuthNavigation();
  const approvedNotified = useRef(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const startCheckout = useCallback(async () => {
    if (!userData || !courseData || courseLoading) return;
    setLoadingOrder(true);
    setOrderError(null);
    try {
      const token = await getToken();
      const { data } = await axios.post(
        `${backendUrl}/api/payments/checkout`,
        { courseId: courseData._id },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!data.success) throw new Error(data.message || "Checkout failed.");

      if (data.data.alreadyEnrolled) {
        setAlreadyEnrolled(true);
      } else if (!data.data.requiresPayment) {
        navigate(`/course/${courseData._id}`, { replace: true });
        toast.info("This course is free. Enroll from the course page.");
      } else {
        setOrder(data.data.order);
        setConfig(data.data.config);
      }
    } catch (error) {
      setOrderError(error.response?.data?.message || error.message);
    } finally {
      setLoadingOrder(false);
    }
  }, [backendUrl, courseData, courseLoading, getToken, navigate, userData]);

  useEffect(() => {
    startCheckout();
  }, [startCheckout]);

  // Keep the learner's screen in sync with the admin's verification decision.
  useEffect(() => {
    if (!order || ["approved", "cancelled", "refunded"].includes(order.status)) return undefined;

    const refresh = async () => {
      try {
        const { data } = await axios.get(`${backendUrl}/api/payments/${order.orderId}`);
        if (!data.success) return;
        const latest = data.data.payment;
        setOrder((previous) => (previous?.orderId === latest.orderId ? latest : previous));
        if (latest.status === "approved" && !approvedNotified.current) {
          approvedNotified.current = true;
          toast.success("Payment verified! You can start learning now.");
          refetchEnrollments();
        }
      } catch {
        // A transient network error should not interrupt the checkout screen.
      }
    };

    const timer = setInterval(refresh, 10000);
    return () => clearInterval(timer);
  }, [backendUrl, order, refetchEnrollments]);

  // The reference is prefilled so the learner cannot miss the one value the
  // admin uses to match a screenshot to this order.
  useEffect(() => {
    if (order?.orderId) setTransactionRef(order.orderId);
  }, [order?.orderId]);

  const onSelectFile = (event) => {
    const next = event.target.files?.[0] || null;
    if (!next) return;
    if (!/^image\/(jpeg|png|webp)$/.test(next.type)) {
      toast.error("Choose a JPG, PNG or WEBP screenshot.");
      return;
    }
    if (next.size > 4 * 1024 * 1024) {
      toast.error("The screenshot must be smaller than 4 MB.");
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFile(next);
    setPreview(URL.createObjectURL(next));
  };

  const submitProof = async (event) => {
    event.preventDefault();
    if (!file) {
      toast.error("Attach the payment screenshot first.");
      return;
    }
    if (transactionRef.trim().toUpperCase() !== order.orderId.toUpperCase()) {
      toast.error(`Use ${order.orderId} as the payment reference.`);
      return;
    }
    setSubmitting(true);
    try {
      const token = await getToken();
      const body = new FormData();
      body.append("screenshot", file);
      if (transactionRef.trim()) body.append("transactionRef", transactionRef.trim());
      if (note.trim()) body.append("note", note.trim());

      const { data } = await axios.post(
        `${backendUrl}/api/payments/${order.orderId}/evidence`,
        body,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!data.success) throw new Error(data.message);
      setOrder(data.data.payment);
      setFile(null);
      setPreview("");
      toast.success(data.message);
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const copy = async (value, label) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Could not copy. Select the text and copy manually.");
    }
  };

  const displayCurrency = config?.currency || currency;
  const amountLabel = useMemo(
    () => formatMoney(config?.amount ?? courseData?.coursePrice ?? 0, displayCurrency),
    [config, courseData, displayCurrency]
  );
  const status = order?.status || "pending";

  if (!userData) {
    return (
      <>
        <div className="ui-page">
          <EmptySection
            imageSrc={assets.cat_pana}
            title="Sign in to continue"
            description="Your payment and enrollment are tied to your account."
            actionLabel="Sign in"
            onAction={() => goToLogin()}
          />
        </div>
        <Footer />
      </>
    );
  }

  if (courseLoading && !courseData) return <Loading label="Preparing checkout..." />;

  if (courseError || !courseData) {
    return (
      <>
        <div className="ui-page">
          <ErrorState
            title="Could not load this course"
            message={courseError || "The course is not available."}
            onRetry={refetch}
            backTo="/course-list"
            backLabel="Browse courses"
          />
        </div>
        <Footer />
      </>
    );
  }

  return (
    <>
      <div className="paper-grid border-b border-line px-4 pb-16 pt-10 sm:px-8 md:px-16 lg:px-20">
        <div className="mx-auto max-w-6xl">
          <p className="mono inline-flex items-center gap-2 text-xs uppercase tracking-[0.08em] text-slate-500">
            <Link to={`/course/${courseData._id}`} className="hover:text-accent">
              {courseData.courseTitle}
            </Link>
            <span className="text-accent">/</span>
            <span>Secure checkout</span>
          </p>

          <header className="mt-6 flex flex-wrap items-end justify-between gap-5 border-b border-ink/20 pb-6">
            <div>
              <p className="eyebrow">Payment / Manual verification</p>
              <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
                Complete your enrollment
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
                Scan the QR code, add your order number as the payment reference,
                then upload the confirmation screenshot. An admin unlocks the
                course only after verifying it.
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                Amount due
              </p>
              <p className="display mt-1 text-4xl font-semibold text-ink">{amountLabel}</p>
            </div>
          </header>

          {loadingOrder ? (
            <Loading label="Creating your payment order..." compact />
          ) : orderError ? (
            <div className="mt-6">
              <ErrorState
                title="Checkout is unavailable"
                message={orderError}
                onRetry={startCheckout}
                backTo={`/course/${courseData._id}`}
                backLabel="Back to course"
              />
            </div>
          ) : alreadyEnrolled ? (
            <div className="ui-card mt-6 flex flex-wrap items-center justify-between gap-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-ink bg-lime text-ink">
                  <Check className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="display text-2xl font-semibold text-ink">
                    You are already enrolled
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Your access to this course is active.
                  </p>
                </div>
              </div>
              <Link to={`/player/${courseData._id}`} className="ui-btn ui-btn-primary">
                Continue learning <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
              <section className="space-y-5">
                <article className="ui-card">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center border border-ink bg-ink font-mono text-sm text-paper">
                        1
                      </span>
                      <h2 className="ui-section-title">Scan and pay</h2>
                    </div>
                    <span
                      className={`ui-badge ${statusStyles[status] || statusStyles.pending}`}
                    >
                      {status}
                    </span>
                  </div>

                  <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-start">
                    <div className="shrink-0 border border-ink bg-white p-3">
                      {config?.qrDataUrl || config?.qrImageUrl ? (
                        <img
                          src={config.qrDataUrl || config.qrImageUrl}
                          alt={`QR code to pay ${amountLabel}`}
                          className="h-44 w-44 object-contain"
                        />
                      ) : (
                        <div className="flex h-44 w-44 items-center justify-center text-center text-xs text-[#475569]">
                          QR code is being configured by the admin.
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-3 text-sm">
                      {config?.upiId && (
                        <button
                          type="button"
                          onClick={() => copy(config.upiId, "UPI ID")}
                          className="w-full border border-ink/20 bg-canvas px-4 py-3 text-left transition-colors hover:border-ink"
                        >
                          <span className="mono block text-xs uppercase tracking-[0.08em] text-slate-500">
                            UPI ID
                          </span>
                          <span className="mt-1 flex items-center justify-between gap-2 font-mono font-semibold text-ink">
                            {config.upiId}
                            <span className="text-xs text-accent">Copy</span>
                          </span>
                        </button>
                      )}
                      {config?.accountName && (
                        <div className="border border-ink/20 px-4 py-3">
                          <span className="mono block text-xs uppercase tracking-[0.08em] text-slate-500">
                            Account
                          </span>
                          <span className="mt-1 block font-medium text-ink">
                            {config.accountName}
                            {config.bankName ? ` · ${config.bankName}` : ""}
                          </span>
                        </div>
                      )}
                      {order?.orderId && (
                        <button
                          type="button"
                          onClick={() => copy(order.orderId, "Order number")}
                          className="w-full border border-ink/20 bg-canvas px-4 py-3 text-left transition-colors hover:border-ink"
                        >
                          <span className="mono block text-xs uppercase tracking-[0.08em] text-slate-500">
                            Order number / payment reference
                          </span>
                          <span className="mt-1 flex items-center justify-between gap-2 font-mono font-semibold text-ink">
                            {order.orderId}
                            <span className="text-xs text-accent">Copy</span>
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {order?.orderId && (
                    <div className="mt-5 border border-ink bg-lime/20 px-4 py-3 text-sm text-ink">
                      <strong>Important:</strong> in your UPI app&apos;s note,
                      remarks or reference field, enter{" "}
                      <button
                        type="button"
                        onClick={() => copy(order.orderId, "Payment reference")}
                        className="font-mono font-semibold underline decoration-ink/40 underline-offset-2 hover:decoration-ink"
                      >
                        {order.orderId}
                      </button>
                      . The QR already prefills it — confirm before you pay.
                    </div>
                  )}

                  {config?.instructions && (
                    <p className="mt-5 border-t border-line pt-4 text-sm leading-relaxed text-slate-600">
                      {config.instructions}
                    </p>
                  )}
                </article>

                <article className="ui-card">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center border border-ink bg-ink font-mono text-sm text-paper">
                      2
                    </span>
                    <h2 className="ui-section-title">Upload payment proof</h2>
                  </div>

                  {status === "approved" ? (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border border-ink bg-lime p-4">
                      <div>
                        <p className="font-semibold text-ink">Payment verified</p>
                        <p className="mt-1 text-sm text-ink/70">
                          {order.reviewNote || "Your enrollment is now active."}
                        </p>
                      </div>
                      <Link to={`/player/${courseData._id}`} className="ui-btn ui-btn-primary">
                        Start learning <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  ) : (
                    <form onSubmit={submitProof} className="mt-5 space-y-4">
                      {status === "rejected" && (
                        <div className="border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                          <strong>Proof needs attention:</strong>{" "}
                          {order.reviewNote || "Please upload a clearer screenshot."}
                        </div>
                      )}

                      {status === "submitted" && (
                        <div className="border border-ink/20 bg-canvas px-4 py-3 text-sm text-slate-600">
                          <strong>Waiting for admin verification.</strong> Your
                          course stays locked until an admin approves this proof.
                        </div>
                      )}

                      <div>
                        <label htmlFor="payment-proof" className="ui-label">
                          Payment screenshot *
                        </label>
                        <input
                          id="payment-proof"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={onSelectFile}
                          className="ui-input"
                        />
                        <p className="mt-1.5 text-xs text-slate-500">
                          JPG, PNG or WEBP, up to 4 MB. Show the UPI success screen.
                        </p>
                      </div>

                      {preview && (
                        <img
                          src={preview}
                          alt="Payment screenshot preview"
                          className="max-h-64 w-full border border-ink/20 object-contain"
                        />
                      )}

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="transaction-ref" className="ui-label">
                            Payment reference (order number) *
                          </label>
                          <input
                            id="transaction-ref"
                            value={transactionRef}
                            onChange={(event) => setTransactionRef(event.target.value)}
                            placeholder={order?.orderId || "GG-YYYYMMDD-XXXXXXXX"}
                            maxLength={100}
                            required
                            className="ui-input"
                          />
                          <p className="mt-1.5 text-xs text-slate-500">
                            Must match the order number above.
                          </p>
                        </div>
                        <div>
                          <label htmlFor="payment-note" className="ui-label">
                            Note (optional)
                          </label>
                          <input
                            id="payment-note"
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                            placeholder="Anything the admin should know"
                            maxLength={500}
                            className="ui-input"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting || !["pending", "submitted", "rejected"].includes(status)}
                        className="ui-btn ui-btn-primary w-full py-3 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {submitting
                          ? "Uploading..."
                          : status === "rejected"
                            ? "Resend payment proof"
                            : status === "submitted"
                              ? "Replace screenshot"
                              : "Submit for verification"}
                        {!submitting && <ArrowRight className="h-4 w-4" />}
                      </button>
                    </form>
                  )}
                </article>
              </section>

              <aside className="space-y-5">
                <div className="ui-card">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center border border-ink bg-ink font-mono text-sm text-paper">
                      3
                    </span>
                    <h2 className="ui-section-title">Admin verification</h2>
                  </div>
                  <ul className="mt-4 space-y-3 text-sm text-slate-600">
                    {[
                      "We match the order number in your reference field and screenshot.",
                      "Only an admin can approve it; approval activates your enrollment.",
                      "If anything looks wrong, you can resubmit a new screenshot.",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                        {item}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-5 flex items-center gap-2 border-t border-line pt-4 font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                    <Clock className="h-3.5 w-3.5" /> Status updates automatically
                  </div>
                </div>

                <div className="ui-card">
                  <h2 className="ui-section-title">Order summary</h2>
                  <div className="mt-4 flex gap-4 border-b border-line pb-4">
                    {courseData.courseThumbnail && (
                      <img
                        src={courseData.courseThumbnail}
                        alt=""
                        className="h-16 w-24 border border-ink/15 object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold leading-snug text-ink">
                        {courseData.courseTitle}
                      </p>
                      <p className="mono mt-1 text-xs uppercase tracking-[0.08em] text-slate-500">
                        {currencySymbol(displayCurrency)} · one-time payment
                      </p>
                    </div>
                  </div>
                  <dl className="mt-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">List price</dt>
                      <dd className="font-medium text-ink">
                        {formatMoney(
                          config?.originalAmount ?? courseData.coursePrice ?? 0,
                          displayCurrency
                        )}
                      </dd>
                    </div>
                    {Number(config?.discountPercent || courseData.discount) > 0 && (
                      <div className="flex justify-between text-accent">
                        <dt>Discount</dt>
                        <dd>
                          −{config?.discountPercent ?? courseData.discount}%
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-line pt-2 font-semibold">
                      <dt>Total</dt>
                      <dd>{amountLabel}</dd>
                    </div>
                  </dl>
                </div>

                <div className="flex items-start gap-3 border border-ink/20 bg-canvas p-4">
                  <Shield className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <p className="text-xs leading-relaxed text-slate-600">
                    Only an admin can approve your payment. Course videos remain
                    locked until verification succeeds.
                  </p>
                </div>
              </aside>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}

export default Checkout;
