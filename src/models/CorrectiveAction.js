import mongoose from "mongoose";

const correctiveActionSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | CORRECTIVE ACTION NUMBER
    |--------------------------------------------------------------------------
    */

    actionNumber: {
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
      index: true,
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
    | AUDIT QUESTION
    |--------------------------------------------------------------------------
    */

    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuditQuestion",
      default: null,
      index: true,
    },

    questionNumber: {
      type: String,
      trim: true,
      default: "",
    },

    questionText: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | CATEGORY
    |--------------------------------------------------------------------------
    */

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuditCategory",
      default: null,
      index: true,
    },

    categoryName: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | ISSUE
    |--------------------------------------------------------------------------
    */

    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    finding: {
      type: String,
      trim: true,
      default: "",
    },

    rootCause: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | ACTION PLAN
    |--------------------------------------------------------------------------
    */

    actionRequired: {
      type: String,
      required: true,
      trim: true,
    },

    proposedSolution: {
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
        "medium",
        "high",
        "critical",
      ],
      default: "medium",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | STATUS
    |--------------------------------------------------------------------------
    */

    status: {
      type: String,
      enum: [
        "open",
        "assigned",
        "in_progress",
        "submitted",
        "under_review",
        "resolved",
        "verified",
        "closed",
        "rejected",
        "overdue",
        "cancelled",
      ],
      default: "open",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | RESPONSIBLE PERSON
    |--------------------------------------------------------------------------
    */

    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    assignedToName: {
      type: String,
      trim: true,
      default: "",
    },

    assignedToEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    assignedByName: {
      type: String,
      trim: true,
      default: "",
    },

    assignedAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | DATES
    |--------------------------------------------------------------------------
    */

    createdAtAudit: {
      type: Date,
      default: Date.now,
    },

    dueDate: {
      type: Date,
      default: null,
      index: true,
    },

    startedAt: {
      type: Date,
      default: null,
    },

    submittedAt: {
      type: Date,
      default: null,
    },

    resolvedAt: {
      type: Date,
      default: null,
    },

    verifiedAt: {
      type: Date,
      default: null,
    },

    closedAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | RESOLUTION
    |--------------------------------------------------------------------------
    */

    resolution: {
      type: String,
      trim: true,
      default: "",
    },

    resolutionNotes: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | RESOLUTION EVIDENCE
    |--------------------------------------------------------------------------
    */

    resolutionEvidence: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "AuditEvidence",
      },
    ],

    /*
    |--------------------------------------------------------------------------
    | VERIFICATION
    |--------------------------------------------------------------------------
    */

    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    verifiedByName: {
      type: String,
      trim: true,
      default: "",
    },

    verificationNotes: {
      type: String,
      trim: true,
      default: "",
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

    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    rejectedAt: {
      type: Date,
      default: null,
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
    | INTERNAL NOTES
    |--------------------------------------------------------------------------
    */

    internalNotes: {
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

// All corrective actions for an audit
correctiveActionSchema.index({
  audit: 1,
  createdAt: -1,
});

// Restaurant corrective actions
correctiveActionSchema.index({
  restaurant: 1,
  status: 1,
  createdAt: -1,
});

// Assigned user's actions
correctiveActionSchema.index({
  assignedTo: 1,
  status: 1,
  dueDate: 1,
});

// Priority
correctiveActionSchema.index({
  priority: 1,
  status: 1,
});

// Due date
correctiveActionSchema.index({
  dueDate: 1,
  status: 1,
});

// Question-specific actions
correctiveActionSchema.index({
  question: 1,
  createdAt: -1,
});

/*
|--------------------------------------------------------------------------
| AUTOMATIC OVERDUE CHECK
|--------------------------------------------------------------------------
*/

correctiveActionSchema.pre(
  "save",
  function () {
    if (
      this.dueDate &&
      new Date() > this.dueDate &&
      ![
        "resolved",
        "verified",
        "closed",
        "cancelled",
      ].includes(this.status)
    ) {
      this.status = "overdue";
    }

    return;
  }
);

/*
|--------------------------------------------------------------------------
| AUTOMATIC STATUS DATES
|--------------------------------------------------------------------------
*/

correctiveActionSchema.pre(
  "save",
  function () {
    if (
      this.status === "in_progress" &&
      !this.startedAt
    ) {
      this.startedAt = new Date();
    }

    if (
      this.status === "submitted" &&
      !this.submittedAt
    ) {
      this.submittedAt = new Date();
    }

    if (
      this.status === "resolved" &&
      !this.resolvedAt
    ) {
      this.resolvedAt = new Date();
    }

    if (
      this.status === "verified" &&
      !this.verifiedAt
    ) {
      this.verifiedAt = new Date();
    }

    if (
      this.status === "closed" &&
      !this.closedAt
    ) {
      this.closedAt = new Date();
    }

    return;
  }
);

/*
|--------------------------------------------------------------------------
| MODEL
|--------------------------------------------------------------------------
*/

const CorrectiveAction =
  mongoose.models.CorrectiveAction ||
  mongoose.model(
    "CorrectiveAction",
    correctiveActionSchema
  );

export default CorrectiveAction;