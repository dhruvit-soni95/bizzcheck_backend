// ============================================================
// BIZZCHECK - AUDIT LIFECYCLE SERVICE
// backend/src/services/auditLifecycleService.js
//
// Single source of truth for keeping these three records in sync:
//
//   Audit.status  ->  AuditAssignment.status  ->  Restaurant.auditStatus
//
// Used by the audit controllers (accept / start / answer / submit /
// review / cancel) and by a small background reconciler that repairs
// any record that drifted out of sync, so every role (superadmin,
// admin, auditor) always sees the same, current status.
// ============================================================

import Audit from "../models/Audit.js";
import AuditAssignment from "../models/AuditAssignment.js";
import Restaurant from "../models/Restaurant.js";

// ------------------------------------------------------------
// STATUS MAPS
// ------------------------------------------------------------

const ASSIGNMENT_STATUS_FOR_AUDIT = {
  assigned: "assigned",
  accepted: "accepted",
  in_progress: "in_progress",
  submitted: "submitted",
  under_review: "under_review",
  approved: "completed",
  completed: "completed",
  // A rejected audit goes back to the auditor for rework.
  rejected: "in_progress",
  cancelled: "cancelled",
};

const RESTAURANT_AUDIT_STATUS_FOR_AUDIT = {
  pending: "pending",
  assigned: "assigned",
  accepted: "assigned",
  in_progress: "in_progress",
  submitted: "submitted",
  under_review: "under_review",
  approved: "completed",
  completed: "completed",
  rejected: "in_progress",
  cancelled: "pending",
};

const RESTAURANT_BUSINESS_STATUS_FOR_AUDIT = {
  assigned: "audit_pending",
  accepted: "audit_pending",
  in_progress: "audit_in_progress",
  submitted: "audit_in_progress",
  under_review: "audit_in_progress",
  rejected: "audit_in_progress",
  approved: "certified",
  completed: "certified",
};

// Business statuses that must never be overwritten automatically.
const PROTECTED_RESTAURANT_STATUSES = [
  "inactive",
  "suspended",
  "blacklisted",
];

// ------------------------------------------------------------
// TIMESTAMP FIELDS SET WHEN AN AUDIT ENTERS A STATUS
// ------------------------------------------------------------

const TIMESTAMP_FOR_STATUS = {
  accepted: "acceptedAt",
  in_progress: "startedAt",
  submitted: "submittedAt",
  completed: "completedAt",
};

/**
 * Move an audit (in memory) to a new status and stamp the matching
 * timestamp. Does NOT save - callers save after setting other fields.
 */
export const applyAuditStatus = (audit, status) => {
  if (!audit || !status) return audit;

  audit.status = status;

  const field = TIMESTAMP_FOR_STATUS[status];
  if (field && !audit[field]) {
    audit[field] = new Date();
  }

  // Re-submission after rejection must get a fresh submitted time.
  if (status === "submitted") {
    audit.submittedAt = new Date();
  }

  if (status === "approved" && !audit.completedAt) {
    audit.completedAt = new Date();
  }

  return audit;
};

/**
 * Push the audit's current status to the assignment and restaurant.
 * Safe to call repeatedly (idempotent) and never throws - a failure
 * here must not break the user's primary action.
 */
