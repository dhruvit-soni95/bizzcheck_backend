
import express from "express";

import {
  createCourseOrder,
  verifyCoursePayment,
  getCoursePaymentStatus,
} from "../controllers/coursePaymentController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.post(
  "/create-order",
  createCourseOrder
);

router.post(
  "/verify",
  verifyCoursePayment
);

router.get(
  "/status/:paymentId",
  getCoursePaymentStatus
);

export default router;
