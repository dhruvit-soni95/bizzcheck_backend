// backend/src/controllers/auditInvoiceController.js
//
// Invoice access tied to an audit, shared by SuperAdmin, Admin and the
// assigned Auditor:
//
//   GET   /api/audits/:id/invoice           -> invoice JSON (auto-created for completed audits)
//   GET   /api/audits/:id/invoice/pdf       -> invoice PDF download
//   PATCH /api/audits/:id/invoice/payment   -> mark paid / unpaid
//   GET   /api/invoices/:id/pdf             -> invoice PDF by invoice id (staff)

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import PDFDocument from "pdfkit";

import Audit from "../models/Audit.js";
import Invoice from "../models/Invoice.js";
import Restaurant from "../models/Restaurant.js";
import User from "../models/User.js";
import { ensureAuditInvoice, notifyManagers, notifyUser } from "../services/autoInvoiceService.js";
import { backfillInvoicePayments, cancelInvoicePayments, recordInvoicePayment, syncInvoiceFromPayments } from "../services/paymentService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGO_PATH = path.resolve(__dirname, "../assets/logo.png");

const COMPLETED_STATUSES = ["submitted", "under_review", "approved", "completed"];
const PAYMENT_STATUSES = ["unpaid", "partially_paid", "paid"];

const roleOf = (req) => String(req.user?.role || "").toLowerCase();
const nameOf = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() || user?.email || "User";

const loadAuditForUser = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ success: false, message: "Invalid audit ID." });
    return null;
  }
  const audit = await Audit.findById(id);
  if (!audit) {
    res.status(404).json({ success: false, message: "Audit not found." });
    return null;
  }
  const role = roleOf(req);
  if (role === "auditor" && String(audit.auditor || "") !== String(req.user._id)) {
    res.status(403).json({ success: false, message: "This audit is not assigned to you." });
    return null;
  }
  if (!["superadmin", "admin", "auditor"].includes(role)) {
    res.status(403).json({ success: false, message: "You do not have access to this invoice." });
    return null;
  }
  return audit;
};

const findOrCreateInvoice = async (audit) => {
  let invoice = audit.invoice ? await Invoice.findById(audit.invoice) : null;
  if (!invoice) invoice = await Invoice.findOne({ audit: audit._id, status: { $ne: "cancelled" } });
  if (!invoice && COMPLETED_STATUSES.includes(audit.status)) invoice = await ensureAuditInvoice(audit);
  return invoice;
};

export const getAuditInvoiceForUser = async (req, res) => {
  try {
    const audit = await loadAuditForUser(req, res);
    if (!audit) return;
    const invoice = await findOrCreateInvoice(audit);
    if (!invoice) {
      return res.status(200).json({
        success: true,
        data: null,
        invoice: null,
        message: "The invoice is generated automatically once the audit is completed.",
      });
    }
    return res.status(200).json({ success: true, data: invoice, invoice, auditStatus: audit.status, auditPaymentStatus: audit.paymentStatus });
  } catch (error) {
    console.error("getAuditInvoiceForUser error:", error);
    return res.status(500).json({ success: false, message: "Failed to load invoice." });
  }
};