export const syncRelatedRecords = async (audit, options = {}) => {
  if (!audit) return;

  const { completionPercentage } = options;

  try {
    // ---------------- ASSIGNMENT ----------------
    const assignmentStatus = ASSIGNMENT_STATUS_FOR_AUDIT[audit.status];

    if (assignmentStatus) {
      const update = { status: assignmentStatus };
      const now = new Date();

      if (assignmentStatus === "accepted") update.acceptedAt = now;
      if (assignmentStatus === "in_progress") update.startedAt = now;
      if (assignmentStatus === "submitted") {
        update.submittedAt = now;
        update.completionPercentage = 100;
      }
      if (assignmentStatus === "completed") {
        update.completedAt = now;
        update.completionPercentage = 100;
      }
      if (assignmentStatus === "cancelled") update.cancelledAt = now;

      if (typeof completionPercentage === "number") {
        update.completionPercentage = completionPercentage;
      }

      // Only the timestamp fields that are still empty are written,
      // so repeated syncs never overwrite the original times.
      const existing = await AuditAssignment.findOne({ audit: audit._id })
        .sort({ createdAt: -1 })
        .select("acceptedAt startedAt submittedAt completedAt cancelledAt");

      if (existing) {
        for (const key of [
          "acceptedAt",
          "startedAt",
          "completedAt",
          "cancelledAt",
        ]) {
          if (existing[key] && key in update) delete update[key];
        }

        await AuditAssignment.updateOne(
          { _id: existing._id },
          { $set: update }
        );
      }
    }

    // ---------------- RESTAURANT ----------------
    if (audit.restaurant) {
      const restaurant = await Restaurant.findById(audit.restaurant).select(
        "status auditStatus completedAudits"
      );

      if (restaurant) {
        const set = {};
        const auditStatus = RESTAURANT_AUDIT_STATUS_FOR_AUDIT[audit.status];
        const businessStatus =
          RESTAURANT_BUSINESS_STATUS_FOR_AUDIT[audit.status];

        if (auditStatus && restaurant.auditStatus !== auditStatus) {
          set.auditStatus = auditStatus;
        }

        if (
          businessStatus &&
          !PROTECTED_RESTAURANT_STATUSES.includes(restaurant.status) &&
          restaurant.status !== businessStatus
        ) {
          set.status = businessStatus;
        }

        if (Object.keys(set).length) {
          await Restaurant.updateOne({ _id: restaurant._id }, { $set: set });
        }
      }
    }
  } catch (error) {
    console.error("syncRelatedRecords failed:", error.message);
  }
};

/**
 * Convenience helper: set status, save, and sync related records.
 */
export const transitionAudit = async (audit, status, options = {}) => {
  applyAuditStatus(audit, status);
  await audit.save();
  await syncRelatedRecords(audit, options);
  return audit;
};

/**
 * An auditor opening or answering an audit should never be blocked
 * by a "wrong" starting status. This moves assigned / accepted /
 * rejected audits to in_progress automatically.
 *
 * Returns true when the audit was moved.
 */
export const ensureAuditInProgress = async (audit) => {
  if (!audit) return false;

  if (["assigned", "accepted", "rejected"].includes(audit.status)) {
    applyAuditStatus(audit, "in_progress");
    return true;
  }

  return false;
};

/**
 * When an admin / superadmin opens a submitted audit, it
 * automatically becomes "under_review".
 */
export const markUnderReviewIfSubmitted = async (audit) => {
  if (!audit || audit.status !== "submitted") return false;

  audit.status = "under_review";
  await audit.save();
  await syncRelatedRecords(audit);
  return true;
};

// ------------------------------------------------------------
// BACKGROUND RECONCILER
// Repairs assignments / restaurants that drifted from the audit.
// ------------------------------------------------------------

let reconcilerTimer = null;

export const reconcileAllStatuses = async () => {
  try {
    const audits = await Audit.find({
      status: {
        $in: [
          "assigned",
          "accepted",
          "in_progress",
          "submitted",
          "under_review",
          "approved",
          "completed",
          "rejected",
          "cancelled",
        ],
      },
    })
      .select("_id restaurant status")
      .lean();

    let repaired = 0;

    for (const audit of audits) {
      const expected = ASSIGNMENT_STATUS_FOR_AUDIT[audit.status];
      if (!expected) continue;

      const assignment = await AuditAssignment.findOne({ audit: audit._id })
        .sort({ createdAt: -1 })
        .select("status")
        .lean();

      if (assignment && assignment.status !== expected) {
        await syncRelatedRecords(audit);
        repaired += 1;
      }
    }

    if (repaired > 0) {
      console.log(`[status-sync] Repaired ${repaired} out-of-sync record(s).`);
    }
  } catch (error) {
    console.error("reconcileAllStatuses failed:", error.message);
  }
};

export const startStatusReconciler = (intervalMs = 5 * 60 * 1000) => {
  if (reconcilerTimer) return;

  // First pass shortly after boot, then on an interval.
  setTimeout(reconcileAllStatuses, 10 * 1000).unref?.();
  reconcilerTimer = setInterval(reconcileAllStatuses, intervalMs);
  reconcilerTimer.unref?.();
};

export default {
  applyAuditStatus,
  syncRelatedRecords,
  transitionAudit,
  ensureAuditInProgress,
  markUnderReviewIfSubmitted,
  reconcileAllStatuses,
  startStatusReconciler,
};
