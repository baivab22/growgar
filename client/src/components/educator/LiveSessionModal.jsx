import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { Close, Video } from "../common/Icons";

const baseSession = {
  title: "",
  startsAt: "",
  durationMinutes: 60,
  timezone: "UTC",
  host: "",
  description: "",
  provider: "google_meet",
  meetingId: "",
  joinUrl: "",
  hostUrl: "",
  passcode: "",
  venue: "",
};

const toLocalInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
};

const LiveSessionModal = ({
  isOpen,
  onClose,
  onSave,
  initialSession = null,
  onZoomCreate = null,
  zoomCreating = false,
  onMeetCreate = null,
  meetCreating = false,
  courseMode = "online",
}) => {
  const offline = courseMode === "offline";
  const [session, setSession] = useState(baseSession);
  const [saving, setSaving] = useState(false);
  const closeRef = useRef(onClose);
  const busyRef = useRef(false);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // Track the busy state separately so creating a meeting does not reset the
  // form values the educator just entered.
  useEffect(() => {
    busyRef.current = saving || zoomCreating || meetCreating;
  }, [saving, zoomCreating, meetCreating]);

  useEffect(() => {
    if (!isOpen) return undefined;
    setSession({
      ...baseSession,
      ...(initialSession || {}),
      provider: offline
        ? "offline"
        : initialSession?.provider || baseSession.provider,
      startsAt: toLocalInput(initialSession?.startsAt),
    });
    setSaving(false);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busyRef.current) {
        closeRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, initialSession, offline]);

  if (!isOpen) return null;

  const setField = (field, value) =>
    setSession((previous) => ({ ...previous, [field]: value }));

  const createMeeting = async (kind) => {
    const handler = kind === "zoom" ? onZoomCreate : onMeetCreate;
    const label = kind === "zoom" ? "Zoom" : "Google Meet";
    if (!handler) {
      toast.error(`${label} is not available on this server. Paste a meeting link instead.`);
      return;
    }
    if (!session.title.trim() || !session.startsAt) {
      toast.error("Add a title and start time before creating a meeting");
      return;
    }

    try {
      const meeting = await handler({
        topic: session.title.trim(),
        startsAt: new Date(session.startsAt).toISOString(),
        durationMinutes: Number(session.durationMinutes) || 60,
        description: session.description.trim(),
      });
      setSession((previous) => ({
        ...previous,
        provider: kind,
        meetingId: meeting.meetingId || "",
        joinUrl: meeting.joinUrl || "",
        hostUrl: meeting.hostUrl || "",
        passcode: meeting.passcode || "",
      }));
      toast.success(`${label} meeting created and linked to this session`);
    } catch (error) {
      toast.error(error.message || `Could not create the ${label} meeting`);
    }
  };

  const handleSave = async () => {
    const title = session.title.trim();
    const startsAt = new Date(session.startsAt);
    const duration = Number(session.durationMinutes);
    const joinUrl = session.joinUrl.trim();
    const venue = session.venue.trim();

    if (!title) return toast.error("Enter a session title");
    if (Number.isNaN(startsAt.getTime())) return toast.error("Choose a valid date and time");
    if (!(duration > 0)) return toast.error("Duration must be above zero minutes");
    if (offline && !venue) return toast.error("Enter the venue for this session");

    if (!offline && joinUrl) {
      try {
        const url = new URL(joinUrl);
        if (!["http:", "https:"].includes(url.protocol)) {
          return toast.error("Meeting link must start with https://");
        }
      } catch {
        return toast.error("Enter a valid meeting link");
      }
    }

    const provider = offline ? "offline" : session.provider;
    const isZoom = provider === "zoom";
    setSaving(true);
    try {
      await Promise.resolve(
        onSave({
          ...(initialSession?.sessionId
            ? { sessionId: initialSession.sessionId }
            : {}),
          title,
          startsAt: startsAt.toISOString(),
          durationMinutes: Math.round(duration),
          timezone: session.timezone.trim() || "UTC",
          host: session.host.trim(),
          description: session.description.trim(),
          provider,
          meetingId: offline || provider === "manual" ? "" : session.meetingId.trim(),
          joinUrl: offline ? "" : joinUrl,
          // Google Meet does not use a host URL or passcode; never save stale
          // credentials left over from a different provider.
          hostUrl: isZoom ? session.hostUrl.trim() : "",
          passcode: isZoom ? session.passcode.trim() : "",
          venue: offline ? venue : session.venue.trim(),
        })
      );
      closeRef.current();
    } catch (error) {
      toast.error(error.message || "Could not save this session");
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || zoomCreating || meetCreating;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-fadeIn"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) closeRef.current();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-modal-title"
        className="max-h-[92vh] w-full max-w-xl animate-slideUp overflow-y-auto border border-ink bg-card"
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink px-6 py-4">
          <div>
            <p className="eyebrow">Studio / {offline ? "Class session" : "Live class"}</p>
            <h2 id="session-modal-title" className="display mt-1 text-2xl font-semibold text-ink">
              {initialSession ? "Edit session" : offline ? "Schedule an in-person session" : "Schedule a live session"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {offline
                ? "Learners see the schedule and venue."
                : "Learners see the schedule. Only enrolled learners see the join link."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => closeRef.current()}
            disabled={busy}
            aria-label="Close"
            title="Close"
            className="ui-btn ui-btn-ghost px-2 py-1"
          >
            <Close className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div>
            <label htmlFor="session-title" className="ui-label">
              Session title *
            </label>
            <input
              id="session-title"
              value={session.title}
              onChange={(event) => setField("title", event.target.value)}
              placeholder={offline ? "Weekend workshop" : "Live walkthrough and Q&A"}
              className="ui-input"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="session-start" className="ui-label">
                Starts at *
              </label>
              <input
                id="session-start"
                type="datetime-local"
                value={session.startsAt}
                onChange={(event) => setField("startsAt", event.target.value)}
                className="ui-input"
              />
            </div>
            <div>
              <label htmlFor="session-duration" className="ui-label">
                Duration (minutes) *
              </label>
              <input
                id="session-duration"
                type="number"
                min="1"
                value={session.durationMinutes}
                onChange={(event) => setField("durationMinutes", event.target.value)}
                className="ui-input"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="session-timezone" className="ui-label">
                Time zone label
              </label>
              <input
                id="session-timezone"
                value={session.timezone}
                onChange={(event) => setField("timezone", event.target.value)}
                placeholder="UTC / IST / EST"
                className="ui-input"
              />
            </div>
            <div>
              <label htmlFor="session-host" className="ui-label">
                Host
              </label>
              <input
                id="session-host"
                value={session.host}
                onChange={(event) => setField("host", event.target.value)}
                placeholder="Your name"
                className="ui-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="session-description" className="ui-label">
              What will happen?
            </label>
            <textarea
              id="session-description"
              rows="3"
              value={session.description}
              onChange={(event) => setField("description", event.target.value)}
              placeholder="Bring a project, ask questions, build alongside the group."
              className="ui-input resize-none"
            />
          </div>

          {offline ? (
            <div>
              <label htmlFor="session-venue" className="ui-label">
                Venue / address *
              </label>
              <input
                id="session-venue"
                value={session.venue}
                onChange={(event) => setField("venue", event.target.value)}
                placeholder="Studio 4, 12 Market Street"
                className="ui-input"
              />
              <p className="mt-1 text-xs text-slate-500">
                This is shown to enrolled learners. No meeting link is generated.
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => createMeeting("google_meet")}
                  disabled={busy}
                  className="ui-btn ui-btn-primary w-full justify-center disabled:opacity-50"
                >
                  <Video className="h-4 w-4" />
                  {meetCreating ? "Creating Meet..." : "Create Google Meet"}
                </button>
                <button
                  type="button"
                  onClick={() => createMeeting("zoom")}
                  disabled={busy}
                  className="ui-btn ui-btn-ghost w-full justify-center disabled:opacity-50"
                >
                  <Video className="h-4 w-4" />
                  {zoomCreating ? "Creating Zoom..." : "Create Zoom meeting"}
                </button>
              </div>
              <p className="text-xs text-slate-500">
                Google Meet creates a calendar event and links its join URL here. If Meet is not
                configured on this server, paste an existing link below instead.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="session-provider" className="ui-label">
                    Meeting provider
                  </label>
                  <select
                    id="session-provider"
                    value={session.provider}
                    onChange={(event) => setField("provider", event.target.value)}
                    className="ui-input"
                  >
                    <option value="google_meet">Google Meet</option>
                    <option value="zoom">Zoom</option>
                    <option value="manual">Manual link</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="session-join-url" className="ui-label">
                    Join link
                  </label>
                  <input
                    id="session-join-url"
                    value={session.joinUrl}
                    onChange={(event) => setField("joinUrl", event.target.value)}
                    placeholder="https://meet.google.com/..."
                    className="ui-input"
                  />
                </div>
              </div>

              {session.provider !== "google_meet" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="session-meeting-id" className="ui-label">
                      Meeting ID
                    </label>
                    <input
                      id="session-meeting-id"
                      value={session.meetingId}
                      onChange={(event) => setField("meetingId", event.target.value)}
                      placeholder="Optional"
                      className="ui-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="session-passcode" className="ui-label">
                      Passcode
                    </label>
                    <input
                      id="session-passcode"
                      value={session.passcode}
                      onChange={(event) => setField("passcode", event.target.value)}
                      placeholder="Optional"
                      className="ui-input"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="session-host-url" className="ui-label">
                      Host link
                    </label>
                    <input
                      id="session-host-url"
                      value={session.hostUrl}
                      onChange={(event) => setField("hostUrl", event.target.value)}
                      placeholder="Only you see this"
                      className="ui-input"
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-ink bg-canvas px-6 py-4">
          <button
            type="button"
            onClick={() => closeRef.current()}
            disabled={busy}
            className="ui-btn ui-btn-ghost"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={busy}
            className="ui-btn ui-btn-primary disabled:opacity-50"
          >
            {saving ? "Saving..." : initialSession ? "Save changes" : "Add session"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default LiveSessionModal;
