import express from "express";

import {
  createNotification,
  getMyNotifications,
  getNotificationById,
  markAsRead,
  markAsUnread,
  markAllAsRead,
  archiveNotification,
  unarchiveNotification,
  deleteMyNotification,
  getUnreadCount,
  getNotificationStats,
  getAllNotifications,
  createBulkNotifications,
  deleteNotification,
  adminMarkAsRead,
  adminArchiveNotification,
} from "../controllers/notificationController.js";
import {
  getMyStats,
  bulkMarkAsRead,
  bulkDeleteMine,
  getPreferences,
  updatePreferences,
  deleteMyReadNotifications,
} from "../controllers/notificationExtrasController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

import {
  authorize,
} from "../middleware/roleMiddleware.js";

const router = express.Router();

/* =========================================================
   AUTHENTICATION
========================================================= */

router.use(protect);

/* =========================================================
   CURRENT USER NOTIFICATIONS
========================================================= */

// Get my notifications
router.get(
  "/my",
  authorize("superadmin", "admin", "auditor"),
  getMyNotifications
);

// Unread notification count
const SELF = authorize("superadmin", "admin", "auditor");

router.get("/my/stats", SELF, getMyStats);
router.get("/preferences", SELF, getPreferences);
router.put("/preferences", SELF, updatePreferences);
router.patch("/bulk-read", SELF, bulkMarkAsRead);
router.delete("/bulk", SELF, bulkDeleteMine);
router.delete("/read", SELF, deleteMyReadNotifications);

router.get(
  "/unread-count",
  authorize("superadmin", "admin", "auditor"),
  getUnreadCount
);

/* =========================================================
   ADMIN / SUPERADMIN
========================================================= */

// Notification statistics
router.get(
  "/stats",
  authorize("superadmin", "admin"),
  getNotificationStats
);

// Get all notifications
router.get(
  "/",
  authorize("superadmin", "admin"),
  getAllNotifications
);

// Create notification
router.post(
  "/",
  authorize("superadmin", "admin"),
  createNotification
);

// Create notifications for multiple users
router.post(
  "/bulk",
  authorize("superadmin", "admin"),
  createBulkNotifications
);

/* =========================================================
   SINGLE NOTIFICATION
========================================================= */

// Get notification by ID
router.get(
  "/:id",
  authorize("superadmin", "admin", "auditor"),
  getNotificationById
);

/* =========================================================
   READ / UNREAD
========================================================= */

// Mark my notification as read
router.patch(
  "/:id/read",
  authorize("superadmin", "admin", "auditor"),
  markAsRead
);

// Mark my notification as unread
router.patch(
  "/:id/unread",
  authorize("superadmin", "admin", "auditor"),
  markAsUnread
);

// Mark all my notifications as read
router.patch(
  "/read-all",
  authorize("superadmin", "admin", "auditor"),
  markAllAsRead
);

/* =========================================================
   ARCHIVE
========================================================= */

// Archive my notification
router.patch(
  "/:id/archive",
  authorize("superadmin", "admin", "auditor"),
  archiveNotification
);

// Unarchive my notification
router.patch(
  "/:id/unarchive",
  authorize("superadmin", "admin", "auditor"),
  unarchiveNotification
);

/* =========================================================
   ADMIN ACTIONS
========================================================= */

// Admin mark any notification as read
router.patch(
  "/:id/admin-read",
  authorize("superadmin", "admin"),
  adminMarkAsRead
);

// Admin archive any notification
router.patch(
  "/:id/admin-archive",
  authorize("superadmin", "admin"),
  adminArchiveNotification
);

/* =========================================================
   DELETE
========================================================= */

// Delete my notification
router.delete(
  "/:id",
  authorize("superadmin", "admin", "auditor"),
  deleteMyNotification
);

// Admin/Superadmin delete any notification
router.delete(
  "/admin/:id",
  authorize("superadmin", "admin"),
  deleteNotification
);

export default router;