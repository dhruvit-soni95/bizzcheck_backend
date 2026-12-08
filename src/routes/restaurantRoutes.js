/**
 * ============================================================
 * BizzCheck - Restaurant Routes
 * ============================================================
 *
 * Handles:
 *
 *  - Restaurant count
 *  - Restaurant search
 *  - Restaurant list
 *  - Create restaurant
 *  - Restaurant details
 *  - Restaurant dashboard
 *  - Restaurant statistics
 *  - Restaurant audits
 *  - Update restaurant
 *  - Assign auditor
 *  - Remove auditor
 *  - Restore restaurant
 *  - Delete restaurant
 *
 * Access:
 *
 *  SUPERADMIN
 *      Full restaurant management access
 *
 *  ADMIN
 *      Restaurant management access
 *
 *  AUDITOR
 *      Can view only restaurants connected
 *      to their assignment/audits
 *
 * ============================================================
 */

import express from "express";

/* ============================================================
   CONTROLLER
============================================================ */

import {
  createRestaurant,
  getRestaurants,
  getRestaurantById,
  updateRestaurant,
  deleteRestaurant,
  restoreRestaurant,
  assignAuditor,
  removeAuditor,
  getRestaurantAudits,
  getRestaurantStats,
  getRestaurantDashboard,
  searchRestaurants,
  getRestaurantCount,
} from "../controllers/restaurantController.js";

/* ============================================================
   AUTHENTICATION
============================================================ */

import {
  protect,
} from "../middleware/authMiddleware.js";

/* ============================================================
   ROLE AUTHORIZATION
============================================================ */

import {
  authorize,
} from "../middleware/roleMiddleware.js";

/* ============================================================
   FILE UPLOAD
============================================================ */

import {
  uploadRestaurantDocuments,
  setUploadFolder,
  handleUploadError,
} from "../middleware/uploadMiddleware.js";

/* ============================================================
   ROUTER
============================================================ */

const router =
  express.Router();

/* ============================================================
   AUTHENTICATION
============================================================ */

/*
 * Every restaurant route requires
 * an authenticated user.
 */
router.use(protect);

/* ============================================================
   RESTAURANT COUNT
============================================================ */

/*
 * GET
 * /api/restaurants/count
 *
 * Used by:
 *
 *  - SuperAdmin dashboard
 *  - Admin dashboard
 *  - Restaurant management statistics
 *
 * Auditor does not use the global restaurant
 * count endpoint because their restaurant
 * visibility is assignment-specific.
 */
router.get(
  "/count",
  authorize(
    "superadmin",
    "admin"
  ),
  getRestaurantCount
);

/* ============================================================
   RESTAURANT SEARCH
============================================================ */

/*
 * GET
 * /api/restaurants/search?q=restaurant
 *
 * Used for:
 *
 *  - Restaurant selectors
 *  - Search dropdowns
 *  - Audit creation
 *  - Invoice selection
 *  - Admin management
 */
router.get(
  "/search",
  authorize(
    "superadmin",
    "admin"
  ),
  searchRestaurants
);

/* ============================================================
   RESTAURANT LIST
============================================================ */

/*
 * GET
 * /api/restaurants
 *
 * SuperAdmin:
 *   All restaurants
 *
 * Admin:
 *   All restaurants
 *
 * Auditor:
 *   Restaurants connected to:
 *
 *   - assignedAuditor
 *   - AuditAssignment
 *   - Audit
 *
 * Therefore auditors are intentionally
 * allowed to access this endpoint.
 */
router.get(
  "/",
  authorize(
    "superadmin",
    "admin",
    "auditor"
  ),
  getRestaurants
);

/* ============================================================
   CREATE RESTAURANT
============================================================ */

/*
 * POST
 * /api/restaurants
 *
 * Only:
 *
 *  - SuperAdmin
 *  - Admin
 *
 * Supports:
 *
 *  - Normal restaurant fields
 *  - FormData fields
 *  - Restaurant documents
 *
 * Frontend field:
 *
 *   documents
 *
 * Maximum:
 *
 *   10 files
 *
 * Maximum:
 *
 *   25 MB per file
 *
 * Uploaded files are stored in:
 *
 *   uploads/restaurants/
 *
 * Multer places uploaded files
 * inside:
 *
 *   req.files
 *
 * and normal FormData fields inside:
 *
 *   req.body
 */
router.post(
  "/",
  authorize(
    "superadmin",
    "admin"
  ),

  /*
   * Store restaurant uploads
   * inside uploads/restaurants.
   */
  setUploadFolder(
    "restaurants"
  ),

  /*
   * Accept:
   *
   * documents[]
   *
   * Maximum 10 files.
   */
  uploadRestaurantDocuments.array(
    "documents",
    10
  ),

  /*
   * Convert Multer/file validation
   * errors into JSON responses.
   */
  handleUploadError,

  /*
   * Create restaurant.
   */
  createRestaurant
);

/* ============================================================
   RESTAURANT DASHBOARD
============================================================ */

/*
 * GET
 * /api/restaurants/:id/dashboard
 *
 * Contains:
 *
 *  - Restaurant
 *  - Recent audits
 *  - Recent assignments
 *  - Recent invoices
 *  - Recent certificates
 *
 * Auditor access is checked inside
 * getRestaurantDashboard().
 */
