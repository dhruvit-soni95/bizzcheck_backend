// ============================================================
// BIZZCHECK - AUDIT REPORT PDF
// backend/src/controllers/auditPdfController.js
//
// GET /api/audits/:id/report/pdf
//
// The PDF is built on demand by services/auditReportPdf.js, so every
// completed audit - including ones finished before the current design -
// downloads in the latest report layout.
// ============================================================

import mongoose from "mongoose";

import Audit from "../models/Audit.js";
import { buildAuditReportPdf } from "../services/auditReportPdf.js";

const REPORT_STATUSES = ["submitted", "under_review", "approved", "completed", "rejected"];

const getAuthUser = (req) => req.user || req.admin || null;
const getRole = (req) => String(getAuthUser(req)?.role || "").toLowerCase();
const getUserId = (req) => {
  const user = getAuthUser(req);
  return user?._id || user?.id || null;
};

export const downloadAuditReportPdf = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid audit ID." });
    }

    const audit = await Audit.findById(id).lean();
    if (!audit) {
      return res.status(404).json({ success: false, message: "Audit not found." });
    }

    if (getRole(req) === "auditor" && String(audit.auditor || "") !== String(getUserId(req) || "")) {
      return res.status(403).json({ success: false, message: "This audit is not assigned to you." });
    }

    if (!REPORT_STATUSES.includes(audit.status)) {
      return res.status(400).json({ success: false, message: "Complete the audit before downloading its report." });
    }

    const buffer = await buildAuditReportPdf(audit);
    const reportName = `BizzCheck-${String(audit.auditNumber || id).replace(/[^a-zA-Z0-9-_]/g, "-")}-Audit-Report.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", buffer.length);
    res.setHeader("Content-Disposition", `attachment; filename="${reportName}"`);
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    return res.status(200).end(buffer);
  } catch (error) {
    console.error("downloadAuditReportPdf:", error);
    if (!res.headersSent) {
      return res.status(500).json({ success: false, message: "Failed to generate audit PDF report." });
    }
    return res.end();
  }
};

export default downloadAuditReportPdf;
