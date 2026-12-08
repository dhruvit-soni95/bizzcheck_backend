import mongoose from "mongoose";

const auditQuestionSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | QUESTION IDENTIFICATION
    |--------------------------------------------------------------------------
    */

    questionNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | CATEGORY
    |--------------------------------------------------------------------------
    */

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuditCategory",
      required: true,
      index: true,
    },

    categoryName: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | SECTION
    |--------------------------------------------------------------------------
    */

    section: {
      type: String,
      trim: true,
      default: "",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | QUESTION
    |--------------------------------------------------------------------------
    */

    question: {
      type: String,
      required: true,
      trim: true,
    },

    shortQuestion: {
      type: String,
      trim: true,
      default: "",
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | QUESTION TYPE
    |--------------------------------------------------------------------------
    */

    type: {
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
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | ANSWER OPTIONS
    |--------------------------------------------------------------------------
    |
    | Used for multiple_choice / single_choice questions.
    |
    */

    options: {
      type: [
        {
          label: {
            type: String,
            required: true,
            trim: true,
          },

          value: {
            type: String,
            required: true,
            trim: true,
          },

          score: {
            type: Number,
            default: 0,
          },

          isPassing: {
            type: Boolean,
            default: true,
          },

          order: {
            type: Number,
            default: 0,
          },
        },
      ],
      default: [],
    },

    /*
    |--------------------------------------------------------------------------
    | REQUIRED
    |--------------------------------------------------------------------------
    */

    required: {
      type: Boolean,
      default: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | SCORING
    |--------------------------------------------------------------------------
    */

    scoringEnabled: {
      type: Boolean,
      default: true,
    },

    maxScore: {
      type: Number,
      default: 1,
      min: 0,
    },

    passingScore: {
      type: Number,
      default: 1,
      min: 0,
    },

    weight: {
      type: Number,
      default: 1,
      min: 0,
    },

    /*
    |--------------------------------------------------------------------------
    | PASS / FAIL BEHAVIOR
    |--------------------------------------------------------------------------
    */

    passingAnswer: {
      type: String,
      trim: true,
      default: "yes",
    },

    failingAnswer: {
      type: String,
      trim: true,
      default: "no",
    },

    /*
    |--------------------------------------------------------------------------
    | EVIDENCE REQUIREMENT
    |--------------------------------------------------------------------------
    */

    evidenceRequired: {
      type: Boolean,
      default: false,
    },

    evidenceRequiredOn: {
      type: String,
      enum: [
        "always",
        "pass",
        "fail",
        "no",
      ],
      default: "fail",
    },

    minimumEvidence: {
      type: Number,
      default: 0,
      min: 0,
    },

    maximumEvidence: {
      type: Number,
      default: 10,
      min: 0,
    },

    allowedEvidenceTypes: {
      type: [
        {
          type: String,
          enum: [
            "image",
            "video",
            "document",
            "pdf",
            "audio",
            "other",
          ],
        },
      ],
      default: [
        "image",
        "document",
      ],
    },

    /*
    |--------------------------------------------------------------------------
    | CORRECTIVE ACTION
    |--------------------------------------------------------------------------
    */

    correctiveActionRequired: {
      type: Boolean,
      default: false,
    },

    correctiveActionRequiredOn: {
      type: String,
      enum: [
        "always",
        "fail",
        "no",
      ],
      default: "fail",
    },

    /*
    |--------------------------------------------------------------------------
    | AUDITOR INSTRUCTIONS
    |--------------------------------------------------------------------------
    */

    auditorInstructions: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | HELP / GUIDANCE
    |--------------------------------------------------------------------------
    */

    helpText: {
      type: String,
      trim: true,
      default: "",
    },

    referenceStandard: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | DISPLAY
    |--------------------------------------------------------------------------
    */

    order: {
      type: Number,
      default: 0,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | STATUS
    |--------------------------------------------------------------------------
    */

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | VERSION
    |--------------------------------------------------------------------------
    |
    | Useful when audit questions change over time.
    |
    */

    version: {
      type: Number,
      default: 1,
      min: 1,
    },

    /*
    |--------------------------------------------------------------------------
    | CREATOR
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
    | LAST UPDATED BY
    |--------------------------------------------------------------------------
    */

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    updatedByName: {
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

auditQuestionSchema.index({
  category: 1,
  order: 1,
});

auditQuestionSchema.index({
  category: 1,
  isActive: 1,
  order: 1,
});

auditQuestionSchema.index({
  section: 1,
  order: 1,
});

auditQuestionSchema.index({
  isActive: 1,
  createdAt: -1,
});

/*
|--------------------------------------------------------------------------
| VALIDATION
|--------------------------------------------------------------------------
|
| Make sure maxScore is not smaller than passingScore.
|
*/

auditQuestionSchema.pre("validate", function () {
  if (this.passingScore > this.maxScore) {
    this.invalidate(
      "passingScore",
      "Passing score cannot be greater than maximum score."
    );
  }

  if (this.minimumEvidence > this.maximumEvidence) {
    this.invalidate(
      "minimumEvidence",
      "Minimum evidence cannot be greater than maximum evidence."
    );
  }
});

/*
|--------------------------------------------------------------------------
| MODEL
|--------------------------------------------------------------------------
*/

const AuditQuestion =
  mongoose.models.AuditQuestion ||
  mongoose.model(
    "AuditQuestion",
    auditQuestionSchema
  );

export default AuditQuestion;