import assert from "node:assert/strict";
import crypto from "node:crypto";
import { afterEach, test } from "node:test";

const { privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
});

process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL =
  "lms-calendar@example.iam.gserviceaccount.com";
// .env stores PEM newlines as literal \n; the service expands them on import.
process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = privateKey
  .export({ type: "pkcs8", format: "pem" })
  .replace(/\n/g, "\\n");
process.env.GOOGLE_CALENDAR_ID = "primary";

const originalFetch = globalThis.fetch;
let requests = [];
let calendarResponse = {};

const jsonResponse = (body) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

globalThis.fetch = async (url, options = {}) => {
  const target = String(url);
  requests.push({ target, options });
  if (target.includes("oauth2.googleapis.com/token")) {
    return jsonResponse({ access_token: "test-access-token", expires_in: 3600 });
  }
  return jsonResponse(calendarResponse);
};

const {
  createGoogleMeetEvent,
  isGoogleMeetConfigured,
} = await import("../services/googleMeetService.js");

afterEach(() => {
  requests = [];
  calendarResponse = {};
});

test("Google Meet is configured when service-account credentials are present", () => {
  assert.equal(isGoogleMeetConfigured(), true);
});

test("creates a calendar event with a Google Meet join link", async () => {
  calendarResponse = {
    id: "event-123",
    hangoutLink: "https://meet.google.com/abc-defg-hij",
    htmlLink: "https://calendar.google.com/event?eid=event-123",
    conferenceData: {
      entryPoints: [
        {
          entryPointType: "video",
          uri: "https://meet.google.com/abc-defg-hij",
        },
      ],
    },
  };

  const meeting = await createGoogleMeetEvent({
    topic: "Live walkthrough",
    startsAt: "2026-12-01T10:00:00.000Z",
    durationMinutes: 45,
    description: "Bring a project",
  });

  assert.equal(meeting.provider, "google_meet");
  assert.equal(meeting.meetingId, "event-123");
  assert.equal(meeting.joinUrl, "https://meet.google.com/abc-defg-hij");
  assert.equal(meeting.hostUrl, "https://calendar.google.com/event?eid=event-123");
  assert.equal(meeting.passcode, "");

  assert.equal(requests.length, 2);
  const [tokenRequest, eventRequest] = requests;
  assert.match(tokenRequest.target, /oauth2\.googleapis\.com\/token$/);
  assert.equal(
    tokenRequest.options.headers["Content-Type"],
    "application/x-www-form-urlencoded"
  );

  const tokenBody = new URLSearchParams(tokenRequest.options.body);
  assert.equal(
    tokenBody.get("grant_type"),
    "urn:ietf:params:oauth:grant-type:jwt-bearer"
  );
  const assertion = tokenBody.get("assertion");
  const claims = JSON.parse(
    Buffer.from(assertion.split(".")[1], "base64url").toString("utf8")
  );
  assert.equal(claims.iss, process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
  assert.match(claims.scope, /calendar\.events$/);

  assert.match(
    eventRequest.target,
    /calendars\/primary\/events\?conferenceDataVersion=1/
  );
  assert.equal(eventRequest.options.headers.Authorization, "Bearer test-access-token");
  const eventBody = JSON.parse(eventRequest.options.body);
  assert.equal(eventBody.summary, "Live walkthrough");
  assert.equal(eventBody.description, "Bring a project");
  assert.equal(eventBody.start.dateTime, "2026-12-01T10:00:00.000Z");
  assert.equal(eventBody.end.dateTime, "2026-12-01T10:45:00.000Z");
  assert.equal(
    eventBody.conferenceData.createRequest.conferenceSolutionKey.type,
    "hangoutsMeet"
  );
  assert.equal(eventBody.conferenceData.createRequest.status, undefined);
  assert.ok(eventBody.conferenceData.createRequest.requestId);
});

test("rejects an invalid session time before contacting Google", async () => {
  await assert.rejects(
    () =>
      createGoogleMeetEvent({
        topic: "Live walkthrough",
        startsAt: "not-a-date",
        durationMinutes: 60,
      }),
    /Enter a valid session date and time/
  );
  assert.equal(requests.length, 0);
});

test("fails clearly when Google returns no Meet link", async () => {
  calendarResponse = { id: "event-123", conferenceData: {} };
  await assert.rejects(
    () =>
      createGoogleMeetEvent({
        topic: "Live walkthrough",
        startsAt: "2026-12-01T10:00:00.000Z",
        durationMinutes: 60,
      }),
    /Google did not return a Meet link/
  );
});

test("reports missing credentials and gives a manual-link fallback", async () => {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;
  delete process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  delete process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;

  try {
    const unconfigured = await import(
      "../services/googleMeetService.js?unconfigured"
    );
    assert.equal(unconfigured.isGoogleMeetConfigured(), false);
    await assert.rejects(
      () =>
        unconfigured.createGoogleMeetEvent({
          topic: "Live walkthrough",
          startsAt: "2026-12-01T10:00:00.000Z",
          durationMinutes: 60,
        }),
      /enter a Meet link manually/
    );
  } finally {
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = email;
    process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = key;
    globalThis.fetch = originalFetch;
  }
});
