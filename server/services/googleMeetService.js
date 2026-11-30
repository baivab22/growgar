import crypto from "node:crypto";

const CALENDAR_ID = (process.env.GOOGLE_CALENDAR_ID || "primary").trim() || "primary";
const SERVICE_ACCOUNT_EMAIL = (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "").trim();
// .env files usually store the PEM with literal \n sequences.
const PRIVATE_KEY = (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "").replace(
  /\\n/g,
  "\n"
);
const SCOPE = "https://www.googleapis.com/auth/calendar.events";

let tokenCache = { token: "", expiresAt: 0 };

const base64url = (value) => Buffer.from(value).toString("base64url");

export const isGoogleMeetConfigured = () =>
  Boolean(SERVICE_ACCOUNT_EMAIL && PRIVATE_KEY.trim());

const googleFetch = async (url, options = {}) => {
  const response = await fetch(url, options);
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!response.ok) {
    throw new Error(
      data?.error?.message || data?.message || `Google request failed (${response.status})`
    );
  }
  return data;
};

const getAccessToken = async () => {
  if (tokenCache.token && tokenCache.expiresAt > Date.now() + 60_000) {
    return tokenCache.token;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: SERVICE_ACCOUNT_EMAIL,
      scope: SCOPE,
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );

  let signature;
  try {
    signature = crypto
      .createSign("RSA-SHA256")
      .update(`${header}.${claims}`)
      .sign(PRIVATE_KEY)
      .toString("base64url");
  } catch {
    throw new Error("Google service-account private key is invalid.");
  }

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: `${header}.${claims}.${signature}`,
  });

  const data = await googleFetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!data.access_token) {
    throw new Error("Google did not return an access token");
  }

  tokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  };
  return tokenCache.token;
};

/**
 * Create a calendar event with a generated Google Meet conference.
 * Credentials stay on the server; only join details are returned to the UI.
 */
export const createGoogleMeetEvent = async ({
  topic,
  startsAt,
  durationMinutes,
  description = "",
}) => {
  if (!isGoogleMeetConfigured()) {
    throw new Error(
      "Google Meet is not configured. Add GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY to server/.env, or enter a Meet link manually."
    );
  }

  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) {
    throw new Error("Enter a valid session date and time");
  }
  const token = await getAccessToken();
  const end = new Date(
    start.getTime() + Math.max(1, Math.round(Number(durationMinutes) || 60)) * 60_000
  );

  const event = await googleFetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      CALENDAR_ID
    )}/events?conferenceDataVersion=1&sendUpdates=none`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: String(topic || "Live class").slice(0, 1024),
        description: String(description || "").slice(0, 4000),
        start: { dateTime: start.toISOString(), timeZone: "UTC" },
        end: { dateTime: end.toISOString(), timeZone: "UTC" },
        conferenceData: {
          createRequest: {
            requestId: crypto.randomUUID(),
            conferenceSolutionKey: { type: "hangoutsMeet" },
          },
        },
      }),
    }
  );

  const videoEntry = event.conferenceData?.entryPoints?.find(
    (entry) => entry.entryPointType === "video"
  );
  const joinUrl = event.hangoutLink || videoEntry?.uri || "";
  if (!joinUrl) {
    throw new Error("Google did not return a Meet link for this event");
  }

  return {
    provider: "google_meet",
    meetingId: String(event.id || ""),
    joinUrl,
    // The calendar event page is only useful to the educator/host.
    hostUrl: event.htmlLink || "",
    passcode: "",
  };
};
