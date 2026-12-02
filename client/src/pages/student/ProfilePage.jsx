import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import Footer from "../../components/students/Footer";
import { ArrowRight, Check, Lock } from "../../components/common/Icons";
import { roleLabel } from "../../utils/permissions";

const MAX_BIO_LENGTH = 500;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function Field({ label, id, children, hint }) {
  return (
    <div>
      <label htmlFor={id} className="ui-label">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs leading-relaxed text-slate-500">{hint}</p>}
    </div>
  );
}

function CameraIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 8.5h3l1.4-2h7.2l1.4 2h3v10H4z" />
      <circle cx="12" cy="13.5" r="3.2" />
    </svg>
  );
}

function ProfilePage() {
  const {
    user,
    userData,
    role,
    isEducator,
    isStudent,
    updateProfile,
    uploadSignature,
    changePassword,
  } = useAuth();
  const profile = userData || user;

  const [name, setName] = useState(profile?.name || "");
  const [imageUrl, setImageUrl] = useState(profile?.imageUrl || "");
  const [bio, setBio] = useState(profile?.bio || "");
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState(profile?.imageUrl || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [signatureFile, setSignatureFile] = useState(null);
  const [signaturePreview, setSignaturePreview] = useState(
    profile?.signatureUrl || ""
  );
  const [savingSignature, setSavingSignature] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setName(profile?.name || "");
    setImageUrl(profile?.imageUrl || "");
    setBio(profile?.bio || "");
    setPreview(profile?.imageUrl || "");
    setImage(null);
  }, [profile?.name, profile?.imageUrl, profile?.bio]);

  useEffect(() => {
    setSignatureFile(null);
    setSignaturePreview(profile?.signatureUrl || "");
  }, [profile?.signatureUrl]);

  useEffect(
    () => () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    },
    [preview]
  );

  useEffect(
    () => () => {
      if (signaturePreview?.startsWith("blob:")) URL.revokeObjectURL(signaturePreview);
    },
    [signaturePreview]
  );

  const initials =
    (name || "U")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "U";

  const handleFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      toast.error("Choose a JPG, PNG, WEBP or GIF image.");
      event.target.value = "";
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("The photo must be smaller than 4 MB.");
      event.target.value = "";
      return;
    }
    setImage(file);
    setPreview(URL.createObjectURL(file));
  };

  // Signature photographs print on course certificates, so they are capped
  // at 2 MB to match the server's limit for inline storage.
  const handleSignatureFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      toast.error("Choose a JPG, PNG, WEBP or GIF image.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("The signature photograph must be smaller than 2 MB.");
      event.target.value = "";
      return;
    }
    setSignatureFile(file);
    setSignaturePreview(URL.createObjectURL(file));
  };

  const handleSignatureSubmit = async (event) => {
    event.preventDefault();
    if (!signatureFile) {
      toast.error("Choose a signature photograph first.");
      return;
    }
    setSavingSignature(true);
    try {
      const data = await uploadSignature(signatureFile);
      setSignatureFile(null);
      setSignaturePreview(data?.data?.user?.signatureUrl || signaturePreview);
      toast.success(data?.message || "Signature photograph saved.");
    } catch (error) {
      toast.error(error.message || "Could not save the signature photograph");
    } finally {
      setSavingSignature(false);
    }
  };

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    if (bio.length > MAX_BIO_LENGTH) {
      toast.error(`Bio must be ${MAX_BIO_LENGTH} characters or fewer.`);
      return;
    }
    setSavingProfile(true);
    try {
      const data = await updateProfile(
        image ? { image, name, bio } : { name, imageUrl, bio }
      );
      const updated = data?.data?.user;
      if (updated) {
        setName(updated.name || "");
        setImageUrl(updated.imageUrl || "");
        setBio(updated.bio || "");
        setPreview(updated.imageUrl || "");
        setImage(null);
      }
      toast.success(data?.message || "Profile updated.");
    } catch (error) {
      toast.error(error.message || "Could not update profile");
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }
    setSavingPassword(true);
    try {
      const data = await changePassword({ currentPassword, newPassword });
      toast.success(data?.message || "Password changed successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      toast.error(error.message || "Could not change password");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <>
      <div className="ui-page">
        <header className="flex flex-wrap items-end justify-between gap-5 border-b border-line pb-6">
          <div>
            <p className="eyebrow">Account / Settings</p>
            <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
              My profile
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
              Update your photo and bio.{" "}
              {isEducator
                ? "Educator profiles appear on every course you teach, and your signature photograph is printed on their certificates."
                : "These details appear across your learning dashboard."}
            </p>
          </div>
          {isStudent && (
            <Link to="/my-enrollments" className="ui-btn ui-btn-ghost">
              My learning <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </header>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <section className="ui-card p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="ui-section-title">Profile details</h2>
                <p className="mt-1 text-xs text-slate-500">
                  JPG, PNG, WEBP or GIF up to 4 MB.
                </p>
              </div>
              <span className="ui-badge bg-lime text-cobalt">
                {roleLabel(role)}
              </span>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-4 rounded-card bg-paper p-4">
              <div className="relative shrink-0">
                {preview ? (
                  <img
                    src={preview}
                    alt="Profile preview"
                    className="h-20 w-20 rounded-full border-2 border-cobalt/20 object-cover shadow-soft"
                  />
                ) : (
                  <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-cobalt/20 bg-ink font-display text-2xl font-semibold text-paper shadow-soft">
                    {initials}
                  </span>
                )}
                <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-paper bg-cobalt text-white shadow-accent">
                  <CameraIcon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <label htmlFor="profile-image" className="ui-btn ui-btn-ghost cursor-pointer">
                  Choose photo
                </label>
                <input
                  id="profile-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleFile}
                  className="sr-only"
                />
                <p className="mono mt-2 truncate text-xs uppercase tracking-[0.08em] text-slate-500">
                  {profile?.email || "Your account"}
                </p>
              </div>
            </div>

            <form onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
              <Field label="Name" id="profile-name">
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ada Lovelace"
                  className="ui-input"
                />
              </Field>

              <Field
                label={isEducator ? "Educator bio" : "About you"}
                id="profile-bio"
                hint={
                  isEducator
                    ? "Shown on your course pages and educator cards."
                    : "A short introduction for your Growgar profile."
                }
              >
                <textarea
                  id="profile-bio"
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                  maxLength={MAX_BIO_LENGTH}
                  rows={4}
                  placeholder={
                    isEducator
                      ? "I build practical courses that help learners ship real projects..."
                      : "Tell the community a little about yourself..."
                  }
                  className="ui-input min-h-[112px] resize-y leading-relaxed"
                />
                <div className="mt-1 flex justify-end">
                  <span
                    className={`mono text-[11px] ${
                      bio.length >= MAX_BIO_LENGTH ? "text-danger" : "text-slate-400"
                    }`}
                  >
                    {bio.length}/{MAX_BIO_LENGTH}
                  </span>
                </div>
              </Field>

              <Field
                label="Image URL"
                id="profile-image-url"
                hint="Use a direct image link, or choose a photo above."
              >
                <input
                  id="profile-image-url"
                  type="url"
                  value={imageUrl}
                  onChange={(event) => setImageUrl(event.target.value)}
                  placeholder="https://example.com/avatar.jpg"
                  className="ui-input"
                />
              </Field>

              <button
                type="submit"
                disabled={savingProfile}
                className="ui-btn ui-btn-primary w-full py-3"
              >
                {savingProfile ? "Saving..." : "Save profile"}
                {!savingProfile && <Check className="h-4 w-4" />}
              </button>
            </form>
          </section>

          <section className="ui-card p-6">
            <h2 className="ui-section-title">Change password</h2>
            <p className="mt-2 text-sm text-slate-600">
              Choose a new password of at least six characters.
            </p>
            <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
              <Field label="Current password" id="current-password">
                <input
                  id="current-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  placeholder="Your current password"
                  className="ui-input"
                />
              </Field>
              <Field label="New password" id="new-password">
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="At least 6 characters"
                  className="ui-input"
                />
              </Field>
              <Field label="Confirm new password" id="confirm-password">
                <input
                  id="confirm-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Repeat your new password"
                  className="ui-input"
                />
              </Field>
              <button
                type="submit"
                disabled={savingPassword}
                className="ui-btn ui-btn-primary w-full py-3"
              >
                {savingPassword ? "Updating..." : "Update password"}
                {!savingPassword && <Lock className="h-4 w-4" />}
              </button>
            </form>
          </section>
        </div>

        {isEducator && (
          <section className="ui-card mt-6 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="ui-section-title">Signature photograph</h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
                  Certificates for your courses print this signature as the
                  signatory block. Upload a clear photo or scan of your
                  handwritten signature — JPG, PNG, WEBP or GIF up to 2 MB.
                </p>
              </div>
              <span
                className={`ui-badge ${
                  profile?.signatureUrl
                    ? "bg-lime text-cobalt"
                    : "bg-accent text-ink"
                }`}
              >
                {profile?.signatureUrl ? "On file" : "Required"}
              </span>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-6">
              <div className="flex h-28 w-56 shrink-0 items-center justify-center rounded-card border border-dashed border-ink/30 bg-paper p-3">
                {signaturePreview ? (
                  <img
                    src={signaturePreview}
                    alt="Signature preview"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="mono text-[11px] uppercase tracking-[0.1em] text-slate-500">
                    No signature yet
                  </span>
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-3">
                <label
                  htmlFor="signature-image"
                  className="ui-btn ui-btn-ghost cursor-pointer"
                >
                  Choose signature photo
                </label>
                <input
                  id="signature-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleSignatureFile}
                  className="sr-only"
                />
                <p className="mono max-w-xs truncate text-xs uppercase tracking-[0.08em] text-slate-500">
                  {signatureFile
                    ? signatureFile.name
                    : profile?.signatureUrl
                      ? "Current signature on file"
                      : "Required before your courses can be published"}
                </p>
              </div>
            </div>

            <form onSubmit={handleSignatureSubmit} className="mt-5">
              <button
                type="submit"
                disabled={savingSignature || !signatureFile}
                className="ui-btn ui-btn-primary py-3"
              >
                {savingSignature ? "Saving..." : "Save signature"}
                {!savingSignature && <Check className="h-4 w-4" />}
              </button>
            </form>
          </section>
        )}
      </div>
      <Footer />
    </>
  );
}

export default ProfilePage;
