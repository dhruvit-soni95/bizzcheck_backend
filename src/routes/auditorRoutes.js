// backend/src/routes/auditorRoutes.js

import express from "express";

import {
  getAuditorProfile,
  updateAuditorProfile,

  getAuditorDashboard,

  getMyAssignments,
  getMyAudits,

  getAssignmentById,
  getMyAuditById,

  acceptAssignment,
  rejectAssignment,

  startAudit,

  getAuditQuestions,
  getAuditResponses,
  saveAuditResponse,
  submitAudit,

  getAuditEvidence,
  createEvidence,
  deleteEvidence,

  getCorrectiveActions,
  createCorrectiveAction,
  updateCorrectiveAction,
  submitCorrectiveAction,

  getAuditHistory,

  getAuditorStats,

  getAuditorNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getNotificationCount,

  updateAuditProgress,

  getAssignmentSummary,
} from "../controllers/auditorController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorize } from "../middleware/roleMiddleware.js";

const router = express.Router();

/* =========================================================
   AUTHENTICATION
   All auditor routes require a valid logged-in user
========================================================= */

router.use(protect);

/* =========================================================
   AUDITOR DASHBOARD
========================================================= */

// GET /api/auditors/dashboard
router.get(
  "/dashboard",
  authorize("auditor"),
  getAuditorDashboard
);

/* =========================================================
   AUDITOR PROFILE
========================================================= */

// GET /api/auditors/profile
router.get(
  "/profile",
  authorize("auditor"),
  getAuditorProfile
);

// PUT /api/auditors/profile
router.put(
  "/profile",
  authorize("auditor"),
  updateAuditorProfile
);

/* =========================================================
   AUDITOR STATISTICS
========================================================= */

// GET /api/auditors/stats
router.get(
  "/stats",
  authorize("auditor"),
  getAuditorStats
);

/* =========================================================
   ASSIGNMENT SUMMARY
========================================================= */

// GET /api/auditors/assignment-summary
router.get(
  "/assignment-summary",
  authorize("auditor"),
  getAssignmentSummary
);

/* =========================================================
   MY ASSIGNMENTS
========================================================= */

// GET /api/auditors/assignments
router.get(
  "/assignments",
  authorize("auditor"),
  getMyAssignments
);

/* =========================================================
   MY AUDITS
========================================================= */

// GET /api/auditors/audits
router.get(
  "/audits",
  authorize("auditor"),
  getMyAudits
);

// GET /api/auditors/audits/history
router.get(
  "/audits/history",
  authorize("auditor"),
  getAuditHistory
);

/* =========================================================
   ASSIGNMENT DETAILS
========================================================= */

// GET /api/auditors/assignments/:id
router.get(
  "/assignments/:id",
  authorize("auditor"),
  getAssignmentById
);

/* =========================================================
   AUDIT DETAILS
========================================================= */

// GET /api/auditors/audits/:id
router.get(
  "/audits/:id",
  authorize("auditor"),
  getMyAuditById
);

/* =========================================================
   ASSIGNMENT ACTIONS
========================================================= */

// PATCH /api/auditors/assignments/:id/accept
router.patch(
  "/assignments/:id/accept",
  authorize("auditor"),
  acceptAssignment
);

// PATCH /api/auditors/assignments/:id/reject
router.patch(
  "/assignments/:id/reject",
  authorize("auditor"),
  rejectAssignment
);

/* =========================================================
   AUDIT ACTIONS
========================================================= */

// PATCH /api/auditors/audits/:id/start
router.patch(
  "/audits/:id/start",
  authorize("auditor"),
  startAudit
);

// PATCH /api/auditors/audits/:id/progress
router.patch(
  "/audits/:id/progress",
  authorize("auditor"),
  updateAuditProgress
);

// POST /api/auditors/audits/:id/submit
router.post(
  "/audits/:id/submit",
  authorize("auditor"),
  submitAudit
);

/* =========================================================
   AUDIT QUESTIONS
========================================================= */

// GET /api/auditors/audits/:id/questions
router.get(
  "/audits/:id/questions",
  authorize("auditor"),
  getAuditQuestions
);

/* =========================================================
   AUDIT RESPONSES
========================================================= */

// GET /api/auditors/audits/:id/responses
router.get(
  "/audits/:id/responses",
  authorize("auditor"),
  getAuditResponses
);

// POST /api/auditors/audits/:id/responses
router.post(
  "/audits/:id/responses",
  authorize("auditor"),
  saveAuditResponse
);

/* =========================================================
   AUDIT EVIDENCE
========================================================= */

// GET /api/auditors/audits/:id/evidence
router.get(
  "/audits/:id/evidence",
  authorize("auditor"),
  getAuditEvidence
);

// POST /api/auditors/audits/:id/evidence
router.post(
  "/audits/:id/evidence",
  authorize("auditor"),
  createEvidence
);

// DELETE /api/auditors/evidence/:id
router.delete(
  "/evidence/:id",
  authorize("auditor"),
  deleteEvidence
);

/* =========================================================
   CORRECTIVE ACTIONS
========================================================= */

// GET /api/auditors/audits/:id/corrective-actions
router.get(
  "/audits/:id/corrective-actions",
  authorize("auditor"),
  getCorrectiveActions
);

// POST /api/auditors/audits/:id/corrective-actions
router.post(
  "/audits/:id/corrective-actions",
  authorize("auditor"),
  createCorrectiveAction
);

// PUT /api/auditors/corrective-actions/:id
router.put(
  "/corrective-actions/:id",
  authorize("auditor"),
  updateCorrectiveAction
);

// POST /api/auditors/corrective-actions/:id/submit
router.post(
  "/corrective-actions/:id/submit",
  authorize("auditor"),
  submitCorrectiveAction
);

/* =========================================================
   NOTIFICATIONS
========================================================= */

// GET /api/auditors/notifications
router.get(
  "/notifications",
  authorize("auditor"),
  getAuditorNotifications
);

// GET /api/auditors/notifications/count
router.get(
  "/notifications/count",
  authorize("auditor"),
  getNotificationCount
);

// PATCH /api/auditors/notifications/:id/read
router.patch(
  "/notifications/:id/read",
  authorize("auditor"),
  markNotificationRead
);

// PATCH /api/auditors/notifications/read-all
router.patch(
  "/notifications/read-all",
  authorize("auditor"),
  markAllNotificationsRead
);

export default router;