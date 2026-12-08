// backend/src/routes/assignmentRoutes.js

import express from "express";

import {
  createAssignment,
  getAssignments,
  getMyAssignments,
  getAssignmentById,
  acceptAssignment,
  rejectAssignment,
  startAssignment,
  submitAssignment,
  completeAssignment,
  cancelAssignment,
  updateAssignment,
  reassignAuditor,
  updateCompletionPercentage,
  deleteAssignment,
  getAssignmentStats,
} from "../controllers/assignmentController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

import {
  authorize,
} from "../middleware/roleMiddleware.js";

const router = express.Router();

/* ================================================================
   ALL ASSIGNMENT ROUTES REQUIRE LOGIN
================================================================ */

router.use(protect);

/* ================================================================
   ASSIGNMENT STATISTICS
================================================================ */

/**
 * GET /api/assignments/stats
 *
 * SuperAdmin/Admin
 */
router.get(
  "/stats",
  authorize("superadmin", "admin"),
  getAssignmentStats
);

/* ================================================================
   MY ASSIGNMENTS
================================================================ */

/**
 * GET /api/assignments/my
 *
 * Auditor:
 * Returns assignments belonging to logged-in auditor.
 *
 * Admin/SuperAdmin:
 * Controller can also handle their assignments if required.
 */
router.get(
  "/my",
  authorize(
    "superadmin",
    "admin",
    "auditor"
  ),
  getMyAssignments
);

/* ================================================================
   GET ALL ASSIGNMENTS
================================================================ */

/**
 * GET /api/assignments
 *
 * SuperAdmin/Admin
 */
router.get(
  "/",
  authorize(
    "superadmin",
    "admin"
  ),
  getAssignments
);

/* ================================================================
   CREATE ASSIGNMENT
================================================================ */

/**
 * POST /api/assignments
 *
 * SuperAdmin/Admin assign an audit to an auditor.
 */
router.post(
  "/",
  authorize(
    "superadmin",
    "admin"
  ),
  createAssignment
);

/* ================================================================
   GET SINGLE ASSIGNMENT
================================================================ */

/**
 * GET /api/assignments/:id
 *
 * SuperAdmin/Admin/Auditor
 */
router.get(
  "/:id",
  authorize(
    "superadmin",
    "admin",
    "auditor"
  ),
  getAssignmentById
);

/* ================================================================
   UPDATE ASSIGNMENT
================================================================ */

/**
 * PUT /api/assignments/:id
 *
 * SuperAdmin/Admin
 */
router.put(
  "/:id",
  authorize(
    "superadmin",
    "admin"
  ),
  updateAssignment
);

/* ================================================================
   REASSIGN AUDITOR
================================================================ */

/**
 * PUT /api/assignments/:id/reassign
 *
 * SuperAdmin/Admin
 */
router.put(
  "/:id/reassign",
  authorize(
    "superadmin",
    "admin"
  ),
  reassignAuditor
);

/* ================================================================
   UPDATE COMPLETION %
================================================================ */

/**
 * PATCH /api/assignments/:id/progress
 *
 * Auditor can update progress.
 *
 * Admin/SuperAdmin can also update it if needed.
 */
router.patch(
  "/:id/progress",
  authorize(
    "superadmin",
    "admin",
    "auditor"
  ),
  updateCompletionPercentage
);

/* ================================================================
   ACCEPT ASSIGNMENT
================================================================ */

/**
 * PATCH /api/assignments/:id/accept
 *
 * Auditor accepts assigned audit.
 */
router.patch(
  "/:id/accept",
  authorize("auditor"),
  acceptAssignment
);

/* ================================================================
   REJECT ASSIGNMENT
================================================================ */

/**
 * PATCH /api/assignments/:id/reject
 *
 * Auditor rejects assigned audit.
 */
router.patch(
  "/:id/reject",
  authorize("auditor"),
  rejectAssignment
);

/* ================================================================
   START ASSIGNMENT
================================================================ */

/**
 * PATCH /api/assignments/:id/start
 *
 * Auditor starts the audit.
 */
router.patch(
  "/:id/start",
  authorize("auditor"),
  startAssignment
);

/* ================================================================
   SUBMIT ASSIGNMENT
================================================================ */

/**
 * PATCH /api/assignments/:id/submit
 *
 * Auditor submits completed audit.
 */
router.patch(
  "/:id/submit",
  authorize("auditor"),
  submitAssignment
);

/* ================================================================
   COMPLETE ASSIGNMENT
================================================================ */

/**
 * PATCH /api/assignments/:id/complete
 *
 * Admin/SuperAdmin completes/approves assignment.
 */
router.patch(
  "/:id/complete",
  authorize(
    "superadmin",
    "admin"
  ),
  completeAssignment
);

/* ================================================================
   CANCEL ASSIGNMENT
================================================================ */

/**
 * PATCH /api/assignments/:id/cancel
 *
 * Admin/SuperAdmin can cancel assignment.
 */
router.patch(
  "/:id/cancel",
  authorize(
    "superadmin",
    "admin"
  ),
  cancelAssignment
);

/* ================================================================
   DELETE ASSIGNMENT
================================================================ */

/**
 * DELETE /api/assignments/:id
 *
 * Only SuperAdmin can delete assignment.
 */
router.delete(
  "/:id",
  authorize("superadmin", "admin"),
  deleteAssignment
);

export default router;