import mongoose from "mongoose";

const serviceSchema = new mongoose.Schema(
  {
    // ============================================================
    // SERVICE IDENTIFICATION
    // ============================================================
    serviceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    shortName: {
      type: String,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },

    // ============================================================
    // SERVICE DESCRIPTION
    // ============================================================
    shortDescription: {
      type: String,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
    },

    detailedDescription: {
      type: String,
      trim: true,
    },

    // ============================================================
    // SERVICE TYPE
    // ============================================================
    type: {
      type: String,
      enum: [
        "audit",
        "inspection",
        "consultation",
        "training",
        "certification",
        "compliance",
        "food_safety",
        "hygiene",
        "other",
      ],
      default: "audit",
      index: true,
    },

    category: {
      type: String,
      trim: true,
      index: true,
    },

    tags: [
      {
        type: String,
        trim: true,
      },
    ],

    // ============================================================
    // AUDIT CATEGORY
    // ============================================================
    auditCategories: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "AuditCategory",
      },
    ],

    // ============================================================
    // PRICING
    // ============================================================
    pricing: {
      type: {
        type: String,
        enum: [
          "fixed",
          "starting_from",
          "custom",
          "free",
          "contact_us",
        ],
        default: "fixed",
      },

      price: {
        type: Number,
        default: 0,
        min: 0,
      },

      originalPrice: {
        type: Number,
        default: 0,
        min: 0,
      },

      currency: {
        type: String,
        default: "INR",
        uppercase: true,
        trim: true,
      },

      taxIncluded: {
        type: Boolean,
        default: false,
      },

      taxPercentage: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
      },

      discountPercentage: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
      },

      customPricingNote: {
        type: String,
        trim: true,
      },
    },

    // ============================================================
    // SERVICE DURATION
    // ============================================================
    duration: {
      value: {
        type: Number,
        min: 0,
      },

      unit: {
        type: String,
        enum: [
          "minutes",
          "hours",
          "days",
          "weeks",
          "months",
        ],
        default: "days",
      },

      displayText: {
        type: String,
        trim: true,
      },
    },

    // ============================================================
    // ELIGIBILITY
    // ============================================================
    eligibleRestaurantTypes: [
      {
        type: String,
        trim: true,
      },
    ],

    minimumEmployees: {
      type: Number,
      min: 0,
    },

    maximumEmployees: {
      type: Number,
      min: 0,
    },

    // ============================================================
    // SERVICE FEATURES
    // ============================================================
    features: [
      {
        title: {
          type: String,
          required: true,
          trim: true,
        },

        description: {
          type: String,
          trim: true,
        },

        included: {
          type: Boolean,
          default: true,
        },

        icon: {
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
    // WHAT CUSTOMER GETS
    // ============================================================
    deliverables: [
      {
        type: String,
        trim: true,
      },
    ],

    // ============================================================
    // REQUIREMENTS
    // ============================================================
    requirements: [
      {
        type: String,
        trim: true,
      },
    ],

    requiredDocuments: [
      {
        name: {
          type: String,
          trim: true,
        },

        description: {
          type: String,
          trim: true,
        },

        required: {
          type: Boolean,
          default: true,
        },

        order: {
          type: Number,
          default: 0,
        },
      },
    ],

    // ============================================================
    // AUDIT SETTINGS
    // ============================================================
    auditSettings: {
      auditRequired: {
        type: Boolean,
        default: true,
      },

      assignmentRequired: {
        type: Boolean,
        default: true,
      },

      auditorRequired: {
        type: Boolean,
        default: true,
      },

      evidenceRequired: {
        type: Boolean,
        default: true,
      },

      reportIncluded: {
        type: Boolean,
        default: true,
      },

      certificateIncluded: {
        type: Boolean,
        default: false,
      },

      certificateValidityMonths: {
        type: Number,
        default: 12,
        min: 1,
      },

      passingPercentage: {
        type: Number,
        default: 70,
        min: 0,
        max: 100,
      },
    },

    // ============================================================
    // SERVICE IMAGE / ICON
    // ============================================================
    icon: {
      type: String,
      trim: true,
    },

    image: {
      url: {
        type: String,
        trim: true,
      },

      publicId: {
        type: String,
        trim: true,
      },

      alt: {
        type: String,
        trim: true,
      },
    },

    bannerImage: {
      url: {
        type: String,
        trim: true,
      },

      publicId: {
        type: String,
        trim: true,
      },

      alt: {
        type: String,
        trim: true,
      },
    },

    // ============================================================
    // DISPLAY SETTINGS
    // ============================================================
    display: {
      order: {
        type: Number,
        default: 0,
      },

      featured: {
        type: Boolean,
        default: false,
      },

      showOnHomePage: {
        type: Boolean,
        default: false,
      },

      showOnServicesPage: {
        type: Boolean,
        default: true,
      },

      showPricing: {
        type: Boolean,
        default: true,
      },

      showDuration: {
        type: Boolean,
        default: true,
      },
    },

    // ============================================================
    // STATUS
    // ============================================================
    status: {
      type: String,
      enum: [
        "draft",
        "active",
        "inactive",
        "archived",
      ],
      default: "draft",
      index: true,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    // ============================================================
    // BOOKING / ORDER SETTINGS
    // ============================================================
    bookingEnabled: {
      type: Boolean,
      default: true,
    },

    onlinePaymentEnabled: {
      type: Boolean,
      default: false,
    },

    requiresApproval: {
      type: Boolean,
      default: false,
    },

    // ============================================================
    // STATISTICS
    // ============================================================
    stats: {
      totalOrders: {
        type: Number,
        default: 0,
        min: 0,
      },

      totalAudits: {
        type: Number,
        default: 0,
        min: 0,
      },

      completedAudits: {
        type: Number,
        default: 0,
        min: 0,
      },

      averageRating: {
        type: Number,
        default: 0,
        min: 0,
        max: 5,
      },

      totalReviews: {
        type: Number,
        default: 0,
        min: 0,
      },
    },

    // ============================================================
    // SEO
    // ============================================================
    seo: {
      metaTitle: {
        type: String,
        trim: true,
      },

      metaDescription: {
        type: String,
        trim: true,
      },

      keywords: [
        {
          type: String,
          trim: true,
        },
      ],

      canonicalUrl: {
        type: String,
        trim: true,
      },
    },

    // ============================================================
    // CREATED / UPDATED BY
    // ============================================================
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
      ],
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    updatedByName: {
      type: String,
      trim: true,
    },

    // ============================================================
    // NOTES
    // ============================================================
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

serviceSchema.index({
  status: 1,
  isActive: 1,
  "display.order": 1,
});

serviceSchema.index({
  type: 1,
  status: 1,
});

serviceSchema.index({
  category: 1,
  status: 1,
});

serviceSchema.index({
  "display.featured": 1,
  status: 1,
});

serviceSchema.index({
  "display.showOnHomePage": 1,
  status: 1,
});

serviceSchema.index({
  "pricing.price": 1,
  status: 1,
});

serviceSchema.index({
  createdAt: -1,
});

// ================================================================
// PRE-VALIDATE
// ================================================================

serviceSchema.pre("validate", function () {
  // Prevent invalid discount.
  if (
    this.pricing &&
    this.pricing.discountPercentage > 100
  ) {
    this.pricing.discountPercentage = 100;
  }

  // If original price is missing, use current price.
  if (
    this.pricing &&
    this.pricing.originalPrice === 0 &&
    this.pricing.price > 0
  ) {
    this.pricing.originalPrice =
      this.pricing.price;
  }

  // Free services should always have zero price.
  if (
    this.pricing &&
    this.pricing.type === "free"
  ) {
    this.pricing.price = 0;
    this.pricing.originalPrice = 0;
  }

  // Custom/contact pricing does not require a fixed amount.
  if (
    this.pricing &&
    (
      this.pricing.type === "custom" ||
      this.pricing.type === "contact_us"
    )
  ) {
    this.pricing.price = 0;
  }

  return;
});

// ================================================================
// PRE-SAVE
// ================================================================

serviceSchema.pre("save", function () {
  // Generate readable duration automatically.
  if (
    this.duration &&
    this.duration.value &&
    !this.duration.displayText
  ) {
    const value = this.duration.value;
    const unit = this.duration.unit;

    const formattedUnit =
      value === 1
        ? unit.replace(/s$/, "")
        : unit;

    this.duration.displayText =
      `${value} ${formattedUnit}`;
  }

  // Automatically activate service when status becomes active.
  if (this.status === "active") {
    this.isActive = true;
  }

  // Automatically deactivate archived/inactive services.
  if (
    this.status === "inactive" ||
    this.status === "archived"
  ) {
    this.isActive = false;
  }

  return;
});

// ================================================================
// MODEL
// ================================================================

const Service =
  mongoose.models.Service ||
  mongoose.model("Service", serviceSchema);

export default Service;