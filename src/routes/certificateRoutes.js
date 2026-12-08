// backend/src/routes/certificateRoutes.js

import express from "express";

import {
  getCertificates,
  getCertificateById,
  getCertificateByAudit,
  generateCertificate,
  updateCertificate,
  issueCertificate,
  approveCertificate,
  revokeCertificate,
  cancelCertificate,
  updateCertificatePdf,
  updateCertificateSignatures,
  verifyCertificate,
  getCertificateStats,
  getMyCertificates,
  deleteCertificate,
} from "../controllers/certificateController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorize } from "../middleware/roleMiddleware.js";

const router = express.Router();

/* =========================================================
   AUTHENTICATION
========================================================= */

router.use(protect);

/* =========================================================
   STATISTICS
========================================================= */

// GET /api/certificates/stats
router.get(
  "/stats",
  authorize("superadmin", "admin"),
  getCertificateStats
);

/* =========================================================
   AUDITOR CERTIFICATES
========================================================= */

// GET /api/certificates/my
router.get(
  "/my",
  authorize("auditor"),
  getMyCertificates
);

/* =========================================================
   VERIFICATION
========================================================= */

// GET /api/certificates/verify/:verificationCode
router.get(
  "/verify/:verificationCode",
  authorize("superadmin", "admin", "auditor"),
  verifyCertificate
);

/* =========================================================
   CERTIFICATE LIST
========================================================= */

// GET /api/certificates
router.get(
  "/",
  authorize("superadmin", "admin"),
  getCertificates
);

/* =========================================================
   CREATE / GENERATE
========================================================= */

// POST /api/certificates
//
// Generates a certificate from an approved/completed audit.
router.post(
  "/",
  authorize("superadmin", "admin"),
  generateCertificate
);

/* =========================================================
   LOOKUP BY AUDIT
========================================================= */

// GET /api/certificates/audit/:auditId
router.get(
  "/audit/:auditId",
  authorize("superadmin", "admin", "auditor"),
  getCertificateByAudit
);

/* =========================================================
   CERTIFICATE DETAILS
========================================================= */

// GET /api/certificates/:id
router.get(
  "/:id",
  authorize("superadmin", "admin", "auditor"),
  getCertificateById
);

/* =========================================================
   UPDATE CERTIFICATE
========================================================= */

// PUT /api/certificates/:id
router.put(
  "/:id",
  authorize("superadmin", "admin"),
  updateCertificate
);

/* =========================================================
   PDF INFORMATION
========================================================= */

// PUT /api/certificates/:id/pdf
router.put(
  "/:id/pdf",
  authorize("superadmin", "admin"),
  updateCertificatePdf
);

/* =========================================================
   SIGNATURES
========================================================= */

// PUT /api/certificates/:id/signatures
router.put(
  "/:id/signatures",
  authorize("superadmin", "admin"),
  updateCertificateSignatures
);

/* =========================================================
   APPROVAL
========================================================= */

// PATCH /api/certificates/:id/approve
router.patch(
  "/:id/approve",
  authorize("superadmin", "admin"),
  approveCertificate
);

/* =========================================================
   ISSUE
========================================================= */

// PATCH /api/certificates/:id/issue
router.patch(
  "/:id/issue",
  authorize("superadmin", "admin"),
  issueCertificate
);

/* =========================================================
   REVOKE
========================================================= */

// PATCH /api/certificates/:id/revoke
router.patch(
  "/:id/revoke",
  authorize("superadmin", "admin"),
  revokeCertificate
);

/* =========================================================
   CANCEL
========================================================= */

// PATCH /api/certificates/:id/cancel
router.patch(
  "/:id/cancel",
  authorize("superadmin", "admin"),
  cancelCertificate
);

/* =========================================================
   DELETE
========================================================= */

// Only Superadmin can permanently delete certificates.

// DELETE /api/certificates/:id
router.delete(
  "/:id",
  authorize("superadmin", "admin"),
  deleteCertificate
);

export default router;