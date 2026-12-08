import express from "express";

import {
  createAudit,
  getAudits,
  getMyAudits,
  getAuditById,
  updateAudit,
  acceptAudit,
  startAudit,
  getAuditQuestions,
  submitResponse,
  getAuditResponses,
  submitAudit,
  reviewAudit,
  approveAudit,
  rejectAudit,
  generateAuditReport,
  generateCertificate,
  cancelAudit,
  deleteAudit,
  getAuditStats,
  getAuditHistory,
  updateAuditProgress,
} from "../controllers/auditController.js";

import { downloadAuditReportPdf } from "../controllers/auditPdfController.js";
import {
  getAuditInvoiceForUser,
  updateAuditInvoicePayment,
  downloadAuditInvoicePdf,
} from "../controllers/auditInvoiceController.js";

import {
  getAuditEvidence,
  uploadAuditEvidence,
  updateAuditEvidence,
  deleteAuditEvidence,
  verifyAuditEvidence,
} from "../controllers/auditEvidenceController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

import {
  authorize,
} from "../middleware/roleMiddleware.js";

import upload, { setUploadFolder, uploadImage } from "../middleware/uploadMiddleware.js";
import { uploadManagerPhoto, deleteManagerPhoto } from "../controllers/auditManagerPhotoController.js";

const router = express.Router();

/* =========================================================
   AUTHENTICATION
========================================================= */

router.use(protect);

/* =========================================================
   AUDIT INVOICE (superadmin, admin, assigned auditor)
========================================================= */
router.get("/:id/invoice", authorize("superadmin", "admin", "auditor"), getAuditInvoiceForUser);
router.get("/:id/invoice/pdf", authorize("superadmin", "admin", "auditor"), downloadAuditInvoicePdf);
router.patch("/:id/invoice/payment", authorize("superadmin", "admin", "auditor"), updateAuditInvoicePayment);

/* =========================================================
   DASHBOARD / STATISTICS
========================================================= */

// Audit statistics
// Superadmin + Admin
router.get(
  "/stats",
  authorize("superadmin", "admin"),
  getAuditStats
);

// Logged-in auditor's audits
// Auditor
router.get(
  "/my",
  authorize("auditor"),
  getMyAudits
);

/* =========================================================
   AUDIT LIST
========================================================= */

// Get all audits
// Superadmin + Admin
router.get(
  "/",
  authorize("superadmin", "admin"),
  getAudits
);

/* =========================================================
   CREATE AUDIT
========================================================= */

// Create audit
// Superadmin + Admin
router.post(
  "/",
  authorize("superadmin", "admin"),
  createAudit
);

/* =========================================================
   EVIDENCE
========================================================= */

/*
  IMPORTANT:
  These routes must come BEFORE /:id
  so Express does not incorrectly treat "evidence"
  as an audit ID.
*/

// Photo of the manager on duty (required before submission)
router.post("/:id/manager-photo", authorize("auditor"), setUploadFolder("audits"), uploadImage.single("photo"), uploadManagerPhoto);
router.delete("/:id/manager-photo", authorize("auditor"), deleteManagerPhoto);

// Get all evidence for an audit
// Superadmin + Admin + Auditor
router.get(
  "/:id/evidence",
  authorize("superadmin", "admin", "auditor"),
  getAuditEvidence
);

// Upload evidence files
// Auditor
//
// Frontend:
// formData.append("files", file)
//
// Maximum: 20 files per request
router.post(
  "/:id/evidence",
  authorize("auditor"),
  upload.array("files", 20),
  uploadAuditEvidence
);

// Update evidence
// Used by frontend to update remarks/details
// Superadmin + Admin + Auditor
router.patch(
  "/:id/evidence/:evidenceId",
  authorize("superadmin", "admin", "auditor"),
  updateAuditEvidence
);

// Delete evidence
// Auditor
router.delete(
  "/:id/evidence/:evidenceId",
  authorize("auditor"),
  deleteAuditEvidence
);

// Verify / reject evidence
// Superadmin + Admin
router.patch(
  "/:id/evidence/:evidenceId/verify",
  authorize("superadmin", "admin"),
  verifyAuditEvidence
);

/* =========================================================
   AUDIT DETAILS
========================================================= */

// Get single audit
// Superadmin + Admin + Auditor
router.get(
  "/:id",
  authorize("superadmin", "admin", "auditor"),
  getAuditById
);

// Update audit
// Superadmin + Admin
router.put(
  "/:id",
  authorize("superadmin", "admin"),
  updateAudit
);

/* =========================================================
   AUDIT QUESTIONS
========================================================= */

// Get questions for an audit
// Superadmin + Admin + Auditor
router.get(
  "/:id/questions",
  authorize("superadmin", "admin", "auditor"),
  getAuditQuestions
);

/* =========================================================
   AUDIT RESPONSES
========================================================= */

// Get responses
// Superadmin + Admin + Auditor
router.get(
  "/:id/responses",
  authorize("superadmin", "admin", "auditor"),
  getAuditResponses
);

// Submit / update individual response
// Auditor performs the audit
router.post(
  "/:id/responses",
  authorize("auditor"),
  submitResponse
);

/* =========================================================
   AUDITOR WORKFLOW
========================================================= */

// Accept assigned audit
router.patch(
  "/:id/accept",
  authorize("auditor"),
  acceptAudit
);

// Start audit
router.patch(
  "/:id/start",
  authorize("auditor"),
  startAudit
);

// Update audit progress
router.patch(
  "/:id/progress",
  authorize("auditor"),
  updateAuditProgress
);

// Submit completed audit
router.patch(
  "/:id/submit",
  authorize("auditor"),
  submitAudit
);

router.get(
  "/:id/report/pdf",
  authorize("superadmin", "admin", "auditor"),
  downloadAuditReportPdf
);

/* =========================================================
   REVIEW WORKFLOW
========================================================= */

// Review submitted audit
// Superadmin + Admin
router.patch(
  "/:id/review",
  authorize("superadmin", "admin"),
  reviewAudit
);

// Approve audit
// Superadmin + Admin
router.patch(
  "/:id/approve",
  authorize("superadmin", "admin"),
  approveAudit
);

// Reject audit
// Superadmin + Admin
router.patch(
  "/:id/reject",
  authorize("superadmin", "admin"),
  rejectAudit
);

/* =========================================================
   REPORT
========================================================= */

// Generate audit report
// Superadmin + Admin
router.post(
  "/:id/report",
  authorize("superadmin", "admin"),
  generateAuditReport
);

/* =========================================================
   CERTIFICATE
========================================================= */

// Generate certificate
// Superadmin + Admin
router.post(
  "/:id/certificate",
  authorize("superadmin", "admin"),
  generateCertificate
);

/* =========================================================
   HISTORY
========================================================= */

// Audit history
// Superadmin + Admin + Auditor
router.get(
  "/:id/history",
  authorize("superadmin", "admin", "auditor"),
  getAuditHistory
);

/* =========================================================
   CANCEL
========================================================= */

// Cancel audit
// Superadmin + Admin
router.patch(
  "/:id/cancel",
  authorize("superadmin", "admin"),
  cancelAudit
);

/* =========================================================
   DELETE
========================================================= */

// Delete audit
// Superadmin only
router.delete(
  "/:id",
  authorize("superadmin", "admin"),
  deleteAudit
);

export default router;
