import { useEffect, useState } from "react";
import { toast } from "react-toastify";

import { useAuth } from "../../context/AuthContext";
import { normalizeLectureResources } from "../../reducers/courseFormReducer";
import ConfirmDialog from "../common/ConfirmDialog";
import { External } from "../common/Icons";

const MAX_FILE_BYTES = 25 * 1024 * 1024;

const formatFileSize = (bytes) => {
  const size = Number(bytes) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

const formatUploadedAt = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const isHttpUrl = (value) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

function ResourceManager({ courseId, chapterId, lecture, onUpdated }) {
  const { apiRequest } = useAuth();
  const lectureId = lecture?.lectureId;
  const lectureResources = normalizeLectureResources(lecture?.resources);
  const signature = JSON.stringify(lectureResources);

  const [resources, setResources] = useState(lectureResources);
  const [file, setFile] = useState(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);

  useEffect(() => {
    setResources(normalizeLectureResources(lecture?.resources));
    // `signature` changes only when the persisted resources actually change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lectureId, signature]);

  if (!lectureId) return null;

  const commit = (next, message) => {
    setResources(next);
    onUpdated?.(next);
    setSuccess(message);
    setError("");
  };

  const handleUpload = async (event) => {
    event.preventDefault();
    if (!file) {
      setError("Choose a file to upload.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("Files must be smaller than 25 MB.");
      return;
    }

    setBusy("upload");
    setError("");
    setSuccess("");
    const formData = new FormData();
    formData.append("resource", file);
    formData.append("title", uploadTitle.trim() || file.name);

    try {
      const response = await apiRequest(
        `/api/educator/courses/${courseId}/lectures/${lectureId}/resources`,
        { method: "POST", data: formData }
      );
      const resource = response?.data?.resource;
      if (!resource) throw new Error("The upload did not return a resource.");
      commit([...resources, resource], response?.message || "Resource uploaded");
      setFile(null);
      setUploadTitle("");
      toast.success(response?.message || "Resource uploaded");
    } catch (requestError) {
      setError(requestError.message || "Could not upload the resource.");
    } finally {
      setBusy(null);
    }
  };

  const handleAddLink = async (event) => {
    event.preventDefault();
    const title = linkTitle.trim();
    const url = linkUrl.trim();
    if (!title || !isHttpUrl(url)) {
      setError("Give the link a title and a valid http(s) URL.");
      return;
    }

    const {
      lectureTitle,
      lectureDescription,
      lectureDuration,
      lectureUrl,
      videoSource,
      isPreviewFree,
      quiz,
      quizSettings,
    } = lecture || {};
    const lecturePayload = {
      lectureTitle,
      lectureDescription,
      lectureDuration,
      lectureUrl,
      videoSource,
      isPreviewFree,
    };
    if (Array.isArray(quiz)) lecturePayload.quiz = quiz;
    if (quizSettings !== undefined) lecturePayload.quizSettings = quizSettings;
    const next = [...resources, { title, url }];

    setBusy("link");
    setError("");
    setSuccess("");
    try {
      await apiRequest(
        `/api/educator/courses/${courseId}/chapters/${chapterId}/lectures/${lectureId}`,
        {
          method: "PUT",
          data: { ...lecturePayload, resources: next },
        }
      );
      commit(next, "Link added to this lesson");
      setLinkTitle("");
      setLinkUrl("");
      toast.success("Resource link added");
    } catch (requestError) {
      setError(requestError.message || "Could not add the resource link.");
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async () => {
    const target = pendingDelete;
    setPendingDelete(null);
    if (!target?.resourceId) return;

    setBusy("delete");
    setError("");
    setSuccess("");
    try {
      const response = await apiRequest(
        `/api/educator/courses/${courseId}/lectures/${lectureId}/resources/${target.resourceId}`,
        { method: "DELETE" }
      );
      commit(
        resources.filter(
          (resource) => String(resource.resourceId) !== String(target.resourceId)
        ),
        response?.message || "Resource removed"
      );
      toast.success(response?.message || "Resource removed");
    } catch (requestError) {
      setError(requestError.message || "Could not remove the resource.");
    } finally {
      setBusy(null);
    }
  };

  const busyLabel =
    busy === "upload"
      ? "Uploading resource..."
      : busy === "link"
      ? "Saving link..."
      : busy === "delete"
      ? "Removing resource..."
      : "";

  return (
    <section className="mt-3 border border-ink/20 bg-canvas p-4" aria-label="Lesson resources">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/15 pb-3">
        <div>
          <p className="eyebrow">Lesson files</p>
          <h4 className="display mt-1 text-lg font-semibold text-ink">
            Resources · {lecture?.lectureTitle || "Untitled lesson"}
          </h4>
          <p className="mt-1 text-xs text-slate-500">
            Uploads stay private to enrolled learners. Links are open to anyone with the URL.
          </p>
        </div>
        <span className="ui-badge bg-paper text-slate-600">
          {resources.length} item{resources.length === 1 ? "" : "s"}
        </span>
      </div>

      {busyLabel && (
        <p className="mono mt-3 text-xs uppercase tracking-[0.08em] text-accent" role="status">
          {busyLabel}
        </p>
      )}
      {error && (
        <p className="mt-3 border border-accent bg-ember-50 px-3 py-2 text-xs text-ink" role="alert">
          {error}
        </p>
      )}
      {success && !error && (
        <p className="mt-3 border border-ink/20 bg-lime px-3 py-2 text-xs text-ink" role="status">
          {success}
        </p>
      )}

      <ul className="mt-3 divide-y divide-slate-200 border border-ink/20 bg-card">
        {resources.map((resource) => {
          const uploaded = Boolean(resource.storagePath || resource.uploadedAt);
          return (
            <li key={resource.resourceId || resource.url} className="flex items-center justify-between gap-3 px-3 py-2">
              <div className="min-w-0">
                <a
                  href={resource.url}
                  target={resource.url?.startsWith("/") ? undefined : "_blank"}
                  rel={resource.url?.startsWith("/") ? undefined : "noreferrer"}
                  className="flex items-center gap-2 truncate text-sm font-medium text-ink hover:text-accent"
                >
                  <External className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{resource.title}</span>
                </a>
                <p className="mono mt-1 text-xs uppercase tracking-[0.06em] text-slate-500">
                  {uploaded
                    ? `${resource.sizeBytes ? formatFileSize(resource.sizeBytes) : "File"} · ${formatUploadedAt(resource.uploadedAt)}`
                    : "External link"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingDelete(resource)}
                disabled={Boolean(busy)}
                className="ui-btn ui-btn-danger shrink-0 px-3 py-1.5 text-xs disabled:opacity-40"
              >
                Delete
              </button>
            </li>
          );
        })}
        {resources.length === 0 && (
          <li className="px-3 py-4 text-center text-xs text-slate-500">
            No resources yet. Upload a file or add a link below.
          </li>
        )}
      </ul>

      <form onSubmit={handleUpload} className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <div>
          <label htmlFor={`resource-file-${lectureId}`} className="ui-label">
            Upload file
          </label>
          <input
            id={`resource-file-${lectureId}`}
            type="file"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.zip,.txt,image/*"
            onChange={(event) => {
              const nextFile = event.target.files?.[0] || null;
              setFile(nextFile);
              if (nextFile && !uploadTitle) setUploadTitle(nextFile.name);
            }}
            className="ui-input py-1.5 text-xs"
          />
        </div>
        <div>
          <label htmlFor={`resource-title-${lectureId}`} className="ui-label">
            Display name
          </label>
          <input
            id={`resource-title-${lectureId}`}
            value={uploadTitle}
            onChange={(event) => setUploadTitle(event.target.value)}
            placeholder={file?.name || "Optional"}
            className="ui-input"
          />
        </div>
        <button
          type="submit"
          disabled={Boolean(busy)}
          className="ui-btn ui-btn-primary self-end disabled:opacity-40"
        >
          Upload
        </button>
        <p className="mono col-span-full -mt-1 text-xs uppercase tracking-[0.06em] text-slate-500">
          Max 25 MB per file
        </p>
      </form>

      <form onSubmit={handleAddLink} className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
        <div>
          <label htmlFor={`link-title-${lectureId}`} className="ui-label">
            Link title
          </label>
          <input
            id={`link-title-${lectureId}`}
            value={linkTitle}
            onChange={(event) => setLinkTitle(event.target.value)}
            placeholder="Reading list"
            className="ui-input"
          />
        </div>
        <div>
          <label htmlFor={`link-url-${lectureId}`} className="ui-label">
            Link URL
          </label>
          <input
            id={`link-url-${lectureId}`}
            type="url"
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            placeholder="https://example.com/handout"
            className="ui-input"
          />
        </div>
        <button
          type="submit"
          disabled={Boolean(busy)}
          className="ui-btn ui-btn-soft self-end disabled:opacity-40"
        >
          Add link
        </button>
      </form>

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title="Delete resource?"
        message={`“${pendingDelete?.title || "This resource"}” will be removed for all learners.`}
        busy={busy === "delete"}
        onConfirm={handleDelete}
        onClose={() => setPendingDelete(null)}
      />
    </section>
  );
}

export default ResourceManager;
