import express from "express";

import {
  createService,
  getServices,
  getPublicServices,
  getServiceById,
  getServiceBySlug,
  updateService,
  toggleServiceActive,
  toggleServiceFeatured,
  deleteService,
  restoreService,
  searchServices,
  getServiceStats,
  updateServiceOrder,
  bulkUpdateServiceStatus,
} from "../controllers/serviceController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

import {
  authorize,
} from "../middleware/roleMiddleware.js";

const router = express.Router();

/* =========================================================
   PUBLIC ROUTES
========================================================= */

// Get active/public services
router.get(
  "/public",
  getPublicServices
);

// Get public service by slug
router.get(
  "/slug/:slug",
  getServiceBySlug
);

/* =========================================================
   PROTECTED ROUTES
========================================================= */

router.use(protect);

/* =========================================================
   STATISTICS / SEARCH
========================================================= */

// Service statistics
router.get(
  "/stats",
  authorize("superadmin", "admin"),
  getServiceStats
);

// Search services
router.get(
  "/search",
  authorize("superadmin", "admin"),
  searchServices
);

/* =========================================================
   SERVICE LIST
========================================================= */

// Get all services
router.get(
  "/",
  authorize("superadmin", "admin"),
  getServices
);

/* =========================================================
   CREATE
========================================================= */

// Create service
router.post(
  "/",
  authorize("superadmin", "admin"),
  createService
);

/* =========================================================
   BULK ACTIONS
========================================================= */

// Bulk update service status
router.patch(
  "/bulk/status",
  authorize("superadmin", "admin"),
  bulkUpdateServiceStatus
);

// Update service ordering
router.patch(
  "/order",
  authorize("superadmin", "admin"),
  updateServiceOrder
);

/* =========================================================
   SERVICE DETAILS
========================================================= */

// Get service by ID
router.get(
  "/:id",
  authorize("superadmin", "admin"),
  getServiceById
);

// Update service
router.put(
  "/:id",
  authorize("superadmin", "admin"),
  updateService
);

/* =========================================================
   ACTIVE / INACTIVE
========================================================= */

// Toggle active status
router.patch(
  "/:id/toggle-active",
  authorize("superadmin", "admin"),
  toggleServiceActive
);

/* =========================================================
   FEATURED
========================================================= */

// Toggle featured status
router.patch(
  "/:id/toggle-featured",
  authorize("superadmin", "admin"),
  toggleServiceFeatured
);

/* =========================================================
   RESTORE
========================================================= */

// Restore deleted service
router.patch(
  "/:id/restore",
  authorize("superadmin", "admin"),
  restoreService
);

/* =========================================================
   DELETE
========================================================= */

// Only Superadmin can permanently delete
router.delete(
  "/:id",
  authorize("superadmin", "admin"),
  deleteService
);

export default router;