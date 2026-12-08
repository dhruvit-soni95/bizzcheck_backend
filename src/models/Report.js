import mongoose from "mongoose";

const reportSchema = new mongoose.Schema(
  {
    // ============================================================
    // REPORT IDENTIFICATION
    // ============================================================
    reportNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    reportTitle: {
      type: String,
      default: "Restaurant Audit Report",
      trim: true,
    },

    reportType: {
      type: String,
      enum: [
        "audit",
        "summary",
        "detailed",
        "compliance",
        "follow_up",
        "corrective_action",
        "certificate",
        "other",
      ],
      default: "audit",
      index: true,
    },

    version: {
      type: Number,
      default: 1,
      min: 1,
    },

    isLatestVersion: {
      type: Boolean,
      default: true,
      index: true,
    },

    previousReport: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Report",
    },

    // ============================================================
    // AUDIT
    // ============================================================
    audit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Audit",
      required: true,
      index: true,
    },

    auditNumber: {
      type: String,
      required: true,
      trim: true,
    },

    auditType: {
      type: String,
      trim: true,
    },

    // ============================================================
    // RESTAURANT
    // ============================================================
    restaurant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true,
      index: true,
    },

    restaurantName: {
      type: String,
      required: true,
      trim: true,
    },

    restaurantAddress: {
      type: String,
      trim: true,
    },

    restaurantPhone: {
      type: String,
      trim: true,
    },

    restaurantEmail: {
      type: String,
      trim: true,
      lowercase: true,
    },

    // ============================================================
    // AUDIT CATEGORY
    // ============================================================
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuditCategory",
      index: true,
    },

    categoryName: {
      type: String,
      trim: true,
    },

    // ============================================================
    // PEOPLE
    // ============================================================
    auditor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    auditorName: {
      type: String,
      trim: true,
    },

    auditorEmail: {
      type: String,
      trim: true,
      lowercase: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    createdByName: {
      type: String,
      trim: true,
    },

    createdByRole: {
      type: String,
      enum: [
        "superadmin",
        "admin",
        "auditor",
      ],
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    reviewedByName: {
      type: String,
      trim: true,
    },

    reviewedAt: {
      type: Date,
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    approvedByName: {
      type: String,
      trim: true,
    },

    approvedAt: {
      type: Date,
    },

    // ============================================================
    // AUDIT DATES
    // ============================================================
    scheduledDate: {
      type: Date,
    },

    auditStartDate: {
      type: Date,
    },

    auditEndDate: {
      type: Date,
    },

    reportGeneratedAt: {
      type: Date,
      default: Date.now,
    },

    // ============================================================
    // REPORT STATUS
    // ============================================================
    status: {
      type: String,
      enum: [
        "draft",
        "generating",
        "generated",
        "under_review",
        "revision_required",
        "approved",
        "published",
        "archived",
        "cancelled",
      ],
      default: "draft",
      index: true,
    },

    // ============================================================
    // OVERALL RESULT
    // ============================================================
    result: {
      type: String,
      enum: [
        "pending",
        "pass",
        "fail",
        "conditional",
      ],
      default: "pending",
      index: true,
    },

    resultTitle: {
      type: String,
      trim: true,
    },

    resultSummary: {
      type: String,
      trim: true,
    },

    // ============================================================
    // SCORE
    // ============================================================
    scoring: {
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

      passingPercentage: {
        type: Number,
        default: 70,
        min: 0,
        max: 100,
      },
    },

    // ============================================================
    // CATEGORY SCORES
    // ============================================================
    categoryScores: [
      {
        category: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "AuditCategory",
        },

        categoryName: {
          type: String,
          trim: true,
        },

        totalQuestions: {
          type: Number,
          default: 0,
        },

        answeredQuestions: {
          type: Number,
          default: 0,
        },

        passedQuestions: {
          type: Number,
          default: 0,
        },

        failedQuestions: {
          type: Number,
          default: 0,
        },

        totalScore: {
          type: Number,
          default: 0,
        },

        maximumScore: {
          type: Number,
          default: 0,
        },

        percentage: {
          type: Number,
          default: 0,
        },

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

        order: {
          type: Number,
          default: 0,
        },
      },
    ],

    // ============================================================
    // FINDINGS
    // ============================================================
    findings: [
      {
        findingNumber: {
          type: Number,
          default: 0,
        },

        question: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "AuditQuestion",
        },

        questionNumber: {
          type: String,
          trim: true,
        },

        category: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "AuditCategory",
        },

        categoryName: {
          type: String,
          trim: true,
        },

        title: {
          type: String,
          required: true,
          trim: true,
        },

        description: {
          type: String,
          trim: true,
        },

        type: {
          type: String,
          enum: [
            "observation",
            "non_conformity",
            "major_non_conformity",
            "minor_non_conformity",
            "positive",
            "critical",
            "recommendation",
            "other",
          ],
          default: "observation",
        },

        severity: {
          type: String,
          enum: [
            "low",
            "medium",
            "high",
            "critical",
          ],
          default: "medium",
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

        evidence: [
          {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AuditEvidence",
          },
        ],

        correctiveAction: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "CorrectiveAction",
        },

        auditorComment: {
          type: String,
          trim: true,
        },

        recommendation: {
          type: String,
          trim: true,
        },

        order: {
          type: Number,
          default: 0,
        },
      },
    ],

    // ============================================================
    // POSITIVE OBSERVATIONS
    // ============================================================
    positiveObservations: [
      {
        title: {
          type: String,
          trim: true,
        },

        description: {
          type: String,
          trim: true,
        },

        category: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "AuditCategory",
        },

        categoryName: {
          type: String,
          trim: true,
        },

        order: {
          type: Number,
          default: 0,
        },
      },
    ],

    // ============================================================
    // RECOMMENDATIONS
    // ============================================================
    recommendations: [
      {
        title: {
          type: String,
          trim: true,
        },

        description: {
          type: String,
          trim: true,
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

        category: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "AuditCategory",
        },

        categoryName: {
          type: String,
          trim: true,
        },

        order: {
          type: Number,
          default: 0,
        },
      },
    ],

    // ============================================================
    // CORRECTIVE ACTION SUMMARY
    // ============================================================
    correctiveActions: [
      {
        action: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "CorrectiveAction",
        },

        actionNumber: {
          type: String,
          trim: true,
        },

        title: {
          type: String,
          trim: true,
        },

        priority: {
          type: String,
          enum: [
            "low",
            "medium",
            "high",
            "critical",
          ],
        },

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
        },

        dueDate: {
          type: Date,
        },

        assignedTo: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },

        assignedToName: {
          type: String,
          trim: true,
        },
      },
    ],

    // ============================================================
    // EVIDENCE SUMMARY
    // ============================================================
    evidenceSummary: {
      totalEvidence: {
        type: Number,
        default: 0,
      },

      images: {
        type: Number,
        default: 0,
      },

      videos: {
        type: Number,
        default: 0,
      },

      documents: {
        type: Number,
        default: 0,
      },

      other: {
        type: Number,
        default: 0,
      },

      verified: {
        type: Number,
        default: 0,
      },

      rejected: {
        type: Number,
        default: 0,
      },
    },

    evidence: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "AuditEvidence",
      },
    ],

    // ============================================================
    // EXECUTIVE SUMMARY
    // ============================================================
    executiveSummary: {
      type: String,
      trim: true,
    },

    keyStrengths: [
      {
        type: String,
        trim: true,
      },
    ],

    keyIssues: [
      {
        type: String,
        trim: true,
      },
    ],

    keyRecommendations: [
      {
        type: String,
        trim: true,
      },
    ],

    // ============================================================
    // REPORT SECTIONS
    // ============================================================
    sections: [
      {
        title: {
          type: String,
          required: true,
          trim: true,
        },

        sectionKey: {
          type: String,
          trim: true,
        },

        content: {
          type: String,
          trim: true,
        },

        order: {
          type: Number,
          default: 0,
        },

        isVisible: {
          type: Boolean,
          default: true,
        },
      },
    ],

    // ============================================================
    // REPORT FILE / PDF
    // ============================================================
    pdf: {
      generated: {
        type: Boolean,
        default: false,
      },

      fileName: {
        type: String,
        trim: true,
      },

      fileUrl: {
        type: String,
        trim: true,
      },

      publicId: {
        type: String,
        trim: true,
      },

      storageProvider: {
        type: String,
        enum: [
          "local",
          "cloudinary",
          "s3",
          "other",
          null,
        ],
        default: "local",
      },

      generatedAt: {
        type: Date,
      },

      fileSize: {
        type: Number,
        min: 0,
      },

      fileHash: {
        type: String,
        trim: true,
      },
    },

    // ============================================================
    // REPORT APPROVAL
    // ============================================================
    review: {
      status: {
        type: String,
        enum: [
          "not_required",
          "pending",
          "approved",
          "rejected",
          "revision_required",
        ],
        default: "pending",
      },

      comments: {
        type: String,
        trim: true,
      },

      reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },

      reviewedByName: {
        type: String,
        trim: true,
      },

      reviewedAt: {
        type: Date,
      },
    },

    rejectionReason: {
      type: String,
      trim: true,
    },

    revisionNotes: {
      type: String,
      trim: true,
    },

    // ============================================================
    // PUBLISHING
    // ============================================================
    published: {
      type: Boolean,
      default: false,
      index: true,
    },

    publishedAt: {
      type: Date,
    },

    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    publishedByName: {
      type: String,
      trim: true,
    },

    // ============================================================
    // CLIENT ACCESS
    // ============================================================
    clientVisible: {
      type: Boolean,
      default: false,
      index: true,
    },

    clientVisibleAt: {
      type: Date,
    },

    clientAccessToken: {
      type: String,
      trim: true,
      select: false,
    },

    // ============================================================
    // CERTIFICATE
    // ============================================================
    certificate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Certificate",
    },

    certificateNumber: {
      type: String,
      trim: true,
    },

    certificateGenerated: {
      type: Boolean,
      default: false,
    },

    // ============================================================
    // NOTES
    // ============================================================
    auditorNotes: {
      type: String,
      trim: true,
    },

    reviewerNotes: {
      type: String,
      trim: true,
    },

    internalNotes: {
      type: String,
      trim: true,
    },

    // ============================================================
    // METADATA
    // ============================================================
    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// ================================================================
