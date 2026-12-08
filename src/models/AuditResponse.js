import mongoose from "mongoose";

const auditResponseSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | RESPONSE NUMBER
    |--------------------------------------------------------------------------
    */

    responseNumber: {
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
    | QUESTION
    |--------------------------------------------------------------------------
    */

    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuditQuestion",
      required: true,
      index: true,
    },

    questionNumber: {
      type: String,
      trim: true,
      default: "",
    },

    questionText: {
      type: String,
      required: true,
      trim: true,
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

    section: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | ANSWER TYPE
    |--------------------------------------------------------------------------
    */

    answerType: {
      type: String,
      enum: [
        "yes_no",
        "yes_no_na",
        "multiple_choice",
        "single_choice",
        "text",
        "number",
        "rating",
        "date",
        "file",
        "image",
        "video",
      ],
      default: "yes_no",
    },

    /*
    |--------------------------------------------------------------------------
    | ANSWER
    |--------------------------------------------------------------------------
    |
    | Mixed allows:
    |
    | yes/no       -> "yes"
    | choice       -> "good"
    | text         -> "Kitchen is clean"
    | number       -> 95
    | rating       -> 4
    | date         -> "2026-10-01"
    |
    */

    answer: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | NORMALIZED ANSWER
    |--------------------------------------------------------------------------
    */

    normalizedAnswer: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | COMMENTS
    |--------------------------------------------------------------------------
    */

    comment: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | SCORE
    |--------------------------------------------------------------------------
    */

    score: {
      type: Number,
      default: 0,
      min: 0,
    },

    maxScore: {
      type: Number,
      default: 0,
      min: 0,
    },

    weight: {
      type: Number,
      default: 1,
      min: 0,
    },

    /*
    |--------------------------------------------------------------------------
    | RESPONSE RESULT
    |--------------------------------------------------------------------------
    */

    result: {
      type: String,
      enum: [
        "pending",
        "pass",
        "fail",
        "not_applicable",
      ],
      default: "pending",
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
        "pending",
        "answered",
        "needs_review",
        "approved",
        "rejected",
      ],
      default: "pending",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | EVIDENCE
    |--------------------------------------------------------------------------
    */

    evidenceRequired: {
      type: Boolean,
      default: false,
    },

    evidenceCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    evidence: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "AuditEvidence",
      },
    ],

    /*
    |--------------------------------------------------------------------------
    | CORRECTIVE ACTION
    |--------------------------------------------------------------------------
    */

    correctiveActionRequired: {
      type: Boolean,
      default: false,
    },

    correctiveAction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CorrectiveAction",
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | ANSWERED BY
    |--------------------------------------------------------------------------
    */

    answeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    answeredByName: {
      type: String,
      trim: true,
      default: "",
    },

    answeredByRole: {
      type: String,
      enum: [
        "superadmin",
        "admin",
        "auditor",
      ],
      required: true,
    },

    /*
    |--------------------------------------------------------------------------
    | ANSWER TIMESTAMPS
    |--------------------------------------------------------------------------
    */

    answeredAt: {
      type: Date,
      default: null,
    },

    lastUpdatedAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | REVIEW
    |--------------------------------------------------------------------------
    */

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reviewedByName: {
      type: String,
      trim: true,
      default: "",
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    reviewComment: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | SNAPSHOT
    |--------------------------------------------------------------------------
    |
    | Keep the question configuration used at the time of answering.
    |
    */

    questionSnapshot: {
      type: mongoose.Schema.Types.Mixed,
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

// All responses for an audit
auditResponseSchema.index({
  audit: 1,
  createdAt: 1,
});

// One question response within an audit
auditResponseSchema.index({
  audit: 1,
  question: 1,
});

// Restaurant responses
auditResponseSchema.index({
  restaurant: 1,
  createdAt: -1,
});

// Category responses
auditResponseSchema.index({
  category: 1,
  createdAt: -1,
});

// Auditor response history
auditResponseSchema.index({
  answeredBy: 1,
  createdAt: -1,
});

// Result filtering
auditResponseSchema.index({
  audit: 1,
  result: 1,
});

// Status filtering
auditResponseSchema.index({
  audit: 1,
  status: 1,
});

/*
|--------------------------------------------------------------------------
| VALIDATION MIDDLEWARE
|--------------------------------------------------------------------------
|
| IMPORTANT:
| Do not use `next` here.
|
| Using async document middleware avoids:
|
| TypeError: next is not a function
|
|--------------------------------------------------------------------------
*/

auditResponseSchema.pre(
  "validate",
  async function () {
    /*
    |--------------------------------------------------------------------------
    | SCORE VALIDATION
    |--------------------------------------------------------------------------
    */

    const score =
      Number.isFinite(Number(this.score))
        ? Number(this.score)
        : 0;

    const maxScore =
      Number.isFinite(Number(this.maxScore))
        ? Number(this.maxScore)
        : 0;

    if (score < 0) {
      this.invalidate(
        "score",
        "Score cannot be negative."
      );
    }

    if (maxScore >= 0 && score > maxScore) {
      this.invalidate(
        "score",
        "Score cannot be greater than maximum score."
      );
    }

    /*
    |--------------------------------------------------------------------------
    | EVIDENCE VALIDATION
    |--------------------------------------------------------------------------
    */

    const evidenceCount =
      Number.isFinite(
        Number(this.evidenceCount)
      )
        ? Number(this.evidenceCount)
        : 0;

    if (
      this.evidenceRequired === true &&
      this.result === "fail" &&
      evidenceCount < 1
    ) {
      this.invalidate(
        "evidenceCount",
        "Evidence is required for this response."
      );
    }

    /*
    |--------------------------------------------------------------------------
    | EVIDENCE ARRAY / COUNT SYNC
    |--------------------------------------------------------------------------
    */

    if (
      Array.isArray(this.evidence)
    ) {
      const actualEvidenceCount =
        this.evidence.filter(Boolean)
          .length;

      /*
      | Only automatically increase the count.
      | Do not decrease it because the controller
      | may already have a calculated count.
      */

      if (
        actualEvidenceCount >
        evidenceCount
      ) {
        this.evidenceCount =
          actualEvidenceCount;
      }
    }
  }
);

/*
|--------------------------------------------------------------------------
| NORMALIZE ANSWER + TIMESTAMPS
|--------------------------------------------------------------------------
|
| IMPORTANT:
| This hook is also async and does not use `next`.
|
|--------------------------------------------------------------------------
*/

auditResponseSchema.pre(
  "save",
  async function () {
    /*
    |--------------------------------------------------------------------------
    | NORMALIZE ANSWER
    |--------------------------------------------------------------------------
    */

    if (
      this.answer !== null &&
      this.answer !== undefined
    ) {
      if (
        typeof this.answer ===
        "string"
      ) {
        this.normalizedAnswer =
          this.answer
            .trim()
            .toLowerCase();
      } else {
        this.normalizedAnswer =
          String(this.answer)
            .trim()
            .toLowerCase();
      }
    } else {
      this.normalizedAnswer = "";
    }

    /*
    |--------------------------------------------------------------------------
    | ANSWERED TIMESTAMP
    |--------------------------------------------------------------------------
    */

    const hasAnswer =
      this.answer !== null &&
      this.answer !== undefined &&
      this.answer !== "";

    if (hasAnswer) {
      if (!this.answeredAt) {
        this.answeredAt =
          new Date();
      }

      this.lastUpdatedAt =
        new Date();

      /*
      |--------------------------------------------------------------------------
      | AUTOMATIC STATUS
      |--------------------------------------------------------------------------
      */

      if (
        this.status ===
        "pending"
      ) {
        this.status =
          "answered";
      }
    }

    /*
    |--------------------------------------------------------------------------
    | SAFE SCORE
    |--------------------------------------------------------------------------
    */

    if (
      this.score === null ||
      this.score === undefined ||
      Number.isNaN(
        Number(this.score)
      )
    ) {
      this.score = 0;
    }

    /*
    |--------------------------------------------------------------------------
    | SAFE EVIDENCE COUNT
    |--------------------------------------------------------------------------
    */

    if (
      this.evidenceCount ===
        null ||
      this.evidenceCount ===
        undefined ||
      Number.isNaN(
        Number(this.evidenceCount)
      )
    ) {
      this.evidenceCount = 0;
    }
  }
);

/*
|--------------------------------------------------------------------------
| MODEL
|--------------------------------------------------------------------------
*/

const AuditResponse =
  mongoose.models.AuditResponse ||
  mongoose.model(
    "AuditResponse",
    auditResponseSchema
  );

export default AuditResponse;