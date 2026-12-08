// backend/src/controllers/paymentController.js
//
// Audit payments for SuperAdmin and Admin.
//
//   GET    /api/payments              list + stats (search, status, paymentMethod, page, limit)
//   GET    /api/payments/:id          one payment
//   POST   /api/payments              record a payment against an invoice
//   PUT    /api/payments/:id          update (status, method, reference, date, notes)
//   PUT    /api/payments/:id/refund   record a full or partial refund
//   DELETE /api/payments/:id          delete a payment record
//
// The frontend uses "paid" where the model stores "successful".

import mongoose from "mongoose";

import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";
import {
  backfillInvoicePayments,
  recordInvoicePayment,
  syncInvoiceFromPayments,
  toPaymentMethod,
} from "../services/paymentService.js";

const roleOf = (req) => String(req.user?.role || "").toLowerCase();
const nameOf = (user) =>
  user?.fullName || [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.email || "";

const toUiStatus = (status) => (status === "successful" ? "paid" : status === "processing" ? "pending" : status);
const toDbStatus = (status) => (status === "paid" ? "successful" : status);
const UI_METHODS = ["cash", "upi", "bank_transfer", "card", "cheque", "online", "other"];
const toUiMethod = (method) =>
  UI_METHODS.includes(method) ? method : ["net_banking"].includes(method) ? "bank_transfer" : method ? "online" : "other";

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const serialize = (p) => {
  const invoice = p.invoice && typeof p.invoice === "object" ? p.invoice : null;
  const restaurant = p.restaurant && typeof p.restaurant === "object" ? p.restaurant : null;
  const audit = p.audit && typeof p.audit === "object" ? p.audit : null;
  return {
    id: String(p._id),
    _id: String(p._id),
    paymentNumber: p.paymentNumber,
    invoice: invoice
      ? { id: String(invoice._id), invoiceNumber: invoice.invoiceNumber, totalAmount: invoice.totalAmount, status: invoice.paymentStatus || invoice.status }
      : p.invoiceNumber
      ? { id: String(p.invoice || ""), invoiceNumber: p.invoiceNumber }
      : null,
    restaurant: restaurant
      ? {
          id: String(restaurant._id),
          restaurantName: restaurant.restaurantName || restaurant.name || p.restaurantName,
          ownerName: restaurant.ownerName,
          email: restaurant.email || restaurant.contactPerson?.email,
          phone: restaurant.phone || restaurant.contactPerson?.phone,
          city: restaurant.address?.city,
          state: restaurant.address?.state,
        }
      : p.restaurantName
      ? { id: String(p.restaurant || ""), restaurantName: p.restaurantName }
      : null,
    audit: audit
      ? { id: String(audit._id), auditNumber: audit.auditNumber, title: audit.title, status: audit.status }
      : p.auditNumber
      ? { id: String(p.audit || ""), auditNumber: p.auditNumber }
      : null,
    amount: Number(p.amount || 0),
    refundedAmount: Number(p.refund?.amount || 0),
    currency: p.currency || "INR",
    status: toUiStatus(p.status),
    paymentMethod: toUiMethod(p.paymentMethod),
    transactionId: p.transactionId || "",
    referenceNumber: p.metadata?.referenceNumber || "",
    paymentDate: p.paymentDate,
    refundedAt: p.refund?.refundedAt,
    refundReason: p.refund?.reason || "",
    notes: p.notes || "",
    receivedByName: p.receivedByName || "",
    receivedByRole: p.receivedByRole || "",
    source: p.source,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
};

const populateAll = (query) =>
  query
    .populate("invoice", "invoiceNumber totalAmount status paymentStatus")
    .populate("restaurant", "restaurantName name ownerName email phone contactPerson address")
    .populate("audit", "auditNumber title status");

export const getPayments = async (req, res) => {
  try {
    await backfillInvoicePayments().catch((error) => console.error("backfillInvoicePayments:", error.message));

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const filter = { paymentType: { $ne: "course" } };

    if (req.query.status && req.query.status !== "all") filter.status = toDbStatus(String(req.query.status));
    if (req.query.paymentMethod && req.query.paymentMethod !== "all") {
      const method = String(req.query.paymentMethod);
      filter.paymentMethod = method === "online" ? { $in: ["online", "razorpay", "stripe", "paypal"] } : method;
    }
    if (req.query.restaurantId && mongoose.Types.ObjectId.isValid(req.query.restaurantId)) filter.restaurant = req.query.restaurantId;
    if (req.query.auditId && mongoose.Types.ObjectId.isValid(req.query.auditId)) filter.audit = req.query.auditId;
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(String(req.query.search).trim()), "i");
      filter.$or = [
        { paymentNumber: rx },
        { invoiceNumber: rx },
        { auditNumber: rx },
        { restaurantName: rx },
        { customerName: rx },
        { transactionId: rx },
      ];
    }

    const [items, total, statsAgg] = await Promise.all([
      populateAll(Payment.find(filter).sort({ paymentDate: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit)).lean(),
      Payment.countDocuments(filter),
      Payment.aggregate([
        { $match: { paymentType: { $ne: "course" } } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            amount: { $sum: "$amount" },
            refunded: { $sum: { $ifNull: ["$refund.amount", 0] } },
          },
        },
      ]),
    ]);

    const by = Object.fromEntries(statsAgg.map((s) => [s._id, s]));
    const collected = ["successful", "partially_refunded"].reduce(
      (sum, key) => sum + Number(by[key]?.amount || 0) - Number(by[key]?.refunded || 0),
      0
    );
    const stats = {
      total: statsAgg.reduce((sum, s) => sum + s.count, 0),
      paid: Number(by.successful?.count || 0),
      pending: Number(by.pending?.count || 0) + Number(by.processing?.count || 0),
      refunded: Number(by.refunded?.count || 0) + Number(by.partially_refunded?.count || 0),
      totalCollected: Math.round(collected * 100) / 100,
    };

    return res.status(200).json({
      success: true,
      data: items.map(serialize),
      stats,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("getPayments error:", error);
    return res.status(500).json({ success: false, message: "Failed to load payments." });
  }
};

export const getPaymentById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid payment ID." });
    }
    const payment = await populateAll(Payment.findById(req.params.id)).lean();
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });
    return res.status(200).json({ success: true, data: serialize(payment) });
  } catch (error) {
    console.error("getPaymentById error:", error);
    return res.status(500).json({ success: false, message: "Failed to load payment." });
  }
};

