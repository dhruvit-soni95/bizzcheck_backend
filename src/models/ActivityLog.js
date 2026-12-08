import mongoose from "mongoose";

const activityLogSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | USER
    |--------------------------------------------------------------------------
    */

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    userName: {
      type: String,
      trim: true,
      default: "",
    },

    userEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    userRole: {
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
    | ACTION
    |--------------------------------------------------------------------------
    */

    action: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | ACTION CATEGORY
    |--------------------------------------------------------------------------
    */

    category: {
      type: String,
      enum: [
        "authentication",
        "user",
        "restaurant",
        "audit",
        "assignment",
        "invoice",
        "payment",
        "certificate",
        "report",
        "notification",
        "settings",
        "system",
        "other",
      ],
      default: "other",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | DESCRIPTION
    |--------------------------------------------------------------------------
    */

    description: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | TARGET
    |--------------------------------------------------------------------------
    |
    | The resource affected by the activity.
    |
    */

    targetType: {
      type: String,
      enum: [
        "User",
        "Restaurant",
        "Audit",
        "AuditResponse",
        "Assignment",
        "Invoice",
        "Payment",
        "Certificate",
        "Report",
        "Notification",
        "Settings",
        "Other",
        null,
      ],
      default: null,
    },

    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },

    targetName: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | OLD / NEW VALUES
    |--------------------------------------------------------------------------
    |
    | Useful when something is updated.
    |
    | Example:
    |
    | oldValues: { status: "pending" }
    | newValues: { status: "completed" }
    |
    */

    oldValues: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    newValues: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | EXTRA DATA
    |--------------------------------------------------------------------------
    |
    | Flexible field for additional information.
    |
    */

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    /*
    |--------------------------------------------------------------------------
    | REQUEST INFORMATION
    |--------------------------------------------------------------------------
    */

    ipAddress: {
      type: String,
      trim: true,
      default: "",
    },

    userAgent: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | REQUEST METHOD / API
    |--------------------------------------------------------------------------
    */

    method: {
      type: String,
      enum: [
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OTHER",
      ],
      default: "OTHER",
    },

    endpoint: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | STATUS
    |--------------------------------------------------------------------------
    */

    status: {
      type: String,
      enum: [
        "success",
        "failed",
        "warning",
      ],
      default: "success",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | ERROR INFORMATION
    |--------------------------------------------------------------------------
    */

    errorMessage: {
      type: String,
      trim: true,
      default: "",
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

// Latest activities first
activityLogSchema.index({
  createdAt: -1,
});

// Filter activities by role
activityLogSchema.index({
  userRole: 1,
  createdAt: -1,
});

// Filter by category
activityLogSchema.index({
  category: 1,
  createdAt: -1,
});

// Filter by target
activityLogSchema.index({
  targetType: 1,
  targetId: 1,
});

// User activity history
activityLogSchema.index({
  user: 1,
  createdAt: -1,
});

/*
|--------------------------------------------------------------------------
| MODEL
|--------------------------------------------------------------------------
*/

const ActivityLog =
  mongoose.models.ActivityLog ||
  mongoose.model(
    "ActivityLog",
    activityLogSchema
  );

export default ActivityLog;