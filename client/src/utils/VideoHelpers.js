const YOUTUBE_ID = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extract a YouTube video ID from the common share/watch/embed/shorts URLs,
 * or from a bare 11-character ID.
 */
export const extractYouTubeId = (value) => {
  if (!value) return null;
  const input = String(value).trim();

  if (YOUTUBE_ID.test(input)) return input;

  try {
    const url = new URL(input);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    let candidate = null;

    if (host === "youtu.be") {
      candidate = url.pathname.split("/").filter(Boolean)[0];
    } else if (host === "youtube.com" || host === "m.youtube.com") {
      if (url.pathname === "/watch") {
        candidate = url.searchParams.get("v");
      } else {
        const match = url.pathname.match(/^\/(embed|shorts|live)\/([^/]+)/);
        candidate = match?.[2] || null;
      }
    }

    return candidate && YOUTUBE_ID.test(candidate) ? candidate : null;
  } catch {
    // Support protocol-less URLs such as youtu.be/abc123...
    try {
      const url = new URL(`https://${input}`);
      const match = url.pathname.match(/^\/([^/?]+)/);
      const candidate =
        url.hostname.replace(/^www\./, "") === "youtu.be"
          ? match?.[1]
          : url.pathname.match(/^\/(embed|shorts|live)\/([^/]+)/)?.[2];
      return candidate && YOUTUBE_ID.test(candidate) ? candidate : null;
    } catch {
      return null;
    }
  }
};

export const isValidYouTubeUrl = (url) => extractYouTubeId(url) !== null;

export const getYouTubeThumbnail = (url) => {
  const videoId = extractYouTubeId(url);
  return videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : null;
};

/**
 * Resolve the player implementation for a lesson URL. Educators can set an
 * explicit source; otherwise YouTube links are detected and any other http(s)
 * URL is treated as a direct/Cloudinary video file.
 */
export const detectVideoSource = (url, explicitSource) => {
  const source = String(explicitSource || "").trim().toLowerCase();
  if (source === "youtube") return "youtube";
  if (source === "cloudinary" || source === "direct" || source === "file") {
    return "direct";
  }

  const value = String(url || "").trim();
  if (!value) return null;
  if (extractYouTubeId(value)) return "youtube";

  try {
    const parsed = new URL(value);
    return ["http:", "https:"].includes(parsed.protocol) ? "direct" : null;
  } catch {
    return null;
  }
};

/** Clamp a media value into a finite, non-negative number. */
export const asSeconds = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

/** Human-readable playback time, e.g. 75 -> "1:15". */
export const formatVideoTime = (value) => {
  const total = Math.max(0, Math.floor(asSeconds(value)));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (number) => String(number).padStart(2, "0");

  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
};

/** Percentage of a video watched, shared by playback checkpoints and UI. */
export const watchedPercent = (positionSeconds, durationSeconds) => {
  const position = asSeconds(positionSeconds);
  const duration = asSeconds(durationSeconds);
  if (!duration) return 0;
  return Math.min(100, Math.max(0, Math.round((position * 100) / duration)));
};
