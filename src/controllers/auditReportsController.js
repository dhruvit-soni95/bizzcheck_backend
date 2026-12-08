// backend/src/controllers/auditReportsController.js
//
// Reports page for SuperAdmin and Admin. Every completed audit has a
// report, so the list is built from completed audits (the report PDF is
// generated on demand by services/auditReportPdf.js).
//
//   GET  /api/reports               list + stats (search, status, page, limit)
//   GET  /api/reports/:id/pdf       report PDF (id = audit id or report number)
//   PUT  /api/reports/:id           { status: "finalized" | "generated", notes }
//   POST /api/reports               { auditId } -> the audit's report entry
//   POST /api/reports/:id/regenerate

import mongoose from "mongoose";

import Audit from "../models/Audit.js";
import { buildAuditReportPdf } from "../services/auditReportPdf.js";

const REPORT_STATUSES = ["submitted", "under_review", "approved", "completed"];
const escapeRegex = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const nameOf = (u) => u?.fullName || [u?.firstName, u?.lastName].filter(Boolean).join(" ") || u?.email || "";

const reportNumberOf = (audit) => `RPT-${String(audit.auditNumber || audit._id).replace(/^AUD-/, "")}`;

const serialize = (a) => {
  const r = a.restaurant && typeof a.restaurant === "object" ? a.restaurant : null;
  const u = a.auditor && typeof a.auditor === "object" ? a.auditor : null;
  const finalizedAt = a.metadata?.reportFinalizedAt || null;
  const percent = Number(a.percentage || 0);
  return {
    id: String(a._id),
    _id: String(a._id),
    reportNumber: reportNumberOf(a),
    reportType: "audit_report",
    title: a.title || `${a.categoryName || "Audit"} report`,
    status: finalizedAt ? "finalized" : "generated",
    audit: {
      id: String(a._id),
      auditNumber: a.auditNumber,
      title: a.title,
      auditType: a.auditType,
      status: a.status,
      completedAt: a.completedAt,
      startDate: a.startDate,
      score: percent,
      totalScore: a.totalScore,
      reportGenerated: true,
      invoiceGenerated: Boolean(a.invoice),
      paymentStatus: a.paymentStatus,
    },
    restaurant: r
      ? {
          id: String(r._id),
          restaurantName: r.restaurantName || r.name || a.restaurantName,
          ownerName: r.ownerName,
          email: r.email || r.contactPerson?.email,
          phone: r.phone || r.contactPerson?.phone,
          city: r.address?.city,
          state: r.address?.state,
        }
      : { id: String(a.restaurant || ""), restaurantName: a.restaurantName || "" },
    auditor: u
      ? { id: String(u._id), firstName: u.firstName, lastName: u.lastName, fullName: nameOf(u), email: u.email, auditorId: u.auditorId }
      : a.auditorName
      ? { id: String(a.auditor || ""), fullName: a.auditorName }
      : null,
    score: percent,
    totalScore: a.totalScore,
    grade: percent >= 85 ? "At Standard" : percent >= 70 ? "Marginal" : "Underperforming",
    generatedAt: a.completedAt || a.submittedAt,
    finalizedAt,
    notes: a.metadata?.reportNotes || "",
    createdAt: a.completedAt || a.createdAt,
    updatedAt: a.updatedAt,
  };
};

const findAudit = async (id) => {
  if (mongoose.Types.ObjectId.isValid(id)) {
    const audit = await Audit.findById(id);
    if (audit) return audit;
  }
  const number = String(id || "").replace(/^RPT-/, "AUD-");
  return Audit.findOne({ auditNumber: number });
};

