// backend/src/services/autoInvoiceService.js
//
// Creates the invoice for an audit automatically once the auditor completes it,
// and notifies the auditor + every active SuperAdmin/Admin.

import Invoice from "../models/Invoice.js";
import Restaurant from "../models/Restaurant.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";

const DEFAULT_CGST = 9;
const DEFAULT_SGST = 9;
const DEFAULT_DUE_DAYS = 15;

const fullName = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
  user?.name ||
  user?.email ||
  "User";

const nextInvoiceNumber = async () => {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const last = await Invoice.find({ invoiceNumber: new RegExp(`^${prefix}\\d+$`) })
    .select("invoiceNumber")
    .lean();
  const max = last.reduce((highest, item) => {
    const n = Number(String(item.invoiceNumber).slice(prefix.length));
    return Number.isFinite(n) && n > highest ? n : highest;
  }, 0);
  return `${prefix}${String(max + 1).padStart(5, "0")}`;
};

/**
 * Safe notification helper (never throws).
 */
export const notifyUser = async ({
  recipient,
  type = "system",
  category,
  priority = "normal",
  title,
  message,
  actionUrl = "",
  actionLabel = "",
  relatedType = null,
  relatedId = null,
  relatedName = "",
  createdBy = null,
}) => {
  try {
    const user = recipient?._id && recipient.role ? recipient : await User.findById(recipient?._id || recipient).select("firstName lastName email role");
    if (!user || !["superadmin", "admin", "auditor"].includes(user.role)) return null;
    const payload = {
      notificationNumber: `NOT-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      recipient: user._id,
      recipientName: fullName(user),
      recipientRole: user.role,
      type,
      priority,
      title,
      message,
      actionUrl,
      actionLabel,
      relatedType,
      relatedId,
      relatedName,
      createdBy,
    };
    if (category) payload.category = category;
    return await Notification.create(payload);
  } catch (error) {
    console.error("notifyUser failed:", error.message);
    return null;
  }
};

export const notifyManagers = async (data) => {
  const managers = await User.find({
    role: { $in: ["superadmin", "admin"] },
    status: "active",
    isDeleted: { $ne: true },
  }).select("firstName lastName email role");

  await Promise.all(
    managers.map((manager) =>
      notifyUser({
        ...data,
        recipient: manager,
        actionUrl: data.actionUrl
          ? data.actionUrl.replace(/^\/(superadmin|admin)/, manager.role === "admin" ? "/admin" : "/superadmin")
          : "",
      })
    )
  );
};

/**
 * Returns the audit's invoice, creating it when it does not exist yet.
 * `audit` must be a mongoose document.
 */
export const ensureAuditInvoice = async (audit) => {
  if (!audit) return null;

  if (audit.invoice) {
    const existing = await Invoice.findById(audit.invoice);
    if (existing) return existing;
  }

  const already = await Invoice.findOne({ audit: audit._id, status: { $ne: "cancelled" } });
  if (already) {
    audit.invoice = already._id;
    audit.invoiceNumber = already.invoiceNumber;
    await audit.save();
    return already;
  }

  const restaurant = await Restaurant.findById(audit.restaurant).lean();
  if (!restaurant) return null;

  // Invoice.createdByRole only accepts superadmin/admin, so the invoice is
  // issued in the name of the audit creator (or the first active SuperAdmin).
  let issuer = audit.createdBy ? await User.findById(audit.createdBy).select("firstName lastName email role") : null;
  if (!issuer || !["superadmin", "admin"].includes(issuer.role)) {
    issuer = await User.findOne({ role: { $in: ["superadmin", "admin"] }, status: "active", isDeleted: { $ne: true } })
      .sort({ role: -1, createdAt: 1 })
      .select("firstName lastName email role");
  }
  if (!issuer) return null;

  const base = Number(audit.basePrice || 0) + Number(audit.additionalCharges || 0) - Number(audit.discount || 0);
  const amount = Math.max(
    0,
    base > 0 ? base : Number(audit.totalAmount || 0) || Number(restaurant.estimatedAuditAmount || 0) || 0
  );

  const businessName =
    restaurant.restaurantName || restaurant.name || restaurant.businessName || audit.restaurantName || "Business";

  const address = restaurant.address?.fullAddress || restaurant.restaurantAddress || [
    restaurant.address?.street || restaurant.address?.line1 || (typeof restaurant.address === "string" ? restaurant.address : ""),
    restaurant.address?.city || restaurant.city,
    restaurant.address?.state || restaurant.state,
    restaurant.address?.pincode || restaurant.address?.zipCode || restaurant.pincode,
  ]
    .filter((part) => typeof part === "string" && part.trim())
    .join(", ");

  const issueDate = new Date();
  const dueDate = new Date(issueDate.getTime() + DEFAULT_DUE_DAYS * 24 * 60 * 60 * 1000);

  const invoice = await Invoice.create({
    invoiceNumber: await nextInvoiceNumber(),
    restaurant: restaurant._id,
    restaurantName: businessName,
    customerName: restaurant.ownerName || restaurant.owner?.name || restaurant.contactPerson?.name || businessName,
    customerEmail: restaurant.email || restaurant.ownerEmail || restaurant.owner?.email || "",
    customerPhone: restaurant.phone || restaurant.ownerPhone || restaurant.owner?.phone || "",
    billingAddress: address,
    audit: audit._id,
    auditNumber: audit.auditNumber || "",
    type: "audit",
    items: [
      {
        name: audit.title || `${String(audit.auditType || "Food safety").replace(/_/g, " ")} audit`,
        description: `Audit ${audit.auditNumber || ""} — ${businessName}`.trim(),
        quantity: 1,
        unitPrice: amount,
        amount,
        category: "audit",
      },
    ],
    cgstPercentage: DEFAULT_CGST,
    sgstPercentage: DEFAULT_SGST,
    igstPercentage: 0,
    currency: audit.currency || "INR",
    paymentStatus: "unpaid",
    status: "issued",
    issueDate,
    dueDate,
    notes: "Generated automatically when the audit was completed.",
    terms: `Payment due within ${DEFAULT_DUE_DAYS} days of the invoice date.`,
    createdBy: issuer._id,
    createdByName: fullName(issuer),
    createdByRole: issuer.role,
    metadata: { autoGenerated: true },
  });

  audit.invoice = invoice._id;
  audit.invoiceNumber = invoice.invoiceNumber;
  if (!audit.paymentStatus || audit.paymentStatus === "not_required") audit.paymentStatus = "pending";
  await audit.save();

  return invoice;
};

/**
 * Called after an auditor submits/completes an audit.
 */
export const onAuditCompleted = async (audit, auditorUser) => {
  let invoice = null;
  try {
    invoice = await ensureAuditInvoice(audit);
  } catch (error) {
    console.error("Auto invoice generation failed:", error);
  }

  const businessName = audit.restaurantName || "the business";

  await notifyManagers({
    type: "audit_completed",
    category: "audit",
    priority: "high",
    title: "Audit completed",
    message: `Audit ${audit.auditNumber} for ${businessName} was completed by ${fullName(auditorUser)}.${
      invoice ? ` Invoice ${invoice.invoiceNumber} has been generated.` : ""
    }`,
    actionUrl: `/superadmin/audits/${audit._id}`,
    actionLabel: "View audit",
    relatedType: "Audit",
    relatedId: audit._id,
    relatedName: audit.auditNumber,
    createdBy: auditorUser?._id || null,
  });

  if (invoice && audit.auditor) {
    await notifyUser({
      recipient: audit.auditor,
      type: "invoice_created",
      category: "invoice",
      title: "Report and invoice ready",
      message: `The report and invoice ${invoice.invoiceNumber} for audit ${audit.auditNumber} are ready.`,
      actionUrl: `/auditor/audits/${audit._id}/summary`,
      actionLabel: "Open summary",
      relatedType: "Invoice",
      relatedId: invoice._id,
      relatedName: invoice.invoiceNumber,
    });
  }

  return invoice;
};
