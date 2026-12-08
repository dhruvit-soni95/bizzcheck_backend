// backend/src/services/paymentService.js
//
// Audit payments are stored as Payment records. An invoice's amountPaid,
// balance and payment status are always recalculated from its payments, so
// the Payments page, invoices and audits never disagree.

import Audit from "../models/Audit.js";
import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";

const METHOD_MAP = {
  cash: "cash",
  upi: "upi",
  card: "card",
  "credit card": "card",
  "debit card": "card",
  "bank transfer": "bank_transfer",
  bank_transfer: "bank_transfer",
  neft: "bank_transfer",
  rtgs: "bank_transfer",
  imps: "bank_transfer",
  "net banking": "net_banking",
  net_banking: "net_banking",
  cheque: "cheque",
  check: "cheque",
  online: "online",
  razorpay: "razorpay",
  other: "other",
};

export const toPaymentMethod = (value) => METHOD_MAP[String(value || "").trim().toLowerCase()] || "other";

const nameOf = (user) =>
  user?.fullName || [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.name || user?.email || "";

const nextPaymentNumber = async () => {
  const year = new Date().getFullYear();
  const prefix = `PAY-${year}-`;
  const last = await Payment.findOne({ paymentNumber: { $regex: `^${prefix}` } })
    .sort({ paymentNumber: -1 })
    .select("paymentNumber")
    .lean();
  const n = last ? Number(String(last.paymentNumber).slice(prefix.length)) || 0 : 0;
  return `${prefix}${String(n + 1).padStart(5, "0")}`;
};

/** Net amount a payment contributes to its invoice. */
export const netPaid = (payment) =>
  payment.status === "successful" || payment.status === "partially_refunded"
    ? Math.max(0, Number(payment.amount || 0) - Number(payment.refund?.amount || 0))
    : 0;

/** Recalculate an invoice (and its audit) from its payments. */
export const syncInvoiceFromPayments = async (invoiceId) => {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) return null;

  const payments = await Payment.find({ invoice: invoice._id }).lean();
  const paid = Math.round(payments.reduce((sum, p) => sum + netPaid(p), 0) * 100) / 100;
  const latest = payments
    .filter((p) => netPaid(p) > 0)
    .sort((a, b) => new Date(b.paymentDate || b.createdAt) - new Date(a.paymentDate || a.createdAt))[0];

  invoice.amountPaid = paid;
  invoice.payments = payments.map((p) => p._id);
  if (paid <= 0) {
    invoice.paymentStatus = "unpaid";
    if (invoice.status === "paid") invoice.status = "issued";
    invoice.paidDate = null;
  } else if (paid < Number(invoice.totalAmount || 0)) {
    invoice.paymentStatus = "partially_paid";
    if (invoice.status === "paid") invoice.status = "issued";
    invoice.paidDate = null;
  } else {
    invoice.paidDate = latest?.paymentDate || invoice.paidDate || new Date();
  }
  if (latest) invoice.lastPaymentAt = latest.paymentDate || latest.createdAt;
  await invoice.save(); // the model recalculates amountDue and final status

  if (invoice.audit) {
    await Audit.updateOne(
      { _id: invoice.audit },
      {
        $set: {
          paymentStatus:
            invoice.paymentStatus === "paid" ? "paid" : invoice.paymentStatus === "partially_paid" ? "partial" : "pending",
        },
      }
    );
  }
  return invoice;
};

