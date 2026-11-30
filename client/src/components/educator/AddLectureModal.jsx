import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import axios from "axios";

import { useAppConfig } from "../../context/AppContext";
import { isValidYouTubeUrl } from "../../utils/VideoHelpers";
import {
  normalizeLectureResources,
  serializeLectureResources,
} from "../../reducers/courseFormReducer";
import { Close } from "../common/Icons";

const emptyResource = { title: "", url: "" };

const emptyLecture = {
  lectureTitle: "",
  lectureDescription: "",
  lectureDuration: "",
  lectureUrl: "",
  videoSource: "youtube",
  isPreviewFree: false,
  quiz: [],
  quizSettings: null,
  resources: [{ ...emptyResource }],
};

const AddLectureModal = ({
  isOpen,
  onClose,
  onAddLecture,
  initialLecture = null,
}) => {
  const { cloudinaryName, cloudinaryUploadPreset } = useAppConfig();

  const [lectureDetails, setLectureDetails] = useState(emptyLecture);
  const [videoFile, setVideoFile] = useState(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const closeRef = useRef(onClose);
  const busyRef = useRef(false);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    busyRef.current = uploadingVideo || saving;
  }, [uploadingVideo, saving]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const resources = normalizeLectureResources(initialLecture?.resources);
    setLectureDetails(
      initialLecture
        ? {
            ...emptyLecture,
            ...initialLecture,
            lectureDescription: String(initialLecture.lectureDescription || ""),
            quiz: Array.isArray(initialLecture.quiz) ? initialLecture.quiz : [],
            quizSettings: initialLecture.quizSettings || null,
            resources: resources.length ? resources : [{ ...emptyResource }],
          }
        : { ...emptyLecture, resources: [{ ...emptyResource }] }
    );
    setVideoFile(null);
    setUploadingVideo(false);
    setUploadProgress(0);
    setSaving(false);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busyRef.current) closeRef.current();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, initialLecture]);

  if (!isOpen) return null;

  const setField = (field, value) =>
    setLectureDetails((previous) => ({ ...previous, [field]: value }));

  const setResourceField = (index, field, value) =>
    setLectureDetails((previous) => ({
      ...previous,
      resources: previous.resources.map((resource, resourceIndex) =>
        resourceIndex === index ? { ...resource, [field]: value } : resource
      ),
    }));

  const addResource = () =>
    setLectureDetails((previous) => ({
      ...previous,
      resources: [...previous.resources, { ...emptyResource }],
    }));

  const removeResource = (index) =>
    setLectureDetails((previous) => ({
      ...previous,
      resources: previous.resources.filter((_, resourceIndex) => resourceIndex !== index),
    }));

  const requestClose = () => {
    if (!busyRef.current) closeRef.current();
  };

  const validate = () => {
    const title = lectureDetails.lectureTitle.trim();
    const duration = Number(lectureDetails.lectureDuration);

    if (!title) return "Please enter a lesson title";
    if (!Number.isFinite(duration) || duration <= 0) {
      return "Duration must be a positive number of minutes";
    }
    if (lectureDetails.videoSource === "youtube") {
      if (!isValidYouTubeUrl(lectureDetails.lectureUrl)) {
        return "Enter a valid YouTube watch, shorts, embed or share URL";
      }
    } else if (lectureDetails.videoSource === "cloudinary") {
      if (!videoFile && !lectureDetails.lectureUrl) {
        return "Upload a video or keep the existing one";
      }
      if (videoFile && (!cloudinaryName || !cloudinaryUploadPreset)) {
        return "Video uploads are not configured. Use a YouTube or direct video link instead.";
      }
    } else if (lectureDetails.videoSource === "direct") {
      try {
        const url = new URL(lectureDetails.lectureUrl);
        if (!["http:", "https:"].includes(url.protocol)) {
          return "Enter a valid https:// video URL";
        }
      } catch {
        return "Enter a valid https:// video URL";
      }
    }

    const invalidResource = normalizeLectureResources(lectureDetails.resources).some(
      (resource) => {
        if (!resource.title || !resource.url) return true;
        // Uploaded files use the access-controlled proxy URL. Only external
        // links need to be absolute http(s) URLs.
        if (resource.storagePath) return false;
        if (resource.url.startsWith("/api/user/resources/")) return false;
        try {
          return !["http:", "https:"].includes(new URL(resource.url).protocol);
        } catch {
          return true;
        }
      }
    );
    if (invalidResource) {
      return "Give every resource a title and a valid http(s) URL";
    }
    return null;
  };

  const handleAddLecture = async () => {
    const error = validate();
    if (error) {
      toast.error(error);
      return;
    }

    setSaving(true);
    let finalUrl = lectureDetails.lectureUrl.trim();

    try {
      if (lectureDetails.videoSource === "cloudinary" && videoFile) {
        setUploadingVideo(true);
        setUploadProgress(0);

        const formData = new FormData();
        formData.append("file", videoFile);
        formData.append("upload_preset", cloudinaryUploadPreset);
        formData.append("resource_type", "video");
        formData.append("folder", "courses/videos");

        const response = await axios.post(
          `https://api.cloudinary.com/v1_1/${cloudinaryName}/video/upload`,
          formData,
          {
            onUploadProgress: (event) => {
              if (event.total) {
                setUploadProgress(
                  Math.min(100, Math.round((event.loaded * 100) / event.total))
                );
              }
            },
          }
        );

        if (!response.data?.secure_url) throw new Error("Upload failed");
        finalUrl = response.data.secure_url;
        setUploadingVideo(false);
        setUploadProgress(100);
      }

      await Promise.resolve(
        onAddLecture({
          ...(initialLecture ? { lectureId: initialLecture.lectureId } : {}),
          lectureTitle: lectureDetails.lectureTitle.trim(),
          lectureDescription: lectureDetails.lectureDescription.trim(),
          lectureDuration: Number(lectureDetails.lectureDuration),
          lectureUrl: finalUrl,
          videoSource: lectureDetails.videoSource,
          isPreviewFree: lectureDetails.isPreviewFree,
          // Preserve the quiz and its advanced settings when editing a lesson.
          quiz: Array.isArray(lectureDetails.quiz) ? lectureDetails.quiz : [],
          quizSettings: lectureDetails.quizSettings || null,
          resources: serializeLectureResources(lectureDetails.resources),
        })
      );
      closeRef.current();
    } catch (error) {
      console.error("Save lesson error:", error);
      toast.error(error.response?.data?.error?.message || error.message || "Failed to save lesson");
    } finally {
      setUploadingVideo(false);
      setUploadProgress(0);
      setSaving(false);
    }
  };

  const sources = [
    { id: "youtube", label: "YouTube", hint: "Paste a video link" },
    { id: "cloudinary", label: "Upload", hint: "Upload a video file" },
    { id: "direct", label: "Direct link", hint: "MP4 / WebM URL" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-fadeIn"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lecture-modal-title"
        className="w-full max-w-lg animate-slideUp border border-ink bg-card"
      >
        <div className="flex items-center justify-between border-b border-ink px-6 py-4">
          <div>
            <p className="eyebrow">Studio / Lesson</p>
            <h2 id="lecture-modal-title" className="display mt-1 text-2xl font-semibold text-ink">
              {initialLecture ? "Edit lesson" : "Add lesson"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Give your lesson a clear title and a playable video.
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={uploadingVideo || saving}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center border border-ink/20 text-slate-500 transition hover:border-ink hover:text-ink disabled:opacity-40"
          >
            <Close className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[65vh] space-y-4 overflow-y-auto px-6 py-5">
          <div>
            <label htmlFor="lecture-title" className="ui-label">
              Lesson title *
            </label>
            <input
              id="lecture-title"
              autoFocus
              value={lectureDetails.lectureTitle}
              onChange={(event) => setField("lectureTitle", event.target.value)}
              placeholder="e.g. Introduction to React Hooks"
              className="ui-input"
            />
          </div>

          <div>
            <label htmlFor="lecture-description" className="ui-label">
              Lesson description
            </label>
            <textarea
              id="lecture-description"
              rows={3}
              value={lectureDetails.lectureDescription}
              onChange={(event) => setField("lectureDescription", event.target.value)}
              placeholder="What learners will take away from this lesson"
              className="ui-input min-h-[80px] resize-y"
            />
            <p className="mt-1 text-xs text-slate-500">
              Shown under the lesson title in the player.
            </p>
          </div>

          <div>
            <label htmlFor="lecture-duration" className="ui-label">
              Duration in minutes *
            </label>
            <input
              id="lecture-duration"
              type="number"
              min="1"
              value={lectureDetails.lectureDuration}
              onChange={(event) => setField("lectureDuration", event.target.value)}
              placeholder="15"
              className="ui-input"
            />
          </div>

          <div>
            <p className="ui-label">Video source</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {sources.map((source) => (
                <button
                  key={source.id}
                  type="button"
                  onClick={() => {
                    setField("videoSource", source.id);
                    setField("lectureUrl", "");
                    setVideoFile(null);
                  }}
                  disabled={uploadingVideo || saving}
                  className={`border p-3 text-left transition disabled:opacity-50 ${
                    lectureDetails.videoSource === source.id
                      ? "border-ink bg-lime"
                      : "border-ink/20 bg-canvas hover:border-ink"
                  }`}
                >
                  <span className="block text-sm font-semibold text-slate-800">
                    {source.label}
                  </span>
                  <span className="text-xs text-slate-500">{source.hint}</span>
                </button>
              ))}
            </div>
          </div>

          {lectureDetails.videoSource !== "cloudinary" && (
            <div>
              <label htmlFor="lecture-url" className="ui-label">
                {lectureDetails.videoSource === "youtube"
                  ? "YouTube URL *"
                  : "Video URL *"}
              </label>
              <input
                id="lecture-url"
                value={lectureDetails.lectureUrl}
                onChange={(event) => setField("lectureUrl", event.target.value)}
                placeholder={
                  lectureDetails.videoSource === "youtube"
                    ? "https://www.youtube.com/watch?v=..."
                    : "https://example.com/lesson.mp4"
                }
                className="ui-input"
              />
            </div>
          )}

          {lectureDetails.videoSource === "cloudinary" && (
            <div className="border border-dashed border-ink/35 bg-canvas p-5 text-center">
              <input
                id="video-upload"
                type="file"
                accept="video/mp4,video/webm,video/ogg"
                hidden
                disabled={uploadingVideo || saving}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (file.size > 500 * 1024 * 1024) {
                    toast.error("Video must be smaller than 500 MB");
                    return;
                  }
                  setVideoFile(file);
                }}
              />
              <label htmlFor="video-upload" className="cursor-pointer">
                <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center border border-ink bg-lime font-mono text-lg text-ink">
                  ↑
                </span>
                <span className="block text-sm font-medium text-slate-700">
                  {videoFile ? videoFile.name : "Click to upload a video"}
                </span>
                <span className="text-xs text-slate-500">
                  MP4, WebM or Ogg · max 500 MB
                </span>
              </label>
              {initialLecture?.lectureUrl && !videoFile && (
                <p className="mt-3 text-xs text-emerald-600">
                  An existing video is attached. Uploading replaces it.
                </p>
              )}
            </div>
          )}

          {uploadingVideo && (
            <div>
              <div className="mb-1 flex justify-between text-xs font-medium">
                <span className="text-slate-600">Uploading video</span>
                <span className="font-mono text-accent">{uploadProgress}%</span>
              </div>
              <div className="h-2 overflow-hidden border border-ink/20 bg-paper">
                <div
                  className="h-full bg-accent transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="border-t border-ink/20 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="ui-label mb-1">External resource links</p>
                <p className="text-xs text-slate-500">
                  Optional links shown with this lesson. Uploaded files are managed
                  from the course editor.
                </p>
              </div>
              <button
                type="button"
                onClick={addResource}
                className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
              >
                + Add resource
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {(lectureDetails.resources || []).map((resource, index) => (
                <div
                  key={resource.resourceId || index}
                  className="grid gap-2 border border-ink/20 bg-canvas p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]"
                >
                  <input
                    aria-label={`Resource ${index + 1} title`}
                    value={resource.title || ""}
                    onChange={(event) =>
                      setResourceField(index, "title", event.target.value)
                    }
                    placeholder="Title"
                    className="ui-input"
                  />
                  <div>
                    <input
                      aria-label={`Resource ${index + 1} URL`}
                      value={resource.url || ""}
                      onChange={(event) =>
                        setResourceField(index, "url", event.target.value)
                      }
                      placeholder="https://..."
                      disabled={Boolean(resource.storagePath)}
                      className="ui-input disabled:opacity-60"
                    />
                    {resource.storagePath && (
                      <p className="mt-1 text-xs text-slate-500">Uploaded file</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeResource(index)}
                    aria-label={`Remove resource ${index + 1}`}
                    className="ui-btn ui-btn-danger px-3 py-2 text-xs"
                  >
                    Remove
                  </button>
                </div>
              ))}
              {(lectureDetails.resources || []).length === 0 && (
                <p className="border border-dashed border-ink/25 p-3 text-center text-xs text-slate-500">
                  No resources yet. Add a link for your learners.
                </p>
              )}
            </div>
          </div>

          <label className="flex items-center justify-between border border-ink/20 bg-canvas px-4 py-3">
            <span>
              <span className="block text-sm font-medium text-slate-800">
                Free preview
              </span>
              <span className="text-xs text-slate-500">
                Let visitors watch this lesson before enrolling
              </span>
            </span>
            <input
              type="checkbox"
              checked={lectureDetails.isPreviewFree}
              onChange={(event) => setField("isPreviewFree", event.target.checked)}
              className="h-4 w-4 accent-accent"
            />
          </label>
        </div>

        <div className="flex gap-3 border-t border-ink bg-canvas px-6 py-4">
          <button
            type="button"
            onClick={requestClose}
            disabled={uploadingVideo || saving}
            className="ui-btn ui-btn-ghost flex-1"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleAddLecture}
            disabled={uploadingVideo || saving}
            className="ui-btn ui-btn-primary flex-1"
          >
            {uploadingVideo
              ? "Uploading..."
              : saving
              ? "Saving..."
              : initialLecture
              ? "Save lesson"
              : "Add lesson"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddLectureModal;
