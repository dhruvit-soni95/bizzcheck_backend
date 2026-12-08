// backend/src/routes/reportRoutes.js

import express from "express";

import {
  createReport,
  getReports,
  getMyReports,
  getReportById,
  getReportByNumber,
  getReportByAudit,
  getReportsByRestaurant,
  updateReport,
  publishReport,
  unpublishReport,
  regenerateReport,
  deleteReport,
  getReportStats,
  getRecentReports,
} from "../controllers/reportController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorize } from "../middleware/roleMiddleware.js";

const router = express.Router();

/* =========================================================
   AUTHENTICATION
========================================================= */

router.use(protect);

/* =========================================================
   STATISTICS
========================================================= */

// GET /api/reports/stats
router.get(
  "/stats",
  authorize("superadmin", "admin", "auditor"),
  getReportStats
);

/* =========================================================
   RECENT REPORTS
========================================================= */

// GET /api/reports/recent
router.get(
  "/recent",
  authorize("superadmin", "admin", "auditor"),
  getRecentReports
);

/* =========================================================
   MY REPORTS
========================================================= */

// GET /api/reports/my
router.get(
  "/my",
  authorize("superadmin", "admin", "auditor"),
  getMyReports
);

/* =========================================================
   REPORT BY NUMBER
========================================================= */

// GET /api/reports/number/:reportNumber
router.get(
  "/number/:reportNumber",
  authorize("superadmin", "admin", "auditor"),
  getReportByNumber
);

/* =========================================================
   REPORT BY AUDIT
========================================================= */

// GET /api/reports/audit/:auditId
router.get(
  "/audit/:auditId",
  authorize("superadmin", "admin", "auditor"),
  getReportByAudit
);

/* =========================================================
   REPORTS BY RESTAURANT
========================================================= */

// GET /api/reports/restaurant/:restaurantId
router.get(
  "/restaurant/:restaurantId",
  authorize("superadmin", "admin", "auditor"),
  getReportsByRestaurant
);

/* =========================================================
   REPORT LIST
========================================================= */

// GET /api/reports
router.get(
  "/",
  authorize("superadmin", "admin", "auditor"),
  getReports
);

/* =========================================================
   CREATE / GENERATE REPORT
========================================================= */

// POST /api/reports
router.post(
  "/",
  authorize("superadmin", "admin"),
  createReport
);

/* =========================================================
   REPORT DETAILS
========================================================= */

// GET /api/reports/:id
router.get(
  "/:id",
  authorize("superadmin", "admin", "auditor"),
  getReportById
);

/* =========================================================
   UPDATE REPORT
========================================================= */

// PUT /api/reports/:id
router.put(
  "/:id",
  authorize("superadmin", "admin"),
  updateReport
);

/* =========================================================
   REGENERATE REPORT
========================================================= */

// POST /api/reports/:id/regenerate
router.post(
  "/:id/regenerate",
  authorize("superadmin", "admin"),
  regenerateReport
);

/* =========================================================
   PUBLISH REPORT
========================================================= */

// PATCH /api/reports/:id/publish
router.patch(
  "/:id/publish",
  authorize("superadmin", "admin"),
  publishReport
);

/* =========================================================
   UNPUBLISH REPORT
========================================================= */

// PATCH /api/reports/:id/unpublish
router.patch(
  "/:id/unpublish",
  authorize("superadmin", "admin"),
  unpublishReport
);

/* =========================================================
   DELETE REPORT
========================================================= */

// Only Superadmin can permanently delete reports.

// DELETE /api/reports/:id
router.delete(
  "/:id",
  authorize("superadmin", "admin"),
  deleteReport
);

export default router;