/** Record a received payment against an invoice. */
export const recordInvoicePayment = async ({
  invoice,
  amount,
  method,
  reference = "",
  note = "",
  paymentDate = new Date(),
  user = null,
  role = "",
  source,
}) => {
  const value = Math.round(Number(amount || 0) * 100) / 100;
  if (!(value > 0)) return null;
  await backfillInvoicePayments(invoice._id); // keep any amount paid before payments were recorded

  const audit = invoice.audit ? await Audit.findById(invoice.audit).select("auditNumber restaurant").lean() : null;
  const receivedByRole = ["superadmin", "admin", "auditor"].includes(role) ? role : undefined;

  const payment = await Payment.create({
    paymentNumber: await nextPaymentNumber(),
    transactionId: reference || undefined,
    invoice: invoice._id,
    invoiceNumber: invoice.invoiceNumber,
    restaurant: invoice.restaurant || audit?.restaurant,
    restaurantName: invoice.restaurantName || invoice.customerName || "",
    customerName: invoice.customerName || invoice.restaurantName || "Customer",
    customerEmail: invoice.customerEmail || undefined,
    customerPhone: invoice.customerPhone || undefined,
    audit: invoice.audit || undefined,
    auditNumber: invoice.auditNumber || audit?.auditNumber || "",
    paymentType: "audit",
    paymentMethod: toPaymentMethod(method),
    amount: value,
    currency: invoice.currency || "INR",
    status: "successful",
    paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
    notes: note || undefined,
    receivedBy: user?._id,
    receivedByName: nameOf(user),
    receivedByRole,
    source: source || receivedByRole || "admin",
    metadata: { referenceNumber: reference || "" },
  });

  await syncInvoiceFromPayments(invoice._id);
  return payment;
};

/** Cancel every active payment of an invoice (used by "Undo payment"). */
export const cancelInvoicePayments = async (invoiceId, reason = "Payment undone") => {
  await Payment.updateMany(
    { invoice: invoiceId, status: { $in: ["successful", "pending", "processing"] } },
    { $set: { status: "cancelled", cancellationReason: reason } }
  );
  return syncInvoiceFromPayments(invoiceId);
};

/**
 * Invoices marked paid before payments were recorded have no Payment
 * record. Create one for each so they appear on the Payments page.
 */
export const backfillInvoicePayments = async (invoiceId = null) => {
  const invoices = await Invoice.find(invoiceId ? { _id: invoiceId, amountPaid: { $gt: 0 } } : { amountPaid: { $gt: 0 } })
    .select("_id invoiceNumber amountPaid restaurant restaurantName customerName customerEmail audit auditNumber currency paidDate lastPaymentAt metadata")
    .lean();
  if (!invoices.length) return 0;

  const withPayments = new Set(
    (await Payment.distinct("invoice", invoiceId ? { invoice: invoiceId } : { invoice: { $ne: null } })).map(String)
  );
  let created = 0;
  for (const invoice of invoices) {
    if (withPayments.has(String(invoice._id))) continue;
    const last = invoice.metadata?.lastPaymentUpdate || {};
    const audit = invoice.audit ? await Audit.findById(invoice.audit).select("auditNumber restaurant").lean() : null;
    const restaurant = invoice.restaurant || audit?.restaurant;
    if (!restaurant) continue;
    await Payment.create({
      paymentNumber: await nextPaymentNumber(),
      transactionId: last.reference || undefined,
      invoice: invoice._id,
      invoiceNumber: invoice.invoiceNumber,
      restaurant,
      restaurantName: invoice.restaurantName || invoice.customerName || "",
      customerName: invoice.customerName || invoice.restaurantName || "Customer",
      customerEmail: invoice.customerEmail || undefined,
      audit: invoice.audit || undefined,
      auditNumber: invoice.auditNumber || audit?.auditNumber || "",
      paymentType: "audit",
      paymentMethod: toPaymentMethod(last.method),
      amount: invoice.amountPaid,
      currency: invoice.currency || "INR",
      status: "successful",
      paymentDate: invoice.paidDate || invoice.lastPaymentAt || last.updatedAt || new Date(),
      receivedBy: last.updatedBy || undefined,
      receivedByName: last.updatedByName || "",
      receivedByRole: ["superadmin", "admin", "auditor"].includes(last.updatedByRole) ? last.updatedByRole : undefined,
      source: "other",
      notes: "Recorded from invoice payment status",
      metadata: { referenceNumber: last.reference || "", backfilled: true },
    });
    created += 1;
  }
  return created;
};
