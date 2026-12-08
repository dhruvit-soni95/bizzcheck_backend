
import express from "express";

import {
  createCourse,
  getCourses,
  getPublishedCourses,
  getCourseById,
  getCourseBySlug,
  updateCourse,
  publishCourse,
  unpublishCourse,
  archiveCourse,
  restoreCourse,
  toggleFeaturedCourse,
  toggleCourseActive,
  incrementEnrollment,
  decrementEnrollment,
  getCourseStats,
  deleteCourse,
} from "../controllers/courseController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorize } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/public", getPublishedCourses);
router.get("/slug/:slug", getCourseBySlug);

router.use(protect);

router.get(
  "/stats",
  authorize("superadmin", "admin"),
  getCourseStats
);

router.get(
  "/",
  authorize("superadmin", "admin"),
  getCourses
);

router.post(
  "/",
  authorize("superadmin", "admin"),
  createCourse
);

router.get(
  "/:id",
  authorize("superadmin", "admin"),
  getCourseById
);

router.put(
  "/:id",
  authorize("superadmin", "admin"),
  updateCourse
);

router.patch(
  "/:id/publish",
  authorize("superadmin", "admin"),
  publishCourse
);

router.patch(
  "/:id/unpublish",
  authorize("superadmin", "admin"),
  unpublishCourse
);

router.patch(
  "/:id/archive",
  authorize("superadmin", "admin"),
  archiveCourse
);

router.patch(
  "/:id/restore",
  authorize("superadmin", "admin"),
  restoreCourse
);

router.patch(
  "/:id/featured",
  authorize("superadmin", "admin"),
  toggleFeaturedCourse
);

router.patch(
  "/:id/active",
  authorize("superadmin", "admin"),
  toggleCourseActive
);

router.patch(
  "/:id/enrollment/increment",
  authorize("superadmin", "admin"),
  incrementEnrollment
);

router.patch(
  "/:id/enrollment/decrement",
  authorize("superadmin", "admin"),
  decrementEnrollment
);

router.delete(
  "/:id",
  authorize("superadmin", "admin"),
  deleteCourse
);

export default router;





























// import express from "express";

// import {
//   createCourse,
//   getCourses,
//   getPublishedCourses,
//   getCourseById,
//   getCourseBySlug,
//   updateCourse,
//   publishCourse,
//   unpublishCourse,
//   archiveCourse,
//   restoreCourse,
//   toggleFeaturedCourse,
//   toggleCourseActive,
//   incrementEnrollment,
//   decrementEnrollment,
//   getCourseStats,
//   deleteCourse,
// } from "../controllers/courseController.js";

// import {
//   protect,
// } from "../middleware/authMiddleware.js";

// import {
//   authorize,
// } from "../middleware/roleMiddleware.js";

// const router = express.Router();

// /* =========================================================
//    PUBLIC ROUTES
// ========================================================= */

// // Get published courses
// router.get(
//   "/public",
//   getPublishedCourses
// );

// // Get published course by slug
// router.get(
//   "/slug/:slug",
//   getCourseBySlug
// );

// /* =========================================================
//    PROTECTED ROUTES
// ========================================================= */

// router.use(protect);

// /* =========================================================
//    COURSE STATISTICS
// ========================================================= */

// router.get(
//   "/stats",
//   authorize("superadmin", "admin"),
//   getCourseStats
// );

// /* =========================================================
//    COURSE LIST
// ========================================================= */

// // Get all courses
// router.get(
//   "/",
//   authorize("superadmin", "admin"),
//   getCourses
// );

// /* =========================================================
//    CREATE COURSE
// ========================================================= */

// // Create course
// router.post(
//   "/",
//   authorize("superadmin", "admin"),
//   createCourse
// );

// /* =========================================================
//    COURSE DETAILS
// ========================================================= */

// // Get course by ID
// router.get(
//   "/:id",
//   authorize("superadmin", "admin"),
//   getCourseById
// );

// // Update course
// router.put(
//   "/:id",
//   authorize("superadmin", "admin"),
//   updateCourse
// );

// /* =========================================================
//    PUBLISH / UNPUBLISH
// ========================================================= */

// // Publish course
// router.patch(
//   "/:id/publish",
//   authorize("superadmin", "admin"),
//   publishCourse
// );

// // Unpublish course
// router.patch(
//   "/:id/unpublish",
//   authorize("superadmin", "admin"),
//   unpublishCourse
// );

// /* =========================================================
//    ARCHIVE / RESTORE
// ========================================================= */

// // Archive course
// router.patch(
//   "/:id/archive",
//   authorize("superadmin", "admin"),
//   archiveCourse
// );

// // Restore course
// router.patch(
//   "/:id/restore",
//   authorize("superadmin", "admin"),
//   restoreCourse
// );

// /* =========================================================
//    FEATURED
// ========================================================= */

// // Toggle featured status
// router.patch(
//   "/:id/featured",
//   authorize("superadmin", "admin"),
//   toggleFeaturedCourse
// );

// /* =========================================================
//    ACTIVE / INACTIVE
// ========================================================= */

// // Toggle active status
// router.patch(
//   "/:id/active",
//   authorize("superadmin", "admin"),
//   toggleCourseActive
// );

// /* =========================================================
//    ENROLLMENT
// ========================================================= */

// // Increment enrollment
// router.patch(
//   "/:id/enrollment/increment",
//   authorize("superadmin", "admin"),
//   incrementEnrollment
// );

// // Decrement enrollment
// router.patch(
//   "/:id/enrollment/decrement",
//   authorize("superadmin", "admin"),
//   decrementEnrollment
// );

// /* =========================================================
//    DELETE
// ========================================================= */

// // Only Superadmin can permanently delete
// router.delete(
//   "/:id",
//   authorize("superadmin", "admin"),
//   deleteCourse
// );

// export default router;