export const listAuditReports = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const filter = { status: { $in: REPORT_STATUSES } };

    if (req.query.status === "finalized") filter["metadata.reportFinalizedAt"] = { $ne: null, $exists: true };
    if (req.query.status === "generated") filter["metadata.reportFinalizedAt"] = { $in: [null] };
    if (req.query.status === "not_generated") filter._id = null; // every completed audit has a report
    if (req.query.auditStatus && req.query.auditStatus !== "all") filter.status = req.query.auditStatus;
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(String(req.query.search).trim()), "i");
      filter.$or = [{ auditNumber: rx }, { title: rx }, { restaurantName: rx }, { auditorName: rx }, { categoryName: rx }];
    }

    const [items, total, all] = await Promise.all([
      Audit.find(filter)
        .sort({ completedAt: -1, submittedAt: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("restaurant", "restaurantName name ownerName email phone contactPerson address")
        .populate("auditor", "firstName lastName fullName email auditorId")
        .select("-questions")
        .lean(),
      Audit.countDocuments(filter),
      Audit.find({ status: { $in: REPORT_STATUSES } }).select("percentage metadata certificateGenerated certificate").lean(),
    ]);

    const finalized = all.filter((a) => a.metadata?.reportFinalizedAt).length;
    const stats = {
      totalReports: all.length,
      generated: all.length,
      finalized,
      pending: all.length - finalized,
      averageScore: all.length ? Math.round((all.reduce((s, a) => s + Number(a.percentage || 0), 0) / all.length) * 10) / 10 : 0,
      completedAudits: all.length,
      certificatesGenerated: all.filter((a) => a.certificateGenerated || a.certificate).length,
    };

    return res.status(200).json({
      success: true,
      data: items.map(serialize),
      stats,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("listAuditReports error:", error);
    return res.status(500).json({ success: false, message: "Failed to load reports." });
  }
};

export const downloadReportPdf = async (req, res) => {
  try {
    const audit = await findAudit(req.params.id);
    if (!audit) return res.status(404).json({ success: false, message: "Report not found." });
    if (!REPORT_STATUSES.includes(audit.status)) {
      return res.status(400).json({ success: false, message: "This audit is not completed yet." });
    }
    const buffer = await buildAuditReportPdf(audit.toObject());
    const name = `BizzCheck-${String(audit.auditNumber || audit._id).replace(/[^a-zA-Z0-9-_]/g, "-")}-Audit-Report.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", buffer.length);
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    return res.status(200).end(buffer);
  } catch (error) {
    console.error("downloadReportPdf error:", error);
    if (!res.headersSent) return res.status(500).json({ success: false, message: "Failed to generate the report PDF." });
    return res.end();
  }
};

const populated = (id) =>
  Audit.findById(id)
    .populate("restaurant", "restaurantName name ownerName email phone contactPerson address")
    .populate("auditor", "firstName lastName fullName email auditorId")
    .select("-questions")
    .lean();

export const updateAuditReport = async (req, res) => {
  try {
    const audit = await findAudit(req.params.id);
    if (!audit) return res.status(404).json({ success: false, message: "Report not found." });
    const meta = { ...(audit.metadata || {}) };
    if (req.body?.status === "finalized") {
      meta.reportFinalizedAt = new Date();
      meta.reportFinalizedBy = req.user?._id;
    } else if (req.body?.status === "generated") {
      meta.reportFinalizedAt = null;
    }
    if (req.body?.notes !== undefined) meta.reportNotes = String(req.body.notes || "").slice(0, 4000);
    audit.metadata = meta;
    audit.markModified("metadata");
    await audit.save();
    return res.status(200).json({ success: true, message: "Report updated.", data: serialize(await populated(audit._id)) });
  } catch (error) {
    console.error("updateAuditReport error:", error);
    return res.status(500).json({ success: false, message: "Failed to update report." });
  }
};

export const createAuditReport = async (req, res) => {
  try {
    const audit = await findAudit(req.body?.auditId || req.body?.audit);
    if (!audit) return res.status(404).json({ success: false, message: "Audit not found." });
    if (!REPORT_STATUSES.includes(audit.status)) {
      return res.status(400).json({ success: false, message: "Complete the audit first - its report is created automatically." });
    }
    return res.status(200).json({ success: true, message: "The report is ready.", data: serialize(await populated(audit._id)) });
  } catch (error) {
    console.error("createAuditReport error:", error);
    return res.status(500).json({ success: false, message: "Failed to prepare report." });
  }
};

export const regenerateAuditReport = async (req, res) => {
  try {
    const audit = await findAudit(req.params.id);
    if (!audit) return res.status(404).json({ success: false, message: "Report not found." });
    return res.status(200).json({
      success: true,
      message: "The report is always generated from the latest audit data.",
      data: serialize(await populated(audit._id)),
    });
  } catch (error) {
    console.error("regenerateAuditReport error:", error);
    return res.status(500).json({ success: false, message: "Failed to regenerate report." });
  }
};
