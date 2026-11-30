import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import { useAppConfig } from "../../context/AppContext";
import Footer from "../../components/students/Footer";
import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import EmptySection from "../../components/common/EmptySection";
import useAuthNavigation from "../../hooks/useAuthNavigation";
import { ArrowRight, Certificate, Check } from "../../components/common/Icons";
import { assets } from "../../assets/assets";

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

function CertificatesPage() {
  const navigate = useNavigate();
  const { backendUrl } = useAppConfig();
  const { user, getToken, apiRequest } = useAuth();
  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(Boolean(user));
  const [error, setError] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const { goToLogin } = useAuthNavigation();

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return undefined;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const token = await getToken();
        const { data } = await axios.get(`${backendUrl}/api/certificates/mine`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!data.success) throw new Error(data.message || "Could not load certificates");
        if (active) setCertificates(data.data.certificates || []);
      } catch (error) {
        if (active) {
          setError(error.response?.data?.message || error.message);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [user, getToken, backendUrl]);

  const downloadPdf = async (certificate) => {
    const certificateNumber =
      certificate.displayId || certificate.certificateId;
    if (!certificateNumber || downloadingId) return;
    setDownloadingId(certificateNumber);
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
      setDownloadingId(null);
    }
  };

  return (
    <>
      <div className="ui-page">
        <header className="flex flex-wrap items-end justify-between gap-5 border-b border-ink/20 pb-6">
          <div>
            <p className="eyebrow">Account / Proof of work</p>
            <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
              My certificates
            </h1>
            <p className="mt-3 text-sm text-slate-600">
              Earned after 70% lecture completion and a passing quiz score.
            </p>
          </div>
          <Link to="/verify-certificate" className="ui-btn ui-btn-ghost">
            Verify an ID <ArrowRight className="h-4 w-4" />
          </Link>
        </header>

        {!user ? (
          <div className="ui-card mt-6">
            <EmptySection
              imageSrc={assets.student}
              title="Sign in to view certificates"
              description="Your certificates are linked to your learning account."
              actionLabel="Sign in"
              onAction={() => goToLogin()}
            />
          </div>
        ) : loading ? (
          <Loading label="Loading certificates..." compact />
        ) : error ? (
          <div className="mt-6">
            <ErrorState
              title="Could not load certificates"
              message={error}
              onRetry={() => window.location.reload()}
              backTo="/my-enrollments"
              backLabel="My enrollments"
            />
          </div>
        ) : certificates.length === 0 ? (
          <div className="ui-card mt-6">
            <EmptySection
              imageSrc={assets.cat_pana}
              title="No certificates yet"
              description="Complete a course with 70% progress and a passing quiz score to earn one."
              actionLabel="Continue learning"
              onAction={() => navigate("/my-enrollments")}
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {certificates.map((certificate) => {
              const certificateNumber =
                certificate.displayId || certificate.certificateId;
              const progress = Math.max(
                0,
                Math.min(100, Number(certificate.progressPercent) || 0)
              );
              const busy = downloadingId === certificateNumber;
              return (
                <div
                  key={certificate.certificateId || certificateNumber}
                  className="ui-card ui-card-hover group"
                >
                  <Link
                    to={`/certificate/${encodeURIComponent(certificateNumber)}`}
                    className="block"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="ui-badge border-ink bg-lime text-ink">
                        <Check className="mr-1 h-3 w-3" /> Verified
                      </span>
                      <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent" />
                    </div>
                    <div className="mt-4 flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-ink/20 bg-lime text-ink">
                        <Certificate className="h-4 w-4" />
                      </span>
                      <p className="display text-xl font-semibold leading-tight text-ink">
                        {certificate.courseTitle}
                      </p>
                    </div>
                    <p className="mono mt-3 text-xs uppercase tracking-[0.08em] text-slate-500">
                      Issued {new Date(certificate.issuedAt).toLocaleDateString()} ·
                      Quiz {certificate.quizScore}%
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
                      <span className="mono text-xs font-bold tracking-[0.1em] text-accent">
                        No. {certificateNumber}
                      </span>
                      <span className="mono text-[11px] uppercase tracking-[0.08em] text-slate-500 group-hover:text-accent">
                        View certificate
                      </span>
                    </div>
                  </Link>

                  <div className="mt-4 border-t border-line pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                        Course progress
                      </span>
                      <span className="font-mono text-xs font-semibold text-ink">
                        {progress}%
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full bg-canvas">
                      <div
                        className="h-full bg-accent"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {certificate.courseId && (
                        <Link
                          to={`/player/${certificate.courseId}`}
                          className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                        >
                          Resume course <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadPdf(certificate)}
                        disabled={busy}
                        className="ui-btn ui-btn-soft px-3 py-1.5 text-xs"
                      >
                        {busy ? "Preparing PDF..." : "Download PDF"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <Footer />
    </>
  );
}

export default CertificatesPage;
