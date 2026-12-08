import express from "express";
import { downloadInvoicePdfById } from "../controllers/auditInvoiceController.js";

import {
  createInvoice,
  getInvoices,
  getInvoiceById,
  getInvoiceByNumber,
  getRestaurantInvoices,
  getAuditInvoice,
  updateInvoice,
  sendInvoice,
  markInvoiceAsPaid,
  cancelInvoice,
  reopenInvoice,
  deleteInvoice,
  getInvoiceStats,
  getOverdueInvoices,
  getRecentInvoices,
} from "../controllers/invoiceController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

import {
  authorize,
} from "../middleware/roleMiddleware.js";

const router = express.Router();

/* =========================================================
   AUTHENTICATION
========================================================= */

router.use(protect);

// Invoice PDF download (staff, or the auditor of the linked audit)
router.get("/:id/pdf", authorize("superadmin", "admin", "auditor"), downloadInvoicePdfById);

/* =========================================================
   STATISTICS
========================================================= */

// Invoice statistics
router.get(
  "/stats",
  authorize("superadmin", "admin"),
  getInvoiceStats
);

// Overdue invoices
router.get(
  "/overdue",
  authorize("superadmin", "admin"),
  getOverdueInvoices
);

// Recent invoices
router.get(
  "/recent",
  authorize("superadmin", "admin"),
  getRecentInvoices
);

/* =========================================================
   INVOICE LIST
========================================================= */

// Get all invoices
router.get(
  "/",
  authorize("superadmin", "admin"),
  getInvoices
);

/* =========================================================
   CREATE
========================================================= */

// Create invoice
router.post(
  "/",
  authorize("superadmin", "admin"),
  createInvoice
);

/* =========================================================
   LOOKUPS
========================================================= */

// Get invoice by invoice number
router.get(
  "/number/:invoiceNumber",
  authorize("superadmin", "admin"),
  getInvoiceByNumber
);

// Get invoices for a restaurant
router.get(
  "/restaurant/:restaurantId",
  authorize("superadmin", "admin"),
  getRestaurantInvoices
);

// Get invoice for an audit
router.get(
  "/audit/:auditId",
  authorize("superadmin", "admin"),
  getAuditInvoice
);

/* =========================================================
   INVOICE DETAILS
========================================================= */

// Get invoice by ID
router.get(
  "/:id",
  authorize("superadmin", "admin"),
  getInvoiceById
);

/* =========================================================
   UPDATE
========================================================= */

// Update invoice
router.put(
  "/:id",
  authorize("superadmin", "admin"),
  updateInvoice
);

/* =========================================================
   SEND
========================================================= */

// Mark/send invoice
router.patch(
  "/:id/send",
  authorize("superadmin", "admin"),
  sendInvoice
);

/* =========================================================
   PAYMENT
========================================================= */

// Mark invoice as paid
router.patch(
  "/:id/paid",
  authorize("superadmin", "admin"),
  markInvoiceAsPaid
);

/* =========================================================
   CANCEL / REOPEN
========================================================= */

// Cancel invoice
router.patch(
  "/:id/cancel",
  authorize("superadmin", "admin"),
  cancelInvoice
);

// Reopen cancelled invoice
router.patch(
  "/:id/reopen",
  authorize("superadmin", "admin"),
  reopenInvoice
);

/* =========================================================
   DELETE
========================================================= */

// Only Superadmin can permanently delete
router.delete(
  "/:id",
  authorize("superadmin", "admin"),
  deleteInvoice
);

export default router;