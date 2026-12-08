import express from "express";

import {
  generateCourseCertificate,
  getMyCourseCertificate,
  resendCourseCertificateEmail,
} from "../controllers/courseCertificateController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.post("/generate/:enrollmentId", generateCourseCertificate);
router.get("/:enrollmentId", getMyCourseCertificate);
router.post("/:enrollmentId/resend-email", resendCourseCertificateEmail);

export default router;
























// import express from "express";

// import {
//   generateCourseCertificate,
//   getMyCourseCertificate,
//   resendCourseCertificateEmail,
// } from "../controllers/courseCertificateController.js";

// import { protect } from "../middleware/authMiddleware.js";

// const router = express.Router();

// router.use(protect);

// router.post(
//   "/generate/:courseId",
//   generateCourseCertificate
// );

// router.get(
//   "/:courseId",
//   getMyCourseCertificate
// );

// router.post(
//   "/:courseId/resend-email",
//   resendCourseCertificateEmail
// );

// export default router;
