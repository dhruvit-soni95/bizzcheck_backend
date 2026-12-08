import mongoose from "mongoose";

const auditAssignmentSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | ASSIGNMENT NUMBER
    |--------------------------------------------------------------------------
    */

    assignmentNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | AUDIT
    |--------------------------------------------------------------------------
    */

    audit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Audit",
      required: true,
      // index: true,
    },

    auditNumber: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | RESTAURANT
    |--------------------------------------------------------------------------
    */

    restaurant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true,
      index: true,
    },

    restaurantName: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | ASSIGNED AUDITOR
    |--------------------------------------------------------------------------
    */

    auditor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    auditorName: {
      type: String,
      trim: true,
      default: "",
    },

    auditorEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | ASSIGNED BY
    |--------------------------------------------------------------------------
    */

    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    assignedByName: {
      type: String,
      trim: true,
      default: "",
    },

    assignedByRole: {
      type: String,
      enum: [
        "superadmin",
        "admin",
      ],
      required: true,
    },

    /*
    |--------------------------------------------------------------------------
    | ASSIGNMENT STATUS
    |--------------------------------------------------------------------------
    */

    status: {
      type: String,
      enum: [
        "assigned",
        "accepted",
        "rejected",
        "in_progress",
        "submitted",
        "under_review",
        "approved",
        "completed",
        "cancelled",
        "expired",
      ],
      default: "assigned",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | ASSIGNMENT DATES
    |--------------------------------------------------------------------------
    */

    assignedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },

    startDate: {
      type: Date,
      required: true,
      index: true,
    },

    dueDate: {
      type: Date,
      required: true,
      index: true,
    },

    acceptedAt: {
      type: Date,
      default: null,
    },

    startedAt: {
      type: Date,
      default: null,
    },

    submittedAt: {
      type: Date,
      default: null,
    },

    completedAt: {
      type: Date,
      default: null,
    },

    rejectedAt: {
      type: Date,
      default: null,
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | DURATION
    |--------------------------------------------------------------------------
    */

    durationDays: {
      type: Number,
      default: 0,
      min: 0,
    },

    /*
    |--------------------------------------------------------------------------
    | REJECTION
    |--------------------------------------------------------------------------
    */

    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | CANCELLATION
    |--------------------------------------------------------------------------
    */

    cancellationReason: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | ASSIGNMENT INSTRUCTIONS
    |--------------------------------------------------------------------------
    */

    instructions: {
      type: String,
      trim: true,
      default: "",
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
    | AUDITOR NOTES
    |--------------------------------------------------------------------------
    */

    auditorNotes: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | ADMIN NOTES
    |--------------------------------------------------------------------------
    */

    adminNotes: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | COMPLETION
    |--------------------------------------------------------------------------
    */

    completionPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    /*
    |--------------------------------------------------------------------------
    | REMINDERS
    |--------------------------------------------------------------------------
    */

    reminderSent: {
      type: Boolean,
      default: false,
    },

    lastReminderAt: {
      type: Date,
      default: null,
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

// Auditor's assignments
auditAssignmentSchema.index({
  auditor: 1,
  status: 1,
  createdAt: -1,
});

// Audits assigned by admin/superadmin
auditAssignmentSchema.index({
  assignedBy: 1,
  createdAt: -1,
});

// Due assignments
auditAssignmentSchema.index({
  dueDate: 1,
  status: 1,
});

// Restaurant assignments
auditAssignmentSchema.index({
  restaurant: 1,
  createdAt: -1,
});

// Audit lookup
auditAssignmentSchema.index({
  audit: 1,
});

// Priority + status
auditAssignmentSchema.index({
  priority: 1,
  status: 1,
});

/*
|--------------------------------------------------------------------------
| CALCULATE DURATION
|--------------------------------------------------------------------------
*/

auditAssignmentSchema.pre(
  "validate",
  function () {
    if (
      this.startDate &&
      this.dueDate
    ) {
      const difference =
        this.dueDate.getTime() -
        this.startDate.getTime();

      this.durationDays = Math.max(
        0,
        Math.ceil(
          difference /
            (1000 * 60 * 60 * 24)
        )
      );
    }

    return;
  }
);

/*
|--------------------------------------------------------------------------
| MODEL
|--------------------------------------------------------------------------
*/

const AuditAssignment =
  mongoose.models.AuditAssignment ||
  mongoose.model(
    "AuditAssignment",
    auditAssignmentSchema
  );

export default AuditAssignment;