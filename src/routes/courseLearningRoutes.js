
import express from "express";

import {
  enrollInFreeCourse,
  getMyCourse,
  updateLessonProgress,
  markLessonComplete,
  getMyEnrollments,
  getCourseTestMode,
  testEnrollInCourse,
} from "../controllers/courseLearningController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.get(
  "/my-enrollments",
  getMyEnrollments
);

router.get("/test-mode", getCourseTestMode);
router.post("/test-enroll/:courseId", testEnrollInCourse);

router.post(
  "/enroll/:courseId",
  enrollInFreeCourse
);

router.get(
  "/:courseId",
  getMyCourse
);

router.patch(
  "/:courseId/lessons/:lessonId/progress",
  updateLessonProgress
);

router.patch(
  "/:courseId/lessons/:lessonId/complete",
  markLessonComplete
);

export default router;
