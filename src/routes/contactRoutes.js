// Backend/src/routes/contactRoutes.js

import express from "express";

import {
  createContactMessage,
  getContactMessages,
  getContactMessageById,
  markAsRead,
  updateContactStatus,
  updateContactPriority,
  assignContactMessage,
  replyToContactMessage,
  updateInternalNotes,
  setFollowUp,
  markAsSpam,
  removeFromSpam,
  closeContactMessage,
  getContactStats,
  deleteContactMessage,
} from "../controllers/contactController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorize } from "../middleware/roleMiddleware.js";

const router = express.Router();

/* =========================================================
   PUBLIC
========================================================= */

// Website contact form
// No login required
router.post(
  "/",
  createContactMessage
);

/* =========================================================
   PROTECTED ADMIN ROUTES
========================================================= */

router.use(protect);

/* =========================================================
   STATISTICS
========================================================= */

router.get(
  "/stats",
  authorize("superadmin", "admin"),
  getContactStats
);

/* =========================================================
   CONTACT MESSAGES
========================================================= */

// Get all contact messages
router.get(
  "/",
  authorize("superadmin", "admin"),
  getContactMessages
);

// Get single contact message
router.get(
  "/:id",
  authorize("superadmin", "admin"),
  getContactMessageById
);

/* =========================================================
   MARK AS READ
========================================================= */

// Mark message as read
router.patch(
  "/:id/read",
  authorize("superadmin", "admin"),
  markAsRead
);

/* =========================================================
   STATUS
========================================================= */

// Update contact message status
router.patch(
  "/:id/status",
  authorize("superadmin", "admin"),
  updateContactStatus
);

/* =========================================================
   PRIORITY
========================================================= */

// Update contact message priority
router.patch(
  "/:id/priority",
  authorize("superadmin", "admin"),
  updateContactPriority
);

/* =========================================================
   ASSIGN
========================================================= */

// Assign message to admin
router.patch(
  "/:id/assign",
  authorize("superadmin", "admin"),
  assignContactMessage
);

/* =========================================================
   REPLY
========================================================= */

// Reply to customer
router.post(
  "/:id/reply",
  authorize("superadmin", "admin"),
  replyToContactMessage
);

/* =========================================================
   INTERNAL NOTES
========================================================= */

// Update internal notes
router.patch(
  "/:id/notes",
  authorize("superadmin", "admin"),
  updateInternalNotes
);

/* =========================================================
   FOLLOW-UP
========================================================= */

// Set or update follow-up
router.patch(
  "/:id/follow-up",
  authorize("superadmin", "admin"),
  setFollowUp
);

/* =========================================================
   SPAM
========================================================= */

// Mark as spam
router.patch(
  "/:id/spam",
  authorize("superadmin", "admin"),
  markAsSpam
);

// Remove from spam
router.patch(
  "/:id/remove-spam",
  authorize("superadmin", "admin"),
  removeFromSpam
);

/* =========================================================
   CLOSE
========================================================= */

// Close contact message
router.patch(
  "/:id/close",
  authorize("superadmin", "admin"),
  closeContactMessage
);

/* =========================================================
   DELETE
========================================================= */

// Only Superadmin can permanently delete
router.delete(
  "/:id",
  authorize("superadmin", "admin"),
  deleteContactMessage
);

export default router;