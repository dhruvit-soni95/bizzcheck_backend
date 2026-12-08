import express from "express";

import {
  getDashboard,
  getAuditorDashboard,
  getDashboardSummary,
  getRecentDashboardActivity,
} from "../controllers/dashboardController.js";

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
   MAIN DASHBOARD
========================================================= */

// Superadmin + Admin
router.get(
  "/",
  authorize("superadmin", "admin"),
  getDashboard
);

/* =========================================================
   AUDITOR DASHBOARD
========================================================= */

// Auditor-specific dashboard
// Auditor can only access their own dashboard
router.get(
  "/auditor",
  authorize("auditor"),
  getAuditorDashboard
);

/* =========================================================
   DASHBOARD SUMMARY
========================================================= */

// Summary statistics
// Superadmin + Admin
router.get(
  "/summary",
  authorize("superadmin", "admin"),
  getDashboardSummary
);

/* =========================================================
   RECENT ACTIVITY
========================================================= */

// Recent dashboard activity
// Superadmin + Admin
router.get(
  "/recent-activity",
  authorize("superadmin", "admin"),
  getRecentDashboardActivity
);

export default router;