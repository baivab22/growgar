import Notification from "../models/Notification.js";

// Small server-side helper so every feature emits the same notification shape.
// Callers should never let notification failures break the main request.
export async function notifyUser(userId, { type = "system", title, message = "", data = {} } = {}) {
  if (!userId || !title) return null;
  try {
    return await Notification.create({
      notificationId: `notif_${crypto.randomUUID()}`,
      userId: String(userId),
      type,
      title,
      message,
      data,
    });
  } catch (error) {
    console.error("Failed to create notification:", error?.message || error);
    return null;
  }
}

export async function notifyMany(userIds, payload) {
  const unique = [...new Set((userIds || []).filter(Boolean).map(String))];
  return Promise.all(unique.map((userId) => notifyUser(userId, payload)));
}
