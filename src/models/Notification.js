import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | NOTIFICATION IDENTIFICATION
    |--------------------------------------------------------------------------
    */

    notificationNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | RECIPIENT
    |--------------------------------------------------------------------------
    */

    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    recipientName: {
      type: String,
      trim: true,
      default: "",
    },

    recipientRole: {
      type: String,
      enum: [
        "superadmin",
        "admin",
        "auditor",
      ],
      required: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | NOTIFICATION TYPE
    |--------------------------------------------------------------------------
    */

    type: {
      type: String,
      enum: [
        "system",

        "audit_assigned",
        "audit_accepted",
        "audit_rejected",
        "audit_started",
        "audit_submitted",
        "audit_approved",
        "audit_rejected_review",
        "audit_completed",

        "evidence_uploaded",
        "evidence_verified",
        "evidence_rejected",

        "corrective_action_created",
        "corrective_action_assigned",
        "corrective_action_submitted",
        "corrective_action_resolved",
        "corrective_action_verified",
        "corrective_action_overdue",

        "invoice_created",
        "invoice_sent",
        "invoice_due",
        "invoice_overdue",

        "payment_received",
        "payment_failed",
        "payment_refunded",

        "certificate_generated",
        "certificate_issued",
        "certificate_expiring",
        "certificate_expired",
        "certificate_revoked",

        "restaurant_created",
        "restaurant_updated",

        "user_created",
        "user_updated",

        "contact_message",
        "contact_message_assigned",

        "course_published",

        "password_changed",
        "password_reset",

        "other",
      ],
      default: "system",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | CATEGORY
    |--------------------------------------------------------------------------
    */

    category: {
      type: String,
      enum: [
        "audit",
        "assignment",
        "evidence",
        "corrective_action",
        "invoice",
        "payment",
        "certificate",
        "restaurant",
        "user",
        "contact",
        "course",
        "security",
        "system",
        "other",
      ],
      default: "system",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | PRIORITY
    |--------------------------------------------------------------------------
    */

    priority: {
      type: String,
      enum: [
        "low",
        "normal",
        "high",
        "urgent",
      ],
      default: "normal",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | CONTENT
    |--------------------------------------------------------------------------
    */

    title: {
      type: String,
      required: true,
      trim: true,
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },

    /*
    |--------------------------------------------------------------------------
    | ACTION LINK
    |--------------------------------------------------------------------------
    */

    actionUrl: {
      type: String,
      trim: true,
      default: "",
    },

    actionLabel: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | RELATED RESOURCE
    |--------------------------------------------------------------------------
    */

    relatedType: {
      type: String,
      enum: [
        "User",
        "Restaurant",
        "Audit",
        "AuditAssignment",
        "AuditEvidence",
        "AuditResponse",
        "CorrectiveAction",
        "Invoice",
        "Payment",
        "Certificate",
        "ContactMessage",
        "Course",
        "Other",
        null,
      ],
      default: null,
    },

    relatedId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },

    relatedName: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | READ STATUS
    |--------------------------------------------------------------------------
    */

    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },

    readAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | ARCHIVE
    |--------------------------------------------------------------------------
    */

    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },

    archivedAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | EXPIRATION
    |--------------------------------------------------------------------------
    */

    expiresAt: {
      type: Date,
      default: null,
      // index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | DELIVERY
    |--------------------------------------------------------------------------
    */

    delivery: {
      inApp: {
        type: Boolean,
        default: true,
      },

      email: {
        type: Boolean,
        default: false,
      },

      emailSent: {
        type: Boolean,
        default: false,
      },

      emailSentAt: {
        type: Date,
        default: null,
      },
    },

    /*
    |--------------------------------------------------------------------------
    | CREATED BY
    |--------------------------------------------------------------------------
    */

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    createdByName: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | EXTRA DATA
    |--------------------------------------------------------------------------
    */

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

/*
|--------------------------------------------------------------------------
| INDEXES
|--------------------------------------------------------------------------
*/

// User's notifications
notificationSchema.index({
  recipient: 1,
  createdAt: -1,
});

// Unread notifications
notificationSchema.index({
  recipient: 1,
  isRead: 1,
  createdAt: -1,
});

// Notifications by category
notificationSchema.index({
  recipient: 1,
  category: 1,
  createdAt: -1,
});

// Notifications by priority
notificationSchema.index({
  recipient: 1,
  priority: 1,
  isRead: 1,
});

// Related resource
notificationSchema.index({
  relatedType: 1,
  relatedId: 1,
});

// Automatic expiration
notificationSchema.index(
  {
    expiresAt: 1,
  },
  {
    expireAfterSeconds: 0,
  }
);

/*
|--------------------------------------------------------------------------
| AUTOMATIC READ DATE
|--------------------------------------------------------------------------
*/

notificationSchema.pre(
  "save",
  function () {
    if (
      this.isRead &&
      !this.readAt
    ) {
      this.readAt = new Date();
    }

    if (
      !this.isRead &&
      this.readAt
    ) {
      this.readAt = null;
    }

    return;
  }
);

/*
|--------------------------------------------------------------------------
| AUTOMATIC ARCHIVE DATE
|--------------------------------------------------------------------------
*/

notificationSchema.pre(
  "save",
  function () {
    if (
      this.isArchived &&
      !this.archivedAt
    ) {
      this.archivedAt =
        new Date();
    }

    if (
      !this.isArchived &&
      this.archivedAt
    ) {
      this.archivedAt = null;
    }

    return;
  }
);

/*
|--------------------------------------------------------------------------
| MODEL
|--------------------------------------------------------------------------
*/

const Notification =
  mongoose.models.Notification ||
  mongoose.model(
    "Notification",
    notificationSchema
  );

export default Notification;