export const createPayment = async (req, res) => {
  try {
    const { invoiceId, amount, paymentMethod, transactionId, referenceNumber, paymentDate, notes } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(invoiceId)) {
      return res.status(400).json({ success: false, message: "Select a valid invoice." });
    }
    const invoice = await Invoice.findById(invoiceId);
    if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found." });
    if (invoice.status === "cancelled") {
      return res.status(400).json({ success: false, message: "This invoice has been cancelled." });
    }
    const value = Number(amount);
    if (!(value > 0)) return res.status(400).json({ success: false, message: "Enter a payment amount greater than zero." });
    const due = Math.max(0, Number(invoice.totalAmount || 0) - Number(invoice.amountPaid || 0));
    if (value > due + 0.01) {
      return res.status(400).json({ success: false, message: `Amount is more than the balance due (${due.toFixed(2)}).` });
    }

    const payment = await recordInvoicePayment({
      invoice,
      amount: value,
      method: paymentMethod,
      reference: String(transactionId || referenceNumber || "").trim(),
      note: String(notes || "").trim(),
      paymentDate: paymentDate || new Date(),
      user: req.user,
      role: roleOf(req),
    });
    if (referenceNumber && payment) {
      payment.metadata = { ...(payment.metadata || {}), referenceNumber: String(referenceNumber).trim() };
      payment.markModified("metadata");
      await payment.save();
    }

    const fresh = await populateAll(Payment.findById(payment._id)).lean();
    return res.status(201).json({ success: true, message: "Payment recorded.", data: serialize(fresh) });
  } catch (error) {
    console.error("createPayment error:", error);
    return res.status(500).json({ success: false, message: error?.message || "Failed to record payment." });
  }
};

export const updatePayment = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid payment ID." });
    }
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });

    const body = req.body || {};
    if (body.status) {
      const status = toDbStatus(String(body.status));
      const allowed = ["pending", "processing", "successful", "failed", "cancelled"];
      if (!allowed.includes(status)) return res.status(400).json({ success: false, message: "Invalid payment status." });
      payment.status = status;
    }
    if (body.paymentMethod) payment.paymentMethod = toPaymentMethod(body.paymentMethod);
    if (body.transactionId !== undefined) payment.transactionId = String(body.transactionId || "").trim();
    if (body.referenceNumber !== undefined) {
      payment.metadata = { ...(payment.metadata || {}), referenceNumber: String(body.referenceNumber || "").trim() };
      payment.markModified("metadata");
    }
    if (body.paymentDate) payment.paymentDate = new Date(body.paymentDate);
    if (body.notes !== undefined) payment.notes = String(body.notes || "").trim();
    if (body.amount !== undefined && Number(body.amount) > 0) payment.amount = Number(body.amount);
    await payment.save();

    if (payment.invoice) await syncInvoiceFromPayments(payment.invoice);
    const fresh = await populateAll(Payment.findById(payment._id)).lean();
    return res.status(200).json({ success: true, message: "Payment updated.", data: serialize(fresh) });
  } catch (error) {
    console.error("updatePayment error:", error);
    return res.status(500).json({ success: false, message: error?.message || "Failed to update payment." });
  }
};

export const refundPayment = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid payment ID." });
    }
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });
    if (!["successful", "partially_refunded"].includes(payment.status)) {
      return res.status(400).json({ success: false, message: "Only received payments can be refunded." });
    }
    const already = Number(payment.refund?.amount || 0);
    const amount = Number(req.body?.amount);
    if (!(amount > 0) || already + amount > Number(payment.amount) + 0.01) {
      return res.status(400).json({ success: false, message: "Refund amount cannot exceed the remaining payment amount." });
    }
    payment.refund = {
      ...(payment.refund?.toObject ? payment.refund.toObject() : payment.refund || {}),
      isRefunded: true,
      amount: Math.round((already + amount) * 100) / 100,
      reason: String(req.body?.reason || "").trim(),
      refundedAt: new Date(),
      refundedBy: req.user?._id,
      refundedByName: nameOf(req.user),
    };
    await payment.save(); // the model sets refunded / partially_refunded

    if (payment.invoice) await syncInvoiceFromPayments(payment.invoice);
    const fresh = await populateAll(Payment.findById(payment._id)).lean();
    return res.status(200).json({ success: true, message: "Refund recorded.", data: serialize(fresh) });
  } catch (error) {
    console.error("refundPayment error:", error);
    return res.status(500).json({ success: false, message: error?.message || "Failed to record refund." });
  }
};

export const deletePayment = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid payment ID." });
    }
    const payment = await Payment.findByIdAndDelete(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });
    if (payment.invoice) await syncInvoiceFromPayments(payment.invoice);
    return res.status(200).json({ success: true, message: "Payment deleted." });
  } catch (error) {
    console.error("deletePayment error:", error);
    return res.status(500).json({ success: false, message: "Failed to delete payment." });
  }
};
