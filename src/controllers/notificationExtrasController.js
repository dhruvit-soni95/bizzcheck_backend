// Extra notification endpoints for the signed-in user's own inbox:
// bulk read, bulk delete, stats and notification preferences.

import mongoose from "mongoose";

import Notification from "../models/Notification.js";
import User from "../models/User.js";

const PREFERENCE_KEYS = [
  "email",
  "auditAssignments",
  "auditReminders",
  "correctiveActions",
  "systemNotifications",
  "reports",
  "certificates",
  "payments",
];

const userIdOf = (req) => req.user?._id || req.user?.id;

const cleanIds = (ids) =>
  (Array.isArray(ids) ? ids : [])
    .map(String)
    .filter((id) => mongoose.Types.ObjectId.isValid(id));

export const getMyNotificationStats = async (userId) => {
  const recipient = new mongoose.Types.ObjectId(String(userId));
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const base = { recipient, isArchived: false };
  const [total, unread, urgent, today] = await Promise.all([
    Notification.countDocuments(base),
    Notification.countDocuments({ ...base, isRead: false }),
    Notification.countDocuments({ ...base, priority: "urgent" }),
    Notification.countDocuments({ ...base, createdAt: { $gte: startOfDay } }),
  ]);
  return { total, unread, read: total - unread, urgent, today };
};

export const getMyStats = async (req, res) => {
  try {
    return res.json({ success: true, data: await getMyNotificationStats(userIdOf(req)) });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to load notification stats." });
  }
};

export const bulkMarkAsRead = async (req, res) => {
  try {
    const ids = cleanIds(req.body?.ids);
    if (!ids.length) {
      return res.status(400).json({ success: false, message: "Select at least one notification." });
    }
    const result = await Notification.updateMany(
      { _id: { $in: ids }, recipient: userIdOf(req), isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return res.json({
      success: true,
      message: "Notifications marked as read.",
      data: { modified: result.modifiedCount || 0 },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to mark notifications as read." });
  }
};

export const bulkDeleteMine = async (req, res) => {
  try {
    const ids = cleanIds(req.body?.ids);
    if (!ids.length) {
      return res.status(400).json({ success: false, message: "Select at least one notification." });
    }
    const result = await Notification.deleteMany({ _id: { $in: ids }, recipient: userIdOf(req) });
    return res.json({
      success: true,
      message: "Notifications deleted.",
      data: { deleted: result.deletedCount || 0 },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to delete notifications." });
  }
};

export const getPreferences = async (req, res) => {
  try {
    const user = await User.findById(userIdOf(req)).select("notificationPreferences").lean();
    const stored = user?.notificationPreferences || {};
    const data = Object.fromEntries(PREFERENCE_KEYS.map((key) => [key, stored[key] !== false]));
    return res.json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to load notification preferences." });
  }
};

export const updatePreferences = async (req, res) => {
  try {
    const set = {};
    for (const key of PREFERENCE_KEYS) {
      if (typeof req.body?.[key] === "boolean") set[`notificationPreferences.${key}`] = req.body[key];
    }
    const user = await User.findByIdAndUpdate(userIdOf(req), { $set: set }, { new: true })
      .select("notificationPreferences")
      .lean();
    const stored = user?.notificationPreferences || {};
    const data = Object.fromEntries(PREFERENCE_KEYS.map((key) => [key, stored[key] !== false]));
    return res.json({ success: true, message: "Notification preferences saved.", data });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to save notification preferences." });
  }
};

export const deleteMyReadNotifications = async (req, res) => {
  try {
    const result = await Notification.deleteMany({ recipient: userIdOf(req), isRead: true });
    return res.json({
      success: true,
      message: "Read notifications deleted.",
      data: { deleted: result.deletedCount || 0 },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to delete read notifications." });
  }
};
