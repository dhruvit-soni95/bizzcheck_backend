import express from "express";

import { protect } from "../middleware/authMiddleware.js";
import { authorize } from "../middleware/roleMiddleware.js";
import {
  createAuditReport,
  downloadReportPdf,
  listAuditReports,
  regenerateAuditReport,
  updateAuditReport,
} from "../controllers/auditReportsController.js";

// Mounted before the legacy report routes: these handle the Reports page.
const router = express.Router();

router.get("/", protect, authorize("superadmin", "admin"), listAuditReports);
router.post("/", protect, authorize("superadmin", "admin"), createAuditReport);
router.get("/:id/pdf", protect, authorize("superadmin", "admin"), downloadReportPdf);
router.post("/:id/regenerate", protect, authorize("superadmin", "admin"), regenerateAuditReport);
router.put("/:id", protect, authorize("superadmin", "admin"), updateAuditReport);

export default router;
