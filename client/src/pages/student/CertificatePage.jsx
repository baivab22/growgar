import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { useAppConfig } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import Footer from "../../components/students/Footer";
import {
  ArrowRight,
  Certificate,
  Check,
  Close,
  Shield,
} from "../../components/common/Icons";
import { assets } from "../../assets/assets";

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const formatDate = (value) =>
  value ? dateFormatter.format(new Date(value)) : "—";

// Auth-protected PDF responses are blobs, so API errors need to be decoded
// from the blob body instead of being read as a normal JSON response.
const readBlobError = async (error) => {
  const body = error?.response?.data;
  if (body instanceof Blob) {
    try {
      const parsed = JSON.parse(await body.text());
      return parsed.message || "Could not download the certificate PDF.";
    } catch {
      return "Could not download the certificate PDF.";
    }
  }
  return error?.message || "Could not download the certificate PDF.";
};

const savePdfBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};

// Older certificates keep their original ID in the database; every certificate
// now has a six-digit displayId that is safe to print and share.
const publicId = (certificate) =>
  certificate?.displayId || certificate?.certificateId || "";

function CertificateSheet({ certificate }) {
  const details = [
    ["Date of issue", formatDate(certificate.issuedAt), "Issued by Growgar"],
    ["Course progress", `${certificate.progressPercent}%`, "70% required"],
    ["Assessment score", `${certificate.quizScore}%`, "70% to pass"],
    ["Document status", "Verified", "Valid record"],
  ];

  return (
    <article className="certificate-sheet print-area relative isolate overflow-hidden border-2 border-[color:var(--cert-ink)] bg-[color:var(--cert-paper)] text-[color:var(--cert-ink)]">
      <div
        aria-hidden="true"
        data-certificate-frame
        className="pointer-events-none absolute inset-3 border border-dashed border-[color:var(--cert-ink-25)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border border-[color:var(--cert-accent-20)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-24 h-72 w-72 rounded-full border border-[color:var(--cert-brand-15)]"
      />

      <div className="relative flex min-h-[440px] flex-col px-5 py-5 sm:px-9 sm:py-8 md:min-h-[510px] md:px-12 md:py-9">
        <header className="flex items-start justify-between gap-4 border-b border-[color:var(--cert-ink-15)] pb-4 sm:pb-5">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={assets.growgarLogo}
              alt="Growgar"
              className="brand-logo h-10 w-auto sm:h-12"
            />
            <span className="hidden h-7 w-px bg-[color:var(--cert-ink-20)] sm:block" />
            <div className="hidden sm:block">
              <p className="font-display text-sm font-semibold leading-none">
                growgar<span className="text-[color:var(--cert-accent-bright)]">.</span>
              </p>
              <p className="mono mt-1 text-[10px] uppercase tracking-[0.14em] text-[color:var(--cert-muted)]">
                Learning platform
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="mono text-[11px] font-bold uppercase tracking-[0.16em] text-[color:var(--cert-accent)] sm:text-xs">
              Certificate of completion
            </p>
            <p className="mono mt-1 text-[10px] uppercase tracking-[0.12em] text-[color:var(--cert-muted)]">
              Official proof of achievement
            </p>
          </div>
        </header>

        <div className="flex flex-1 flex-col items-center justify-center py-5 text-center sm:py-6">
          <p className="mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[color:var(--cert-accent)] sm:text-[12px]">
            This is to certify that
          </p>
          <h2 className="display mt-2 max-w-full break-words text-3xl font-bold leading-tight sm:text-4xl md:text-[44px]">
            {certificate.learnerName}
          </h2>
          <span
            aria-hidden="true"
            className="mt-2 block h-px w-32 bg-[color:var(--cert-ink-30)] sm:w-44"
          />
          <p className="mt-4 text-xs text-[color:var(--cert-muted)] sm:text-sm">
            has successfully completed the course
          </p>
          <h3 className="display mt-1 max-w-2xl text-xl font-semibold leading-snug text-[color:var(--cert-accent-bright)] sm:text-2xl md:text-3xl">
            {certificate.courseTitle}
          </h3>
          <p className="mt-4 max-w-3xl text-[12px] leading-relaxed text-[color:var(--cert-muted)] sm:text-xs">
            This certificate is awarded in recognition of consistent
            participation, completion of the required lessons and a successful
            result in the end-of-course assessment. It confirms the learner&apos;s
            achievement as recorded by Growgar on the date shown below.
          </p>
          <p className="mt-2 max-w-3xl text-[12px] leading-relaxed text-[color:var(--cert-muted)] sm:text-xs">
            The details in the achievement record come directly from the
            learner&apos;s course progress and assessment history. This document
            may be verified at any time using the six-digit certificate number.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-[color:var(--cert-ink-15)] py-4 sm:grid-cols-4 sm:gap-0">
          {details.map(([label, value, helper], index) => (
            <div
              key={label}
              className={`text-center ${
                index > 0 ? "sm:border-l sm:border-[color:var(--cert-ink-15)]" : ""
              } ${index === 2 ? "border-l border-[color:var(--cert-ink-15)] sm:border-l" : ""}`}
            >
              <p className="mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--cert-muted)]">
                {label}
              </p>
              <p className="display mt-1 text-base font-semibold sm:text-lg">
                {value}
              </p>
              <p className="mono mt-0.5 text-[10px] text-[color:var(--cert-muted)]">{helper}</p>
            </div>
          ))}
        </div>

        <footer className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="text-center sm:text-left">
            <p className="font-display text-xl italic leading-none sm:text-2xl">
              Growgar
            </p>
            <p
              aria-hidden="true"
              className="mx-auto mt-1 h-px w-32 bg-[color:var(--cert-ink-40)] sm:mx-0 sm:w-40"
            />
            <p className="mono mt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--cert-muted)]">
              Learning team · Authorised signatory
            </p>
          </div>

          <div className="flex min-w-0 flex-col items-center text-center sm:flex-1">
            {certificate.instructorSignature && (
              <img
                src={certificate.instructorSignature}
                alt={`${certificate.instructorName || "Instructor"} signature`}
                className="h-12 w-auto max-w-[200px] object-contain"
              />
            )}
            <p
              aria-hidden="true"
              className="mt-1 h-px w-32 bg-[color:var(--cert-ink-40)] sm:w-40"
            />
            <p className="mt-1.5 max-w-full truncate text-sm font-semibold">
              {certificate.instructorName || "Growgar Instructor"}
            </p>
            <p className="mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--cert-muted)]">
              Course instructor
            </p>
          </div>

          <div
            aria-hidden="true"
            className="hidden h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full border-2 border-[color:var(--cert-accent-bright)] bg-[color:var(--cert-highlight-40)] text-center sm:flex"
          >
            <Shield className="h-5 w-5 text-[color:var(--cert-accent)]" />
            <span className="mono mt-0.5 text-[9px] font-bold tracking-[0.1em]">
              VERIFIED
            </span>
          </div>

          <div className="text-center sm:text-right">
            <p className="mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--cert-muted)]">
              Certificate number
            </p>
            <p className="mono mt-1 text-lg font-bold tracking-[0.14em] sm:text-2xl">
              {publicId(certificate)}
            </p>
            <p className="mono mt-1 text-[10px] text-[color:var(--cert-muted)]">
              Verify at /verify-certificate
            </p>
          </div>
        </footer>
      </div>
    </article>
  );
}

function CertificatePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { backendUrl } = useAppConfig();
  const { apiRequest } = useAuth();
  const [lookupId, setLookupId] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!id) return undefined;

    let active = true;
    setLoading(true);
    axios
      .get(`${backendUrl}/api/certificates/verify/${encodeURIComponent(id)}`)
      .then(({ data }) => {
        if (!active) return;
        if (!data?.success) {
          setResult({ valid: false, reason: data?.message || "Could not verify certificate." });
          return;
        }
        setResult(data.data);
      })
      .catch((error) => {
        if (active) {
          setResult({
            valid: false,
            reason:
              error.response?.data?.message || "Could not verify certificate.",
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, backendUrl]);

  const certificate = result?.certificate;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(publicId(certificate));
      toast.success("Certificate ID copied");
    } catch {
      toast.error("Could not copy the certificate ID");
    }
  };

  const downloadPdf = async () => {
    const certificateNumber = publicId(certificate);
    if (!certificateNumber || downloading) return;
    setDownloading(true);
    try {
      const response = await apiRequest(
        `/api/certificates/${encodeURIComponent(certificateNumber)}/pdf`,
        { responseType: "blob" }
      );
      const blob =
        response?.data instanceof Blob
          ? response.data
          : new Blob([response?.data], { type: "application/pdf" });
      savePdfBlob(blob, `growgar-certificate-${certificateNumber}.pdf`);
      toast.success("Certificate PDF downloaded");
    } catch (error) {
      toast.error(await readBlobError(error));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <div className="certificate-page paper-grid min-h-[70vh] border-b border-line px-4 py-10 sm:px-8 md:px-16 lg:px-20">
        <div className="mx-auto max-w-5xl">
          <div className="no-print">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="eyebrow">Trust / Verification</p>
                <h1 className="display mt-3 text-4xl font-semibold leading-tight text-ink md:text-5xl">
                  Certificate verification
                </h1>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600 md:text-base">
                  Enter a certificate ID to confirm it was issued by Growgar and
                  that the learner completed the course.
                </p>
              </div>
              <Link to="/certificates" className="ui-btn ui-btn-ghost">
                My certificates <ArrowRight className="h-4 w-4" />
              </Link>
            </header>

            {!id && (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (lookupId.trim()) {
                    navigate(
                      `/verify-certificate/${encodeURIComponent(lookupId.trim())}`
                    );
                  }
                }}
                className="mt-8 flex max-w-2xl flex-col gap-3 sm:flex-row"
              >
                <label htmlFor="certificate-id" className="sr-only">
                  Certificate ID
                </label>
                <input
                  id="certificate-id"
                  type="text"
                  required
                  value={lookupId}
                  onChange={(event) => setLookupId(event.target.value)}
                  placeholder="123456"
                  className="ui-input flex-1"
                />
                <button type="submit" className="ui-btn ui-btn-primary">
                  Verify <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {loading && (
              <div className="mt-8 flex items-center gap-3 border border-ink/20 bg-card p-4">
                <span className="h-2 w-2 animate-blink bg-accent" />
                <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                  Verifying certificate...
                </p>
              </div>
            )}

            {!loading && result && (
              <div
                role="status"
                className={`mt-8 flex items-start gap-3 border p-4 text-sm ${
                  result.valid
                    ? "border-ink bg-lime text-ink"
                    : "border-accent bg-ember-50 text-accent-dark"
                }`}
              >
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current">
                  {result.valid ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Close className="h-3.5 w-3.5" />
                  )}
                </span>
                <div>
                  <p className="font-semibold">
                    {result.valid
                      ? "Verified certificate"
                      : "Certificate not verified"}
                  </p>
                  <p className="mt-0.5 text-xs opacity-80">
                    {result.valid
                      ? "This learner completed the course and earned this certificate."
                      : result.reason || "This certificate is not valid."}
                  </p>
                </div>
                {!result.valid && id && (
                  <Link
                    to="/verify-certificate"
                    className="ml-auto shrink-0 font-mono text-xs underline underline-offset-4"
                  >
                    Try another ID
                  </Link>
                )}
              </div>
            )}
          </div>

          {certificate && !loading && (
            <>
              <div className="mt-8">
                <CertificateSheet certificate={certificate} />
              </div>
              <div className="no-print mt-6 flex flex-col items-center justify-between gap-4 sm:flex-row">
                <p className="mono text-xs text-slate-500">
                  <Certificate className="mr-1.5 inline h-3.5 w-3.5" />
                  Single-page PDF · A4 landscape
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={copyId}
                    className="ui-btn ui-btn-ghost"
                  >
                    Copy ID
                  </button>
                  <button
                    type="button"
                    onClick={downloadPdf}
                    disabled={downloading}
                    className="ui-btn ui-btn-soft"
                  >
                    {downloading ? "Preparing PDF..." : "Download PDF"}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="ui-btn ui-btn-primary"
                  >
                    Print / Save as PDF <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="no-print">
        <Footer />
      </div>
    </>
  );
}

export default CertificatePage;
