import express from "express";

import { protect } from "../middleware/authMiddleware.js";
import { authorize } from "../middleware/roleMiddleware.js";
import {
  createPayment,
  deletePayment,
  getPaymentById,
  getPayments,
  refundPayment,
  updatePayment,
} from "../controllers/paymentController.js";

const router = express.Router();

router.use(protect, authorize("superadmin", "admin"));

router.get("/", getPayments);
router.post("/", createPayment);
router.get("/:id", getPaymentById);
router.put("/:id/refund", refundPayment);
router.put("/:id", updatePayment);
router.delete("/:id", deletePayment);

export default router;
