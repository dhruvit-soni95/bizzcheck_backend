// ============================================================
// AUDIT CATEGORY MODEL
// backend/src/models/AuditCategory.js
// ============================================================

import mongoose from "mongoose";

// ============================================================
// HELPERS
// ============================================================

const createSlug = (value = "") => {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

const createCode = (value = "") => {
  return String(value)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
};

// ============================================================
// SCHEMA
// ============================================================

const auditCategorySchema = new mongoose.Schema(
  {
    // ==========================================================
    // BASIC INFORMATION
    // ==========================================================

    name: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    slug: {
      type: String,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },

    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    // ==========================================================
    // CATEGORY TYPE
    // ==========================================================

    type: {
      type: String,
      enum: [
        "food-safety",
        "hygiene",
        "kitchen",
        "staff",
        "service",
        "documentation",
        "equipment",
        "storage",
        "cleanliness",
        "compliance",
        "customer-service",
        "other",
      ],
      default: "other",
      index: true,
    },

    // ==========================================================
    // DISPLAY
    // ==========================================================

    icon: {
      type: String,
      trim: true,
      default: "",
    },

    color: {
      type: String,
      trim: true,
      default: "#06863B",
    },

    order: {
      type: Number,
      default: 0,
      min: 0,
      index: true,
    },

    // ==========================================================
    // AUDIT DURATION
    // ==========================================================

    defaultDurationDays: {
      type: Number,
      default: 7,
      min: 1,
      max: 365,
    },

    // ==========================================================
    // QUESTIONS
    // ==========================================================

    questions: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "AuditQuestion",
      },
    ],

    questionCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ==========================================================
    // AUDIT COUNT
    // ==========================================================

    auditCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ==========================================================
    // SCORING
    // ==========================================================

    weight: {
      type: Number,
      default: 1,
      min: 0,
    },

    // Frontend-compatible field
    passingScore: {
      type: Number,
      default: 70,
      min: 0,
      max: 100,
    },

    // Backend-compatible field
    passingPercentage: {
      type: Number,
      default: 70,
      min: 0,
      max: 100,
    },

    // ==========================================================
    // PRICING
    // ==========================================================

    price: {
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

    // ==========================================================
    // STATUS
    // ==========================================================

    // Frontend-compatible field
    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
      index: true,
    },

    // Backend-compatible field
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    // ==========================================================
    // REQUIRED CATEGORY
    // ==========================================================

    isRequired: {
      type: Boolean,
      default: true,
    },

    // ==========================================================
    // VISIBILITY
    // ==========================================================

    showToAuditor: {
      type: Boolean,
      default: true,
    },

    showInReport: {
      type: Boolean,
      default: true,
    },

    // ==========================================================
    // CREATOR
    // ==========================================================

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

    // ==========================================================
    // LAST UPDATED BY
    // ==========================================================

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

    // ==========================================================
    // EXTRA DATA
    // ==========================================================

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,

    toJSON: {
      virtuals: true,
    },

    toObject: {
      virtuals: true,
    },
  }
);

// ============================================================
// INDEXES
// ============================================================

auditCategorySchema.index({
  status: 1,
  order: 1,
});

auditCategorySchema.index({
  isActive: 1,
  order: 1,
});

auditCategorySchema.index({
  type: 1,
  status: 1,
});

auditCategorySchema.index({
  name: 1,
  status: 1,
});

auditCategorySchema.index({
  code: 1,
  status: 1,
});

// ============================================================
// VIRTUAL ID
// ============================================================

auditCategorySchema.virtual("id").get(function () {
  return this._id
    ? this._id.toString()
    : undefined;
});

// ============================================================
// PRE-VALIDATE
// IMPORTANT:
// Do NOT use next() here.
// ============================================================

auditCategorySchema.pre(
  "validate",
  async function () {
    // ----------------------------------------------------------
    // Generate slug
    // ----------------------------------------------------------

    if (!this.slug && this.name) {
      this.slug = createSlug(this.name);
    } else if (
      this.isModified("name")
    ) {
      this.slug = createSlug(this.name);
    }

    // ----------------------------------------------------------
    // Generate code
    // ----------------------------------------------------------

    if (!this.code && this.name) {
      this.code = createCode(this.name);
    } else if (
      this.isModified("code")
    ) {
      this.code = createCode(this.code);
    }

    // ----------------------------------------------------------
    // Keep passing score fields synchronized
    // ----------------------------------------------------------

    const passingScoreModified =
      this.isModified("passingScore");

    const passingPercentageModified =
      this.isModified(
        "passingPercentage"
      );

    if (
      passingScoreModified &&
      !passingPercentageModified
    ) {
      this.passingPercentage =
        this.passingScore;
    } else if (
      passingPercentageModified &&
      !passingScoreModified
    ) {
      this.passingScore =
        this.passingPercentage;
    }

    // ----------------------------------------------------------
    // Keep status / isActive synchronized
    // ----------------------------------------------------------

    const statusModified =
      this.isModified("status");

    const isActiveModified =
      this.isModified("isActive");

    if (
      statusModified &&
      !isActiveModified
    ) {
      this.isActive =
        this.status === "active";
    } else if (
      isActiveModified &&
      !statusModified
    ) {
      this.status = this.isActive
        ? "active"
        : "inactive";
    }

    // ----------------------------------------------------------
    // Question count
    // ----------------------------------------------------------

    if (
      Array.isArray(this.questions)
    ) {
      this.questionCount =
        this.questions.length;
    }
  }
);

// ============================================================
// PRE-SAVE
// IMPORTANT:
// Do NOT use next() here.
// ============================================================

auditCategorySchema.pre(
  "save",
  async function () {
    // ----------------------------------------------------------
    // Question count
    // ----------------------------------------------------------

    if (
      Array.isArray(this.questions)
    ) {
      this.questionCount =
        this.questions.length;
    }

    // ----------------------------------------------------------
    // Status / isActive synchronization
    // ----------------------------------------------------------

    this.isActive =
      this.status === "active";

    // ----------------------------------------------------------
    // Passing score synchronization
    // ----------------------------------------------------------

    this.passingPercentage =
      this.passingScore;
  }
);

// ============================================================
// QUERY HELPERS
// ============================================================

auditCategorySchema.query.active =
  function () {
    return this.where({
      status: "active",
    });
  };

auditCategorySchema.query.inactive =
  function () {
    return this.where({
      status: "inactive",
    });
  };

// ============================================================
// INSTANCE METHODS
// ============================================================

auditCategorySchema.methods.activate =
  async function () {
    this.status = "active";
    this.isActive = true;

    return this.save();
  };

auditCategorySchema.methods.deactivate =
  async function () {
    this.status = "inactive";
    this.isActive = false;

    return this.save();
  };

// ============================================================
// STATIC METHODS
// ============================================================

auditCategorySchema.statics.getActiveCategories =
  function () {
    return this.find({
      status: "active",
    }).sort({
      order: 1,
      name: 1,
    });
  };

auditCategorySchema.statics.getNextOrder =
  async function () {
    const lastCategory =
      await this.findOne()
        .sort({
          order: -1,
        })
        .select("order");

    return (
      Number(
        lastCategory?.order || 0
      ) + 1
    );
  };

// ============================================================
// MODEL
// ============================================================

const AuditCategory =
  mongoose.models.AuditCategory ||
  mongoose.model(
    "AuditCategory",
    auditCategorySchema
  );

export default AuditCategory;