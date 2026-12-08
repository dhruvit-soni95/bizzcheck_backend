// ============================================================
// BIZZCHECK - AUDIT MODEL
// backend/src/models/Audit.js
// ============================================================

import mongoose from "mongoose";

// ============================================================
// AUDIT SCHEMA
// ============================================================

const auditSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | AUDIT NUMBER
    |--------------------------------------------------------------------------
    */

    auditNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | AUDIT TITLE
    |--------------------------------------------------------------------------
    */

    title: {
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

    // Original public website request that generated this operational audit.
    auditRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuditRequest",
      default: null,
      index: true,
    },

    source: {
      type: String,
      trim: true,
      default: "admin",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | AUDIT CATEGORY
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
    | AUDIT TYPE
    |--------------------------------------------------------------------------
    */

    auditType: {
      type: String,
      trim: true,
      default: "Restaurant Audit",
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
    | NOTES
    |--------------------------------------------------------------------------
    */

    notes: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | CREATED BY
    |--------------------------------------------------------------------------
    */

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    createdByName: {
      type: String,
      trim: true,
      default: "",
    },

    createdByRole: {
      type: String,
      enum: ["superadmin", "admin"],
      default: "admin",
    },

    /*
    |--------------------------------------------------------------------------
    | ASSIGNED AUDITOR
    |--------------------------------------------------------------------------
    */

    auditor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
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
    | ASSIGNMENT
    |--------------------------------------------------------------------------
    */

    assignedAt: {
      type: Date,
      default: null,
    },

    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    assignmentStartDate: {
      type: Date,
      default: null,
    },

    assignmentDueDate: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | START / DUE DATE
    |--------------------------------------------------------------------------
    */

    startDate: {
      type: Date,
      default: null,
    },

    dueDate: {
      type: Date,
      default: null,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | DURATION
    |--------------------------------------------------------------------------
    */

    durationDays: {
      type: Number,
      min: 1,
      default: 1,
    },

    /*
    |--------------------------------------------------------------------------
    | SCHEDULED DATE
    |--------------------------------------------------------------------------
    */

    scheduledDate: {
      type: Date,
      default: null,
    },

    startedAt: {
      type: Date,
      default: null,
    },

    acceptedAt: {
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

    /*
    |--------------------------------------------------------------------------
    | STATUS
    |--------------------------------------------------------------------------
    */

    status: {
      type: String,
      enum: [
        "draft",
        "pending",
        "assigned",
        "accepted",
        "in_progress",
        "submitted",
        "under_review",
        "approved",
        "rejected",
        "completed",
        "cancelled",
      ],
      default: "draft",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | PROGRESS
    |--------------------------------------------------------------------------
    */

    progress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    completionPercentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    /*
    |--------------------------------------------------------------------------
    | PAYMENT STATUS
    |--------------------------------------------------------------------------
    */

    paymentStatus: {
      type: String,
      enum: [
        "pending",
        "partial",
        "paid",
        "refunded",
        "not_required",
      ],
      default: "pending",
    },

    /*
    |--------------------------------------------------------------------------
    | INVOICE
    |--------------------------------------------------------------------------
    */

    invoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Invoice",
      default: null,
    },

    invoiceNumber: {
      type: String,
      trim: true,
      default: "",
    },

    invoiceGenerated: {
      type: Boolean,
      default: false,
    },

    /*
    |--------------------------------------------------------------------------
    | PRICING
    |--------------------------------------------------------------------------
    */

    basePrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    additionalCharges: {
      type: Number,
      default: 0,
      min: 0,
    },

    discount: {
      type: Number,
      default: 0,
      min: 0,
    },

    tax: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    currency: {
      type: String,
      default: "INR",
      trim: true,
      uppercase: true,
    },

    /*
    |--------------------------------------------------------------------------
    | QUESTIONS / CHECKLIST
    |--------------------------------------------------------------------------
    */

    questions: {
      type: [
        {
          questionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AuditQuestion",
            default: null,
          },

          question: {
            type: String,
            trim: true,
            default: "",
          },

          category: {
            type: String,
            trim: true,
            default: "",
          },

          section: {
            type: String,
            trim: true,
            default: "",
          },

          type: {
            type: String,
            trim: true,
            default: "yes_no",
          },

          required: {
            type: Boolean,
            default: false,
          },

          answer: {
            type: mongoose.Schema.Types.Mixed,
            default: null,
          },

          comment: {
            type: String,
            trim: true,
            default: "",
          },

          score: {
            type: Number,
            default: 0,
          },

          maxScore: {
            type: Number,
            default: 0,
          },

          status: {
            type: String,
            enum: [
              "pending",
              "passed",
              "failed",
              "not_applicable",
            ],
            default: "pending",
          },

          answeredAt: {
            type: Date,
            default: null,
          },
        },
      ],

      default: [],
    },

    /*
    |--------------------------------------------------------------------------
    | AUDIT SCORE
    |--------------------------------------------------------------------------
    */

    totalQuestions: {
      type: Number,
      default: 0,
      min: 0,
    },

    answeredQuestions: {
      type: Number,
      default: 0,
      min: 0,
    },

    passedQuestions: {
      type: Number,
      default: 0,
      min: 0,
    },

    failedQuestions: {
      type: Number,
      default: 0,
      min: 0,
    },

    notApplicableQuestions: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalScore: {
      type: Number,
      default: 0,
      min: 0,
    },

    score: {
      type: Number,
      default: 0,
      min: 0,
    },

    maximumScore: {
      type: Number,
      default: 0,
      min: 0,
    },

    percentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    /*
    |--------------------------------------------------------------------------
    | RESULT
    |--------------------------------------------------------------------------
    */

    result: {
      type: String,
      enum: [
        "pending",
        "pass",
        "fail",
        "conditional",
      ],
      default: "pending",
    },

    resultNotes: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | EVIDENCE
    |--------------------------------------------------------------------------
    */

    evidence: {
      type: [
        {
          title: {
            type: String,
            trim: true,
            default: "",
          },

          description: {
            type: String,
            trim: true,
            default: "",
          },

          type: {
            type: String,
            enum: [
              "image",
              "video",
              "document",
              "other",
            ],
            default: "image",
          },

          url: {
            type: String,
            trim: true,
            default: "",
          },

          publicId: {
            type: String,
            trim: true,
            default: "",
          },

          questionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AuditQuestion",
            default: null,
          },

          uploadedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
          },

          uploadedAt: {
            type: Date,
            default: Date.now,
          },
        },
      ],

      default: [],
    },

    /*
    |--------------------------------------------------------------------------
    | CORRECTIVE ACTIONS
    |--------------------------------------------------------------------------
    */

    correctiveActions: {
      type: [
        {
          title: {
            type: String,
            required: true,
            trim: true,
          },

          description: {
            type: String,
            trim: true,
            default: "",
          },

          priority: {
            type: String,
            enum: [
              "low",
              "medium",
              "high",
              "critical",
            ],
            default: "medium",
          },

          assignedTo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
          },

          assignedToName: {
            type: String,
            trim: true,
            default: "",
          },

          dueDate: {
            type: Date,
            default: null,
          },

          status: {
            type: String,
            enum: [
              "open",
              "in_progress",
              "resolved",
              "verified",
              "closed",
            ],
            default: "open",
          },

          resolution: {
            type: String,
            trim: true,
            default: "",
          },

          resolvedAt: {
            type: Date,
            default: null,
          },

          verifiedAt: {
            type: Date,
            default: null,
          },

          createdAt: {
            type: Date,
            default: Date.now,
          },
        },
      ],

      default: [],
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
    | REVIEW
    |--------------------------------------------------------------------------
    */

    reviewNotes: {
      type: String,
      trim: true,
      default: "",
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | REPORT
    |--------------------------------------------------------------------------
    */

    report: {
      generated: {
        type: Boolean,
        default: false,
      },

      generatedAt: {
        type: Date,
        default: null,
      },

      fileUrl: {
        type: String,
        trim: true,
        default: "",
      },

      publicId: {
        type: String,
        trim: true,
        default: "",
      },
    },

    reportGenerated: {
      type: Boolean,
      default: false,
    },

    /*
    |--------------------------------------------------------------------------
    | CERTIFICATE
    |--------------------------------------------------------------------------
    */

    certificate: {
      generated: {
        type: Boolean,
        default: false,
      },

      certificateNumber: {
        type: String,
        trim: true,
        default: "",
      },

      generatedAt: {
        type: Date,
        default: null,
      },

      issuedAt: {
        type: Date,
        default: null,
      },

      validUntil: {
        type: Date,
        default: null,
      },

      fileUrl: {
        type: String,
        trim: true,
        default: "",
      },

      publicId: {
        type: String,
        trim: true,
        default: "",
      },
    },

    certificateGenerated: {
      type: Boolean,
      default: false,
    },

    /*
    |--------------------------------------------------------------------------
    | REJECTION / CANCELLATION
    |--------------------------------------------------------------------------
    */

    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },

    cancellationReason: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | METADATA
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

// ============================================================
// INDEXES
// ============================================================

auditSchema.index({
  restaurant: 1,
  createdAt: -1,
});

auditSchema.index({
  auditor: 1,
  status: 1,
  createdAt: -1,
});

auditSchema.index({
  status: 1,
  createdAt: -1,
});

auditSchema.index({
  category: 1,
  createdAt: -1,
});

auditSchema.index({
  scheduledDate: 1,
});

auditSchema.index({
  startDate: 1,
});

auditSchema.index({
  dueDate: 1,
});

auditSchema.index({
  assignmentDueDate: 1,
});

auditSchema.index({
  result: 1,
});

auditSchema.index({
  paymentStatus: 1,
});

// ============================================================
// HELPER - CALCULATE PROGRESS
// ============================================================

function calculateProgress(audit) {
  const total =
    Number(
      audit.totalQuestions
    ) || 0;

  const answered =
    Number(
      audit.answeredQuestions
    ) || 0;

  if (total <= 0) {
    return 0;
  }

  return Math.min(
    100,
    Math.max(
      0,
      Number(
        (
          (answered / total) *
          100
        ).toFixed(2)
      )
    )
  );
}

// ============================================================
// PRE-SAVE MIDDLEWARE
//
// IMPORTANT:
// Do NOT use `next()` here.
// This version uses async/promise middleware because your
// installed Mongoose version is executing the hook without
// a callback argument.
// ============================================================

auditSchema.pre(
  "save",
  async function () {
    // ----------------------------------------------------------
    // QUESTIONS / SCORE
    // ----------------------------------------------------------

    if (
      Array.isArray(
        this.questions
      )
    ) {
      this.totalQuestions =
        this.questions.length;

      this.answeredQuestions =
        this.questions.filter(
          (question) =>
            question.answer !==
              null &&
            question.answer !==
              undefined &&
            question.answer !==
              ""
        ).length;

      this.passedQuestions =
        this.questions.filter(
          (question) =>
            question.status ===
            "passed"
        ).length;

      this.failedQuestions =
        this.questions.filter(
          (question) =>
            question.status ===
            "failed"
        ).length;

      this.notApplicableQuestions =
        this.questions.filter(
          (question) =>
            question.status ===
            "not_applicable"
        ).length;

      this.totalScore =
        this.questions.reduce(
          (
            total,
            question
          ) =>
            total +
            (
              Number(
                question.score
              ) || 0
            ),
          0
        );

      this.maximumScore =
        this.questions.reduce(
          (
            total,
            question
          ) =>
            total +
            (
              Number(
                question.maxScore
              ) || 0
            ),
          0
        );

      // --------------------------------------------------------
      // SCORE
      // --------------------------------------------------------

      this.score =
        this.totalScore;

      // --------------------------------------------------------
      // PERCENTAGE
      // --------------------------------------------------------

      if (
        this.maximumScore >
        0
      ) {
        this.percentage =
          Number(
            (
              (
                this.totalScore /
                this.maximumScore
              ) *
              100
            ).toFixed(2)
          );
      } else {
        this.percentage =
          0;
      }

      // --------------------------------------------------------
      // PROGRESS
      // --------------------------------------------------------

      const calculatedProgress =
        calculateProgress(
          this
        );

      this.progress =
        calculatedProgress;

      this.completionPercentage =
        calculatedProgress;
    }

    // ----------------------------------------------------------
    // SYNCHRONIZE START DATES
    // ----------------------------------------------------------

    if (
      this.startDate &&
      !this.assignmentStartDate
    ) {
      this.assignmentStartDate =
        this.startDate;
    }

    if (
      this.assignmentStartDate &&
      !this.startDate
    ) {
      this.startDate =
        this.assignmentStartDate;
    }

    // ----------------------------------------------------------
    // SYNCHRONIZE DUE DATES
    // ----------------------------------------------------------

    if (
      this.dueDate &&
      !this.assignmentDueDate
    ) {
      this.assignmentDueDate =
        this.dueDate;
    }

    if (
      this.assignmentDueDate &&
      !this.dueDate
    ) {
      this.dueDate =
        this.assignmentDueDate;
    }

    // ----------------------------------------------------------
    // CALCULATE DUE DATE
    //
    // Only calculate when a start date exists and due date
    // hasn't already been explicitly provided.
    // ----------------------------------------------------------

    if (
      this.startDate &&
      this.durationDays &&
      !this.dueDate
    ) {
      const calculatedDueDate =
        new Date(
          this.startDate
        );

      calculatedDueDate.setDate(
        calculatedDueDate.getDate() +
          Number(
            this.durationDays
          )
      );

      this.dueDate =
        calculatedDueDate;

      this.assignmentDueDate =
        calculatedDueDate;
    }

    // ----------------------------------------------------------
    // REPORT FLAG
    // ----------------------------------------------------------

    if (
      this.report &&
      this.report.generated ===
        true
    ) {
      this.reportGenerated =
        true;
    }

    if (
      this.reportGenerated ===
        true &&
      this.report
    ) {
      this.report.generated =
        true;

      if (
        !this.report.generatedAt
      ) {
        this.report.generatedAt =
          new Date();
      }
    }

    // ----------------------------------------------------------
    // CERTIFICATE FLAG
    // ----------------------------------------------------------

    if (
      this.certificate &&
      this.certificate.generated ===
        true
    ) {
      this.certificateGenerated =
        true;
    }

    if (
      this.certificateGenerated ===
        true &&
      this.certificate
    ) {
      this.certificate.generated =
        true;

      if (
        !this.certificate.generatedAt
      ) {
        this.certificate.generatedAt =
          new Date();
      }
    }

    // ----------------------------------------------------------
    // INVOICE GENERATED
    // ----------------------------------------------------------

    if (this.invoice) {
      this.invoiceGenerated =
        true;
    }

    // ----------------------------------------------------------
    // STATUS TIMESTAMPS
    // ----------------------------------------------------------

    if (
      this.status ===
        "accepted" &&
      !this.acceptedAt
    ) {
      this.acceptedAt =
        new Date();
    }

    if (
      this.status ===
        "in_progress" &&
      !this.startedAt
    ) {
      this.startedAt =
        new Date();
    }

    if (
      this.status ===
        "submitted" &&
      !this.submittedAt
    ) {
      this.submittedAt =
        new Date();
    }

    if (
      this.status ===
        "completed" &&
      !this.completedAt
    ) {
      this.completedAt =
        new Date();
    }

    // ----------------------------------------------------------
    // IMPORTANT:
    // No `next()` here.
    // Returning from this async function tells Mongoose
    // the middleware completed successfully.
    // ----------------------------------------------------------
  }
);

// ============================================================
// VIRTUAL - AUDIT PROGRESS
// ============================================================

auditSchema.virtual(
  "auditProgress"
).get(function () {
  if (
    typeof this.progress ===
    "number"
  ) {
    return this.progress;
  }

  return calculateProgress(
    this
  );
});

// ============================================================
// VIRTUAL - CALCULATED DUE DATE
// ============================================================

auditSchema.virtual(
  "calculatedDueDate"
).get(
  function () {
    if (this.dueDate) {
      return this.dueDate;
    }

    if (
      this.startDate &&
      this.durationDays
    ) {
      const date =
        new Date(
          this.startDate
        );

      date.setDate(
        date.getDate() +
          Number(
            this.durationDays
          )
      );

      return date;
    }

    return null;
  }
);

// ============================================================
// JSON SETTINGS
// ============================================================

auditSchema.set(
  "toJSON",
  {
    virtuals: true,
  }
);

// ============================================================
// OBJECT SETTINGS
// ============================================================

auditSchema.set(
  "toObject",
  {
    virtuals: true,
  }
);

// ============================================================
// MODEL
// ============================================================

const Audit =
  mongoose.models.Audit ||
  mongoose.model(
    "Audit",
    auditSchema
  );

export default Audit;




























// // ============================================================
// // BIZZCHECK - AUDIT MODEL
// // backend/src/models/Audit.js
// // ============================================================

// import mongoose from "mongoose";

// // ============================================================
// // AUDIT SCHEMA
// // ============================================================

// const auditSchema = new mongoose.Schema(
//   {
//     /*
//     |--------------------------------------------------------------------------
//     | AUDIT NUMBER
//     |--------------------------------------------------------------------------
//     */

//     auditNumber: {
//       type: String,
//       required: true,
//       unique: true,
//       trim: true,
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | AUDIT TITLE
//     |--------------------------------------------------------------------------
//     */

//     title: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | RESTAURANT
//     |--------------------------------------------------------------------------
//     */

//     restaurant: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "Restaurant",
//       required: true,
//       index: true,
//     },

//     restaurantName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | AUDIT CATEGORY
//     |--------------------------------------------------------------------------
//     */

//     category: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "AuditCategory",
//       default: null,
//       index: true,
//     },

//     categoryName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | AUDIT TYPE
//     |--------------------------------------------------------------------------
//     */

//     auditType: {
//       type: String,
//       trim: true,
//       default: "Restaurant Audit",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | DESCRIPTION
//     |--------------------------------------------------------------------------
//     */

//     description: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | NOTES
//     |--------------------------------------------------------------------------
//     */

//     notes: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | CREATED BY
//     |--------------------------------------------------------------------------
//     */

//     createdBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       required: true,
//       index: true,
//     },

//     createdByName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     createdByRole: {
//       type: String,
//       enum: ["superadmin", "admin"],
//       default: "admin",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | ASSIGNED AUDITOR
//     |--------------------------------------------------------------------------
//     */

//     auditor: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//       index: true,
//     },

//     auditorName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     auditorEmail: {
//       type: String,
//       trim: true,
//       lowercase: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | ASSIGNMENT
//     |--------------------------------------------------------------------------
//     */

//     assignedAt: {
//       type: Date,
//       default: null,
//     },

//     assignedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     assignmentStartDate: {
//       type: Date,
//       default: null,
//     },

//     assignmentDueDate: {
//       type: Date,
//       default: null,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | START / DUE DATE
//     |--------------------------------------------------------------------------
//     */

//     startDate: {
//       type: Date,
//       default: null,
//     },

//     dueDate: {
//       type: Date,
//       default: null,
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | DURATION
//     |--------------------------------------------------------------------------
//     */

//     durationDays: {
//       type: Number,
//       min: 1,
//       default: 1,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | SCHEDULED DATE
//     |--------------------------------------------------------------------------
//     */

//     scheduledDate: {
//       type: Date,
//       default: null,
//     },

//     startedAt: {
//       type: Date,
//       default: null,
//     },

//     acceptedAt: {
//       type: Date,
//       default: null,
//     },

//     submittedAt: {
//       type: Date,
//       default: null,
//     },

//     completedAt: {
//       type: Date,
//       default: null,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | STATUS
//     |--------------------------------------------------------------------------
//     */

//     status: {
//       type: String,
//       enum: [
//         "draft",
//         "pending",
//         "assigned",
//         "accepted",
//         "in_progress",
//         "submitted",
//         "under_review",
//         "approved",
//         "rejected",
//         "completed",
//         "cancelled",
//       ],
//       default: "draft",
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | PROGRESS
//     |--------------------------------------------------------------------------
//     */

//     progress: {
//       type: Number,
//       min: 0,
//       max: 100,
//       default: 0,
//     },

//     completionPercentage: {
//       type: Number,
//       min: 0,
//       max: 100,
//       default: 0,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | PAYMENT STATUS
//     |--------------------------------------------------------------------------
//     */

//     paymentStatus: {
//       type: String,
//       enum: [
//         "pending",
//         "partial",
//         "paid",
//         "refunded",
//         "not_required",
//       ],
//       default: "pending",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | INVOICE
//     |--------------------------------------------------------------------------
//     */

//     invoice: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "Invoice",
//       default: null,
//     },

//     invoiceNumber: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     invoiceGenerated: {
//       type: Boolean,
//       default: false,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | PRICING
//     |--------------------------------------------------------------------------
//     */

//     basePrice: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     additionalCharges: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     discount: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     tax: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     totalAmount: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     currency: {
//       type: String,
//       default: "INR",
//       trim: true,
//       uppercase: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | QUESTIONS / CHECKLIST
//     |--------------------------------------------------------------------------
//     */

//     questions: {
//       type: [
//         {
//           questionId: {
//             type: mongoose.Schema.Types.ObjectId,
//             ref: "AuditQuestion",
//             default: null,
//           },

//           question: {
//             type: String,
//             trim: true,
//             default: "",
//           },

//           category: {
//             type: String,
//             trim: true,
//             default: "",
//           },

//           section: {
//             type: String,
//             trim: true,
//             default: "",
//           },

//           type: {
//             type: String,
//             trim: true,
//             default: "yes_no",
//           },

//           required: {
//             type: Boolean,
//             default: false,
//           },

//           answer: {
//             type: mongoose.Schema.Types.Mixed,
//             default: null,
//           },

//           comment: {
//             type: String,
//             trim: true,
//             default: "",
//           },

//           score: {
//             type: Number,
//             default: 0,
//           },

//           maxScore: {
//             type: Number,
//             default: 0,
//           },

//           status: {
//             type: String,
//             enum: [
//               "pending",
//               "passed",
//               "failed",
//               "not_applicable",
//             ],
//             default: "pending",
//           },

//           answeredAt: {
//             type: Date,
//             default: null,
//           },
//         },
//       ],

//       default: [],
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | AUDIT SCORE
//     |--------------------------------------------------------------------------
//     */

//     totalQuestions: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     answeredQuestions: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     passedQuestions: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     failedQuestions: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     notApplicableQuestions: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     totalScore: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     score: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     maximumScore: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     percentage: {
//       type: Number,
//       default: 0,
//       min: 0,
//       max: 100,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | RESULT
//     |--------------------------------------------------------------------------
//     */

//     result: {
//       type: String,
//       enum: [
//         "pending",
//         "pass",
//         "fail",
//         "conditional",
//       ],
//       default: "pending",
//     },

//     resultNotes: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | EVIDENCE
//     |--------------------------------------------------------------------------
//     */

//     evidence: {
//       type: [
//         {
//           title: {
//             type: String,
//             trim: true,
//             default: "",
//           },

//           description: {
//             type: String,
//             trim: true,
//             default: "",
//           },

//           type: {
//             type: String,
//             enum: [
//               "image",
//               "video",
//               "document",
//               "other",
//             ],
//             default: "image",
//           },

//           url: {
//             type: String,
//             trim: true,
//             default: "",
//           },

//           publicId: {
//             type: String,
//             trim: true,
//             default: "",
//           },

//           questionId: {
//             type: mongoose.Schema.Types.ObjectId,
//             ref: "AuditQuestion",
//             default: null,
//           },

//           uploadedBy: {
//             type: mongoose.Schema.Types.ObjectId,
//             ref: "User",
//             default: null,
//           },

//           uploadedAt: {
//             type: Date,
//             default: Date.now,
//           },
//         },
//       ],

//       default: [],
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | CORRECTIVE ACTIONS
//     |--------------------------------------------------------------------------
//     */

//     correctiveActions: {
//       type: [
//         {
//           title: {
//             type: String,
//             required: true,
//             trim: true,
//           },

//           description: {
//             type: String,
//             trim: true,
//             default: "",
//           },

//           priority: {
//             type: String,
//             enum: [
//               "low",
//               "medium",
//               "high",
//               "critical",
//             ],
//             default: "medium",
//           },

//           assignedTo: {
//             type: mongoose.Schema.Types.ObjectId,
//             ref: "User",
//             default: null,
//           },

//           assignedToName: {
//             type: String,
//             trim: true,
//             default: "",
//           },

//           dueDate: {
//             type: Date,
//             default: null,
//           },

//           status: {
//             type: String,
//             enum: [
//               "open",
//               "in_progress",
//               "resolved",
//               "verified",
//               "closed",
//             ],
//             default: "open",
//           },

//           resolution: {
//             type: String,
//             trim: true,
//             default: "",
//           },

//           resolvedAt: {
//             type: Date,
//             default: null,
//           },

//           verifiedAt: {
//             type: Date,
//             default: null,
//           },

//           createdAt: {
//             type: Date,
//             default: Date.now,
//           },
//         },
//       ],

//       default: [],
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | AUDITOR NOTES
//     |--------------------------------------------------------------------------
//     */

//     auditorNotes: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | REVIEW
//     |--------------------------------------------------------------------------
//     */

//     reviewNotes: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     reviewedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     reviewedAt: {
//       type: Date,
//       default: null,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | REPORT
//     |--------------------------------------------------------------------------
//     */

//     report: {
//       generated: {
//         type: Boolean,
//         default: false,
//       },

//       generatedAt: {
//         type: Date,
//         default: null,
//       },

//       fileUrl: {
//         type: String,
//         trim: true,
//         default: "",
//       },

//       publicId: {
//         type: String,
//         trim: true,
//         default: "",
//       },
//     },

//     reportGenerated: {
//       type: Boolean,
//       default: false,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | CERTIFICATE
//     |--------------------------------------------------------------------------
//     */

//     certificate: {
//       generated: {
//         type: Boolean,
//         default: false,
//       },

//       certificateNumber: {
//         type: String,
//         trim: true,
//         default: "",
//       },

//       generatedAt: {
//         type: Date,
//         default: null,
//       },

//       issuedAt: {
//         type: Date,
//         default: null,
//       },

//       validUntil: {
//         type: Date,
//         default: null,
//       },

//       fileUrl: {
//         type: String,
//         trim: true,
//         default: "",
//       },

//       publicId: {
//         type: String,
//         trim: true,
//         default: "",
//       },
//     },

//     certificateGenerated: {
//       type: Boolean,
//       default: false,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | REJECTION / CANCELLATION
//     |--------------------------------------------------------------------------
//     */

//     rejectionReason: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cancellationReason: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | METADATA
//     |--------------------------------------------------------------------------
//     */

//     metadata: {
//       type: mongoose.Schema.Types.Mixed,
//       default: {},
//     },
//   },

//   {
//     timestamps: true,
//   }
// );

// // ============================================================
// // INDEXES
// // ============================================================

// auditSchema.index({
//   restaurant: 1,
//   createdAt: -1,
// });

// auditSchema.index({
//   auditor: 1,
//   status: 1,
//   createdAt: -1,
// });

// auditSchema.index({
//   status: 1,
//   createdAt: -1,
// });

// auditSchema.index({
//   category: 1,
//   createdAt: -1,
// });

// auditSchema.index({
//   scheduledDate: 1,
// });

// auditSchema.index({
//   startDate: 1,
// });

// auditSchema.index({
//   dueDate: 1,
// });

// auditSchema.index({
//   assignmentDueDate: 1,
// });

// auditSchema.index({
//   result: 1,
// });

// auditSchema.index({
//   paymentStatus: 1,
// });

// // ============================================================
// // HELPER - CALCULATE PROGRESS
// // ============================================================

// function calculateProgress(audit) {
//   const total =
//     Number(
//       audit.totalQuestions
//     ) || 0;

//   const answered =
//     Number(
//       audit.answeredQuestions
//     ) || 0;

//   if (total <= 0) {
//     return 0;
//   }

//   return Math.min(
//     100,
//     Math.max(
//       0,
//       Number(
//         (
//           (answered / total) *
//           100
//         ).toFixed(2)
//       )
//     )
//   );
// }

// // ============================================================
// // PRE-SAVE MIDDLEWARE
// //
// // IMPORTANT:
// // Do NOT use `next()` here.
// // This version uses async/promise middleware because your
// // installed Mongoose version is executing the hook without
// // a callback argument.
// // ============================================================

// auditSchema.pre(
//   "save",
//   async function () {
//     // ----------------------------------------------------------
//     // QUESTIONS / SCORE
//     // ----------------------------------------------------------

//     if (
//       Array.isArray(
//         this.questions
//       )
//     ) {
//       this.totalQuestions =
//         this.questions.length;

//       this.answeredQuestions =
//         this.questions.filter(
//           (question) =>
//             question.answer !==
//               null &&
//             question.answer !==
//               undefined &&
//             question.answer !==
//               ""
//         ).length;

//       this.passedQuestions =
//         this.questions.filter(
//           (question) =>
//             question.status ===
//             "passed"
//         ).length;

//       this.failedQuestions =
//         this.questions.filter(
//           (question) =>
//             question.status ===
//             "failed"
//         ).length;

//       this.notApplicableQuestions =
//         this.questions.filter(
//           (question) =>
//             question.status ===
//             "not_applicable"
//         ).length;

//       this.totalScore =
//         this.questions.reduce(
//           (
//             total,
//             question
//           ) =>
//             total +
//             (
//               Number(
//                 question.score
//               ) || 0
//             ),
//           0
//         );

//       this.maximumScore =
//         this.questions.reduce(
//           (
//             total,
//             question
//           ) =>
//             total +
//             (
//               Number(
//                 question.maxScore
//               ) || 0
//             ),
//           0
//         );

//       // --------------------------------------------------------
//       // SCORE
//       // --------------------------------------------------------

//       this.score =
//         this.totalScore;

//       // --------------------------------------------------------
//       // PERCENTAGE
//       // --------------------------------------------------------

//       if (
//         this.maximumScore >
//         0
//       ) {
//         this.percentage =
//           Number(
//             (
//               (
//                 this.totalScore /
//                 this.maximumScore
//               ) *
//               100
//             ).toFixed(2)
//           );
//       } else {
//         this.percentage =
//           0;
//       }

//       // --------------------------------------------------------
//       // PROGRESS
//       // --------------------------------------------------------

//       const calculatedProgress =
//         calculateProgress(
//           this
//         );

//       this.progress =
//         calculatedProgress;

//       this.completionPercentage =
//         calculatedProgress;
//     }

//     // ----------------------------------------------------------
//     // SYNCHRONIZE START DATES
//     // ----------------------------------------------------------

//     if (
//       this.startDate &&
//       !this.assignmentStartDate
//     ) {
//       this.assignmentStartDate =
//         this.startDate;
//     }

//     if (
//       this.assignmentStartDate &&
//       !this.startDate
//     ) {
//       this.startDate =
//         this.assignmentStartDate;
//     }

//     // ----------------------------------------------------------
//     // SYNCHRONIZE DUE DATES
//     // ----------------------------------------------------------

//     if (
//       this.dueDate &&
//       !this.assignmentDueDate
//     ) {
//       this.assignmentDueDate =
//         this.dueDate;
//     }

//     if (
//       this.assignmentDueDate &&
//       !this.dueDate
//     ) {
//       this.dueDate =
//         this.assignmentDueDate;
//     }

//     // ----------------------------------------------------------
//     // CALCULATE DUE DATE
//     //
//     // Only calculate when a start date exists and due date
//     // hasn't already been explicitly provided.
//     // ----------------------------------------------------------

//     if (
//       this.startDate &&
//       this.durationDays &&
//       !this.dueDate
//     ) {
//       const calculatedDueDate =
//         new Date(
//           this.startDate
//         );

//       calculatedDueDate.setDate(
//         calculatedDueDate.getDate() +
//           Number(
//             this.durationDays
//           )
//       );

//       this.dueDate =
//         calculatedDueDate;

//       this.assignmentDueDate =
//         calculatedDueDate;
//     }

//     // ----------------------------------------------------------
//     // REPORT FLAG
//     // ----------------------------------------------------------

//     if (
//       this.report &&
//       this.report.generated ===
//         true
//     ) {
//       this.reportGenerated =
//         true;
//     }

//     if (
//       this.reportGenerated ===
//         true &&
//       this.report
//     ) {
//       this.report.generated =
//         true;

//       if (
//         !this.report.generatedAt
//       ) {
//         this.report.generatedAt =
//           new Date();
//       }
//     }

//     // ----------------------------------------------------------
//     // CERTIFICATE FLAG
//     // ----------------------------------------------------------

//     if (
//       this.certificate &&
//       this.certificate.generated ===
//         true
//     ) {
//       this.certificateGenerated =
//         true;
//     }

//     if (
//       this.certificateGenerated ===
//         true &&
//       this.certificate
//     ) {
//       this.certificate.generated =
//         true;

//       if (
//         !this.certificate.generatedAt
//       ) {
//         this.certificate.generatedAt =
//           new Date();
//       }
//     }

//     // ----------------------------------------------------------
//     // INVOICE GENERATED
//     // ----------------------------------------------------------

//     if (this.invoice) {
//       this.invoiceGenerated =
//         true;
//     }

//     // ----------------------------------------------------------
//     // STATUS TIMESTAMPS
//     // ----------------------------------------------------------

//     if (
//       this.status ===
//         "accepted" &&
//       !this.acceptedAt
//     ) {
//       this.acceptedAt =
//         new Date();
//     }

//     if (
//       this.status ===
//         "in_progress" &&
//       !this.startedAt
//     ) {
//       this.startedAt =
//         new Date();
//     }

//     if (
//       this.status ===
//         "submitted" &&
//       !this.submittedAt
//     ) {
//       this.submittedAt =
//         new Date();
//     }

//     if (
//       this.status ===
//         "completed" &&
//       !this.completedAt
//     ) {
//       this.completedAt =
//         new Date();
//     }

//     // ----------------------------------------------------------
//     // IMPORTANT:
//     // No `next()` here.
//     // Returning from this async function tells Mongoose
//     // the middleware completed successfully.
//     // ----------------------------------------------------------
//   }
// );

// // ============================================================
// // VIRTUAL - AUDIT PROGRESS
// // ============================================================

// auditSchema.virtual(
//   "auditProgress"
// ).get(function () {
//   if (
//     typeof this.progress ===
//     "number"
//   ) {
//     return this.progress;
//   }

//   return calculateProgress(
//     this
//   );
// });

// // ============================================================
// // VIRTUAL - CALCULATED DUE DATE
// // ============================================================

// auditSchema.virtual(
//   "calculatedDueDate"
// ).get(
//   function () {
//     if (this.dueDate) {
//       return this.dueDate;
//     }

//     if (
//       this.startDate &&
//       this.durationDays
//     ) {
//       const date =
//         new Date(
//           this.startDate
//         );

//       date.setDate(
//         date.getDate() +
//           Number(
//             this.durationDays
//           )
//       );

//       return date;
//     }

//     return null;
//   }
// );

// // ============================================================
// // JSON SETTINGS
// // ============================================================

// auditSchema.set(
//   "toJSON",
//   {
//     virtuals: true,
//   }
// );

// // ============================================================
// // OBJECT SETTINGS
// // ============================================================

// auditSchema.set(
//   "toObject",
//   {
//     virtuals: true,
//   }
// );

// // ============================================================
// // MODEL
// // ============================================================

// const Audit =
//   mongoose.models.Audit ||
//   mongoose.model(
//     "Audit",
//     auditSchema
//   );

// export default Audit;