export const updateAuditInvoicePayment = async (req, res) => {
  try {
    const audit = await loadAuditForUser(req, res);
    if (!audit) return;

    const invoice = await findOrCreateInvoice(audit);
    if (!invoice) {
      return res.status(400).json({ success: false, message: "No invoice exists for this audit yet." });
    }
    if (invoice.status === "cancelled") {
      return res.status(400).json({ success: false, message: "This invoice has been cancelled." });
    }

    const requested = String(req.body?.paymentStatus || "paid").toLowerCase();
    if (!PAYMENT_STATUSES.includes(requested)) {
      return res.status(400).json({ success: false, message: "Invalid payment status." });
    }

    const total = Number(invoice.totalAmount || 0);
    const method = String(req.body?.paymentMethod || "").trim();
    const reference = String(req.body?.reference || req.body?.transactionId || "").trim();
    const note = String(req.body?.note || "").trim();

    await backfillInvoicePayments(invoice._id);
    const alreadyPaid = Number(invoice.amountPaid || 0);
    const paymentArgs = { method, reference, note, user: req.user, role: roleOf(req) };
    let updated = invoice;
    if (requested === "paid") {
      const remaining = Math.max(0, total - alreadyPaid);
      if (remaining > 0) await recordInvoicePayment({ invoice, amount: remaining, ...paymentArgs });
    } else if (requested === "partially_paid") {
      const target = Math.max(0, Math.min(total, Number(req.body?.amountPaid || 0)));
      if (!target) return res.status(400).json({ success: false, message: "Enter the amount received." });
      if (target > alreadyPaid) await recordInvoicePayment({ invoice, amount: target - alreadyPaid, ...paymentArgs });
    } else {
      await cancelInvoicePayments(invoice._id, `Marked unpaid by ${nameOf(req.user)}`);
    }
    updated = (await syncInvoiceFromPayments(invoice._id)) || invoice;

    // keep the old variable name used below
    const invoiceAfter = updated;
    invoiceAfter.metadata = {
      ...(invoiceAfter.metadata || {}),
      lastPaymentUpdate: {
        status: invoiceAfter.paymentStatus,
        method,
        reference,
        note,
        updatedBy: req.user._id,
        updatedByName: nameOf(req.user),
        updatedByRole: roleOf(req),
        updatedAt: new Date(),
      },
    };
    invoiceAfter.markModified("metadata");
    await invoiceAfter.save();

    audit.paymentStatus =
      invoiceAfter.paymentStatus === "paid" ? "paid" : invoiceAfter.paymentStatus === "partially_paid" ? "partial" : "pending";
    audit.invoice = invoiceAfter._id;
    audit.invoiceNumber = invoiceAfter.invoiceNumber;
    await audit.save();

    const message = `${nameOf(req.user)} marked invoice ${invoiceAfter.invoiceNumber} (audit ${audit.auditNumber}) as ${invoiceAfter.paymentStatus.replace(/_/g, " ")}.`;

    await notifyManagers({
      type: invoiceAfter.paymentStatus === "paid" ? "payment_received" : "system",
      category: "payment",
      priority: "normal",
      title: invoiceAfter.paymentStatus === "paid" ? "Payment received" : "Payment status updated",
      message,
      actionUrl: `/superadmin/audits/${audit._id}`,
      actionLabel: "View audit",
      relatedType: "Invoice",
      relatedId: invoiceAfter._id,
      relatedName: invoiceAfter.invoiceNumber,
      createdBy: req.user._id,
    });

    if (roleOf(req) !== "auditor" && audit.auditor) {
      await notifyUser({
        recipient: audit.auditor,
        type: invoiceAfter.paymentStatus === "paid" ? "payment_received" : "system",
        category: "payment",
        title: "Payment status updated",
        message,
        actionUrl: `/auditor/audits/${audit._id}/summary`,
        actionLabel: "Open summary",
        relatedType: "Invoice",
        relatedId: invoiceAfter._id,
        relatedName: invoiceAfter.invoiceNumber,
        createdBy: req.user._id,
      });
    }

    return res.status(200).json({ success: true, message: "Payment status updated.", data: invoiceAfter, invoice: invoiceAfter, auditPaymentStatus: audit.paymentStatus });
  } catch (error) {
    console.error("updateAuditInvoicePayment error:", error);
    return res.status(500).json({ success: false, message: error?.message || "Failed to update payment status." });
  }
};

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

