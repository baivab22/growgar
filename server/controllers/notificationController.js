import Notification from "../models/Notification.js";
import { ensureDb } from "../configs/mongodb.js";

export const getNotifications = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ userId }).sort({ createdAt: -1 }).limit(limit),
      Notification.countDocuments({ userId, read: false }),
    ]);
    return res.status(200).json({
      status: "success",
      success: true,
      data: { notifications, unreadCount },
    });
  } catch (error) {
    console.error("Get notifications error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const markNotificationRead = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const notification = await Notification.findOne({
      notificationId: req.params.id,
      userId,
    });
    if (!notification) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }
    notification.read = true;
    notification.readAt = new Date();
    await notification.save();
    return res.status(200).json({ status: "success", success: true, data: { notification } });
  } catch (error) {
    console.error("Mark notification read error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const markAllNotificationsRead = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    await Notification.updateMany(
      { userId, read: false },
      { $set: { read: true, readAt: new Date() } }
    );
    return res.status(200).json({ status: "success", success: true, message: "All notifications marked as read" });
  } catch (error) {
    console.error("Mark all notifications read error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteNotification = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    await Notification.deleteOne({ notificationId: req.params.id, userId });
    return res.status(200).json({ status: "success", success: true, message: "Notification removed" });
  } catch (error) {
    console.error("Delete notification error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};