// INDEXES
// ================================================================

reportSchema.index({
  audit: 1,
  createdAt: -1,
});

reportSchema.index({
  restaurant: 1,
  createdAt: -1,
});

reportSchema.index({
  auditor: 1,
  createdAt: -1,
});

reportSchema.index({
  status: 1,
  createdAt: -1,
});

reportSchema.index({
  result: 1,
  createdAt: -1,
});

reportSchema.index({
  reportType: 1,
  status: 1,
});

reportSchema.index({
  published: 1,
  clientVisible: 1,
});

reportSchema.index({
  certificate: 1,
});

reportSchema.index({
  "scoring.percentage": -1,
});

// ================================================================
// PRE-VALIDATE
// ================================================================

reportSchema.pre("validate", function () {
  // Prevent invalid score percentage.
  if (
    this.scoring &&
    this.scoring.percentage > 100
  ) {
    this.scoring.percentage = 100;
  }

  if (
    this.scoring &&
    this.scoring.percentage < 0
  ) {
    this.scoring.percentage = 0;
  }

  // Calculate percentage automatically.
  if (
    this.scoring &&
    this.scoring.maximumScore > 0
  ) {
    this.scoring.percentage =
      (this.scoring.totalScore /
        this.scoring.maximumScore) *
      100;

    this.scoring.percentage = Number(
      this.scoring.percentage.toFixed(2)
    );
  }

  // Automatically determine result.
  if (
    this.scoring &&
    this.scoring.maximumScore > 0
  ) {
    if (
      this.scoring.percentage >=
      this.scoring.passingPercentage
    ) {
      this.result = "pass";
    } else {
      this.result = "fail";
    }
  }

  // If report is published, client access should be available.
  if (this.published) {
    this.status = "published";

    if (!this.publishedAt) {
      this.publishedAt = new Date();
    }
  }

  // If client visibility is enabled, record the date.
  if (
    this.clientVisible &&
    !this.clientVisibleAt
  ) {
    this.clientVisibleAt = new Date();
  }

  return;
});

// ================================================================
// PRE-SAVE
// ================================================================

reportSchema.pre("save", function () {
  // Automatically update report generation date.
  if (
    this.pdf &&
    this.pdf.generated &&
    !this.pdf.generatedAt
  ) {
    this.pdf.generatedAt = new Date();
  }

  // Automatically update PDF status.
  if (
    this.pdf &&
    this.pdf.generated &&
    this.status === "draft"
  ) {
    this.status = "generated";
  }

  // Automatically handle review approval.
  if (
    this.review &&
    this.review.status === "approved"
  ) {
    this.status = "approved";

    if (!this.review.reviewedAt) {
      this.review.reviewedAt = new Date();
    }

    if (!this.approvedAt) {
      this.approvedAt = new Date();
    }
  }

  // Automatically handle review rejection.
  if (
    this.review &&
    this.review.status === "rejected"
  ) {
    this.status = "revision_required";
  }

  return;
});

// ================================================================
// MODEL
// ================================================================

const Report =
  mongoose.models.Report ||
  mongoose.model("Report", reportSchema);

export default Report;