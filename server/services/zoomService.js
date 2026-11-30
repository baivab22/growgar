const ACCOUNT_ID = (process.env.ZOOM_ACCOUNT_ID || "").trim();
const CLIENT_ID = (process.env.ZOOM_CLIENT_ID || "").trim();
const CLIENT_SECRET = (process.env.ZOOM_CLIENT_SECRET || "").trim();
const USER_ID = (process.env.ZOOM_USER_ID || "me").trim() || "me";

let tokenCache = { token: "", expiresAt: 0 };

export const isZoomConfigured = () =>
  Boolean(ACCOUNT_ID && CLIENT_ID && CLIENT_SECRET);

const zoomFetch = async (url, options = {}) => {
  const response = await fetch(url, options);
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!response.ok) {
    throw new Error(data?.message || `Zoom request failed (${response.status})`);
  }
  return data;
};

const getAccessToken = async () => {
  if (tokenCache.token && tokenCache.expiresAt > Date.now() + 60_000) {
    return tokenCache.token;
  }

  const basic = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64");
  const query = new URLSearchParams({
    grant_type: "account_credentials",
    account_id: ACCOUNT_ID,
  });

  const data = await zoomFetch(
    `https://zoom.us/oauth/token?${query.toString()}`,
    {
      method: "POST",
      headers: { Authorization: `Basic ${basic}` },
    }
  );

  if (!data.access_token) {
    throw new Error("Zoom did not return an access token");
  }

  tokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  };
  return tokenCache.token;
};

/**
 * Create a scheduled Zoom meeting with Server-to-Server OAuth.
 * Credentials stay on the server; only join details are returned to the UI.
 */
export const createZoomMeeting = async ({
  topic,
  startsAt,
  durationMinutes,
  description = "",
}) => {
  if (!isZoomConfigured()) {
    throw new Error(
      "Zoom is not configured. Add ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET to server/.env, or enter a meeting link manually."
    );
  }

  const token = await getAccessToken();
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) {
    throw new Error("Enter a valid session date and time");
  }

  const data = await zoomFetch(
    `https://zoom.us/v2/users/${encodeURIComponent(USER_ID)}/meetings`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        topic: String(topic || "Live class").slice(0, 180),
        type: 2,
        start_time: start.toISOString().replace(/\.\d{3}Z$/, "Z"),
        duration: Math.max(1, Math.round(Number(durationMinutes) || 60)),
        timezone: "UTC",
        agenda: String(description || "").slice(0, 2000),
        settings: {
          auto_recording: "none",
          join_host_registration: false,
        },
      }),
    }
  );

  return {
    provider: "zoom",
    meetingId: String(data.id || ""),
    joinUrl: data.join_url || "",
    hostUrl: data.start_url || "",
    passcode: data.password || "",
  };
};