const money = (value, currency = "INR") => {
  const n = Number(value || 0);
  const symbol = currency === "INR" ? "Rs. " : `${currency} `;
  return `${symbol}${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const dateText = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-";

const streamInvoicePdf = async (res, invoice) => {
  const audit = invoice.audit ? await Audit.findById(invoice.audit).select("auditNumber auditor completedAt").lean() : null;
  const auditor = audit?.auditor ? await User.findById(audit.auditor).select("firstName lastName auditorId").lean() : null;
  const restaurant = invoice.restaurant ? await Restaurant.findById(invoice.restaurant).select("restaurantType gstNumber fssaiNumber").lean() : null;

  const doc = new PDFDocument({ size: "A4", margin: 48 });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="BizzCheck-${invoice.invoiceNumber}.pdf"`);
  doc.pipe(res);

  const green = "#023F31";
  const accent = "#06863B";
  const muted = "#5B6B66";
  const width = doc.page.width - 96;

  // Header
  doc.rect(0, 0, doc.page.width, 110).fill(green);
  if (fs.existsSync(LOGO_PATH)) {
    try {
      doc.image(LOGO_PATH, 48, 28, { height: 54 });
    } catch {
      /* logo is optional */
    }
  }
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(26).text("INVOICE", 48, 34, { width, align: "right" });
  doc.font("Helvetica").fontSize(10).text(invoice.invoiceNumber, 48, 66, { width, align: "right" });

  // Status badge
  const paid = invoice.paymentStatus === "paid";
  const statusLabel = String(invoice.paymentStatus || "unpaid").replace(/_/g, " ").toUpperCase();
  doc.roundedRect(doc.page.width - 48 - 110, 128, 110, 24, 6).fill(paid ? "#DCFCE7" : "#FEF3C7");
  doc.fillColor(paid ? "#166534" : "#92400E").font("Helvetica-Bold").fontSize(10)
    .text(statusLabel, doc.page.width - 48 - 110, 135, { width: 110, align: "center" });

  // Parties
  let y = 130;
  doc.fillColor(muted).font("Helvetica-Bold").fontSize(9).text("BILLED TO", 48, y);
  doc.fillColor("#111").font("Helvetica-Bold").fontSize(12).text(invoice.restaurantName || "-", 48, y + 14, { width: 280 });
  doc.font("Helvetica").fontSize(9.5).fillColor("#333");
  const billLines = [
    invoice.customerName && invoice.customerName !== invoice.restaurantName ? invoice.customerName : "",
    invoice.billingAddress,
    invoice.customerEmail,
    invoice.customerPhone,
    restaurant?.gstNumber ? `GSTIN: ${restaurant.gstNumber}` : "",
  ].filter(Boolean);
  doc.text(billLines.join("\n"), 48, doc.y + 2, { width: 280 });
  const afterBill = doc.y;

  const metaX = 340;
  let metaY = 166;
  const meta = [
    ["Invoice date", dateText(invoice.issueDate)],
    ["Due date", dateText(invoice.dueDate)],
    ["Audit no.", invoice.auditNumber || audit?.auditNumber || "-"],
    ["Auditor", auditor ? `${nameOf(auditor)}${auditor.auditorId ? ` (${auditor.auditorId})` : ""}` : "-"],
  ];
  for (const [label, value] of meta) {
    doc.fillColor(muted).font("Helvetica").fontSize(9).text(label, metaX, metaY, { width: 80 });
    doc.fillColor("#111").font("Helvetica-Bold").fontSize(9.5).text(value, metaX + 80, metaY, { width: width + 48 - metaX - 80 });
    metaY += 16;
  }

  // Items table
  y = Math.max(afterBill, metaY) + 26;
  const cols = [
    { label: "Description", x: 48, w: 260, align: "left" },
    { label: "Qty", x: 308, w: 50, align: "right" },
    { label: "Unit price", x: 358, w: 90, align: "right" },
    { label: "Amount", x: 448, w: width + 48 - 448, align: "right" },
  ];
  doc.rect(48, y, width, 24).fill("#EEF7E8");
  doc.fillColor(green).font("Helvetica-Bold").fontSize(9.5);
  cols.forEach((c) => doc.text(c.label, c.x + 6, y + 8, { width: c.w - 12, align: c.align }));
  y += 30;

  doc.font("Helvetica").fontSize(9.5).fillColor("#111");
  for (const item of invoice.items || []) {
    const startY = y;
    doc.font("Helvetica-Bold").text(item.name || "Item", cols[0].x + 6, y, { width: cols[0].w - 12 });
    if (item.description) doc.font("Helvetica").fillColor(muted).fontSize(8.5).text(item.description, cols[0].x + 6, doc.y + 1, { width: cols[0].w - 12 });
    const rowEnd = doc.y;
    doc.font("Helvetica").fontSize(9.5).fillColor("#111");
    doc.text(String(item.quantity || 1), cols[1].x + 6, startY, { width: cols[1].w - 12, align: "right" });
    doc.text(money(item.unitPrice, invoice.currency), cols[2].x + 6, startY, { width: cols[2].w - 12, align: "right" });
    doc.text(money(item.amount, invoice.currency), cols[3].x + 6, startY, { width: cols[3].w - 12, align: "right" });
    y = Math.max(rowEnd, startY + 14) + 10;
    doc.moveTo(48, y - 5).lineTo(48 + width, y - 5).strokeColor("#E5E7EB").lineWidth(0.6).stroke();
  }

  // Totals
  y += 6;
  const totals = [
    ["Subtotal", invoice.subtotal],
    ...(Number(invoice.discount) > 0 ? [["Discount", -Number(invoice.discount)]] : []),
    ...(Number(invoice.cgstAmount) > 0 ? [[`CGST (${invoice.cgstPercentage}%)`, invoice.cgstAmount]] : []),
    ...(Number(invoice.sgstAmount) > 0 ? [[`SGST (${invoice.sgstPercentage}%)`, invoice.sgstAmount]] : []),
    ...(Number(invoice.igstAmount) > 0 ? [[`IGST (${invoice.igstPercentage}%)`, invoice.igstAmount]] : []),
  ];
  const tx = 330;
  const tw = width + 48 - tx;
  for (const [label, value] of totals) {
    doc.fillColor(muted).font("Helvetica").fontSize(9.5).text(label, tx, y, { width: tw / 2 });
    doc.fillColor("#111").text(money(value, invoice.currency), tx + tw / 2, y, { width: tw / 2, align: "right" });
    y += 16;
  }
  doc.rect(tx, y + 2, tw, 28).fill(green);
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(11).text("Total", tx + 10, y + 11, { width: tw / 2 });
  doc.text(money(invoice.totalAmount, invoice.currency), tx + tw / 2, y + 11, { width: tw / 2 - 10, align: "right" });
  y += 40;
  doc.fillColor(muted).font("Helvetica").fontSize(9.5).text("Amount paid", tx, y, { width: tw / 2 });
  doc.fillColor("#111").text(money(invoice.amountPaid, invoice.currency), tx + tw / 2, y, { width: tw / 2, align: "right" });
  y += 16;
  doc.fillColor(muted).text("Balance due", tx, y, { width: tw / 2 });
  doc.fillColor(accent).font("Helvetica-Bold").text(money(invoice.amountDue, invoice.currency), tx + tw / 2, y, { width: tw / 2, align: "right" });

  // Notes
  y += 40;
  if (invoice.notes || invoice.terms) {
    doc.fillColor(green).font("Helvetica-Bold").fontSize(10).text("Notes & terms", 48, y);
    doc.fillColor("#333").font("Helvetica").fontSize(9).text([invoice.notes, invoice.terms].filter(Boolean).join("\n"), 48, doc.y + 4, { width });
  }

  doc.fillColor(muted).fontSize(8).text("BizzCheck · Audit. Assure. Grow. · This is a computer-generated invoice.", 48, doc.page.height - 60, {
    width,
    align: "center",
  });

  doc.end();
};

export const downloadAuditInvoicePdf = async (req, res) => {
  try {
    const audit = await loadAuditForUser(req, res);
    if (!audit) return;
    const invoice = await findOrCreateInvoice(audit);
    if (!invoice) return res.status(404).json({ success: false, message: "No invoice exists for this audit yet." });
    return streamInvoicePdf(res, invoice);
  } catch (error) {
    console.error("downloadAuditInvoicePdf error:", error);
    if (!res.headersSent) res.status(500).json({ success: false, message: "Failed to generate invoice PDF." });
  }
};

export const downloadInvoicePdfById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid invoice ID." });
    const invoice = await Invoice.findById(id);
    if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found." });
    if (roleOf(req) === "auditor") {
      const audit = invoice.audit ? await Audit.findById(invoice.audit).select("auditor").lean() : null;
      if (!audit || String(audit.auditor) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: "You do not have access to this invoice." });
      }
    }
    return streamInvoicePdf(res, invoice);
  } catch (error) {
    console.error("downloadInvoicePdfById error:", error);
    if (!res.headersSent) res.status(500).json({ success: false, message: "Failed to generate invoice PDF." });
  }
};
