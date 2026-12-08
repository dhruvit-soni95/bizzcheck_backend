// ============================================================
// AUDIT CATEGORY ROUTES
// backend/src/routes/auditCategoryRoutes.js
// ============================================================

import express from "express";

import {
  getAuditCategories,
  getAuditCategoryById,
  createAuditCategory,
  updateAuditCategory,
  deleteAuditCategory,
  toggleAuditCategoryStatus,
  getAuditCategoryStats,
} from "../controllers/auditCategoryController.js";

import {
  protect,
  authorize,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// ============================================================
// AUTHENTICATION
// ============================================================

router.use(protect);

// ============================================================
// STATISTICS
// ============================================================

router.get(
  "/stats",
  authorize(
    "superadmin",
    "admin"
  ),
  getAuditCategoryStats
);

// ============================================================
// GET ALL
// ============================================================

router.get(
  "/",
  authorize(
    "superadmin",
    "admin",
    "auditor"
  ),
  getAuditCategories
);

// ============================================================
// CREATE
// ============================================================

router.post(
  "/",
  authorize(
    "superadmin",
    "admin"
  ),
  createAuditCategory
);

// ============================================================
// GET SINGLE
// ============================================================

router.get(
  "/:id",
  authorize(
    "superadmin",
    "admin",
    "auditor"
  ),
  getAuditCategoryById
);

// ============================================================
// UPDATE
// ============================================================

router.put(
  "/:id",
  authorize(
    "superadmin",
    "admin"
  ),
  updateAuditCategory
);

// ============================================================
// DELETE
// ============================================================

router.delete(
  "/:id",
  authorize("superadmin", "admin"),
  deleteAuditCategory
);

// ============================================================
// TOGGLE STATUS
// ============================================================

router.patch(
  "/:id/status",
  authorize(
    "superadmin",
    "admin"
  ),
  toggleAuditCategoryStatus
);

export default router;