router.get(
  "/:id/dashboard",
  authorize(
    "superadmin",
    "admin",
    "auditor"
  ),
  getRestaurantDashboard
);

/* ============================================================
   RESTAURANT STATISTICS
============================================================ */

/*
 * GET
 * /api/restaurants/:id/stats
 *
 * Contains:
 *
 *  - Total audits
 *  - Pending audits
 *  - Assigned audits
 *  - In-progress audits
 *  - Submitted audits
 *  - Completed audits
 *  - Passed audits
 *  - Failed audits
 *  - Certificates
 *  - Invoices
 *  - Average score
 *  - Highest score
 *  - Lowest score
 *
 * Auditor access is checked inside
 * getRestaurantStats().
 */
router.get(
  "/:id/stats",
  authorize(
    "superadmin",
    "admin",
    "auditor"
  ),
  getRestaurantStats
);

/* ============================================================
   RESTAURANT AUDITS
============================================================ */

/*
 * GET
 * /api/restaurants/:id/audits
 *
 * SuperAdmin/Admin:
 *   All audits for restaurant
 *
 * Auditor:
 *   Only audits connected to that auditor
 */
router.get(
  "/:id/audits",
  authorize(
    "superadmin",
    "admin",
    "auditor"
  ),
  getRestaurantAudits
);

/* ============================================================
   GET RESTAURANT BY ID
============================================================ */

/*
 * GET
 * /api/restaurants/:id
 *
 * SuperAdmin/Admin:
 *   Full access
 *
 * Auditor:
 *   Only if the restaurant is connected
 *   to their assignment/audit.
 */
router.get(
  "/:id",
  authorize(
    "superadmin",
    "admin",
    "auditor"
  ),
  getRestaurantById
);

/* ============================================================
   UPDATE RESTAURANT
============================================================ */

/*
 * PUT
 * /api/restaurants/:id
 *
 * Only:
 *
 *  - SuperAdmin
 *  - Admin
 *
 * Supports:
 *
 *  - Restaurant information
 *  - Address
 *  - Business details
 *  - Audit request
 *  - Audit requirements
 *  - Services
 *  - Pricing
 *  - Documents
 *  - Compliance
 *  - Status
 *  - Notes
 *
 * Frontend field:
 *
 *   documents
 *
 * Maximum:
 *
 *   10 files
 *
 * Maximum:
 *
 *   25 MB per file
 *
 * Existing documents can continue
 * to be managed by the controller.
 */
router.put(
  "/:id",
  authorize(
    "superadmin",
    "admin"
  ),

  /*
   * Store restaurant uploads
   * inside uploads/restaurants.
   */
  setUploadFolder(
    "restaurants"
  ),

  /*
   * Accept restaurant documents.
   */
  uploadRestaurantDocuments.array(
    "documents",
    10
  ),

  /*
   * Handle upload errors before
   * controller execution.
   */
  handleUploadError,

  /*
   * Update restaurant.
   */
  updateRestaurant
);

/* ============================================================
   ASSIGN AUDITOR
============================================================ */

/*
 * PATCH
 * /api/restaurants/:id/assign-auditor
 *
 * Body:
 *
 * {
 *   "auditorId": "..."
 * }
 *
 * Only:
 *
 *  - SuperAdmin
 *  - Admin
 *
 * Controller validates that the selected
 * user is:
 *
 *  role   = auditor
 *  status = active
 *  isDeleted != true
 *
 * It also:
 *
 *  - Saves assignedAuditor
 *  - Saves assignedAuditorName
 *  - Saves assignedAuditorEmail
 *  - Saves assignedAuditorId
 *  - Saves assignedBy
 *  - Saves assignedAt
 *  - Updates auditStatus
 *  - Sends notification to auditor
 *  - Creates ActivityLog
 */
router.patch(
  "/:id/assign-auditor",
  authorize(
    "superadmin",
    "admin"
  ),
  assignAuditor
);

/* ============================================================
   REMOVE AUDITOR
============================================================ */

/*
 * PATCH
 * /api/restaurants/:id/remove-auditor
 *
 * Only:
 *
 *  - SuperAdmin
 *  - Admin
 *
 * Removes the restaurant-level auditor
 * assignment.
 */
router.patch(
  "/:id/remove-auditor",
  authorize(
    "superadmin",
    "admin"
  ),
  removeAuditor
);

/* ============================================================
   RESTORE RESTAURANT
============================================================ */

/*
 * PATCH
 * /api/restaurants/:id/restore
 *
 * Restores a soft-deleted restaurant.
 *
 * Only:
 *
 *  - SuperAdmin
 *  - Admin
 */
router.patch(
  "/:id/restore",
  authorize(
    "superadmin",
    "admin"
  ),
  restoreRestaurant
);

/* ============================================================
   DELETE RESTAURANT
============================================================ */

/*
 * DELETE
 * /api/restaurants/:id
 *
 * Only SuperAdmin can delete a restaurant.
 *
 * The controller performs a SOFT DELETE.
 *
 * The restaurant will NOT be physically removed
 * from MongoDB.
 *
 * The controller also prevents deletion when
 * the restaurant has:
 *
 *  - Active audit
 *  - Active audit assignment
 */
router.delete(
  "/:id",
  authorize("superadmin", "admin"),
  deleteRestaurant
);

/* ============================================================
   EXPORT
============================================================ */

export default router;
