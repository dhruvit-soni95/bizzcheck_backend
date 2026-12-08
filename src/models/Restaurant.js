// backend/src/models/Restaurant.js

import mongoose from "mongoose";

const restaurantSchema = new mongoose.Schema(
  {
    // ============================================================
    // RESTAURANT IDENTIFICATION
    // ============================================================

    restaurantNumber: {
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

    restaurantName: {
      type: String,
      trim: true,
      index: true,
    },

    legalName: {
      type: String,
      trim: true,
    },

    slug: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      lowercase: true,
    },

    // ============================================================
    // RESTAURANT / BUSINESS TYPE
    // ============================================================

    restaurantType: {
      type: String,
      enum: [
        "restaurant",
        "cafe",
        "bakery",
        "cloud_kitchen",
        "food_truck",
        "hotel",
        "catering",
        "canteen",
        "bar",
        "fast_food",
        "sweet_shop",
        "takeaway",
        "other",
        "manufacturing",
      ],
      default: "restaurant",
      index: true,
    },

    cuisine: [
      {
        type: String,
        trim: true,
      },
    ],

    cuisineType: {
      type: String,
      trim: true,
    },

    foodCategory: [
      {
        type: String,
        trim: true,
      },
    ],

    description: {
      type: String,
      trim: true,
    },

    // ============================================================
    // OWNER / CONTACT COMPATIBILITY
    // ============================================================

    ownerName: {
      type: String,
      trim: true,
    },

    restaurantAddress: {
      type: String,
      trim: true,
    },

    // ============================================================
    // AUDIT REQUEST / SERVICE INFORMATION
    // ============================================================

    requestedServices: [
      {
        type: String,
        trim: true,
      },
    ],

    otherService: {
      type: String,
      trim: true,
    },

    pricingAcknowledged: {
      type: Boolean,
      default: false,
    },

    estimatedAuditAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    estimatedTotal: {
      type: Number,
      min: 0,
      default: 0,
    },

    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: "INR",
    },

    // ============================================================
    // CONTACT PERSON
    // ============================================================

    contactPerson: {
      name: {
        type: String,
        trim: true,
      },

      designation: {
        type: String,
        trim: true,
      },

      email: {
        type: String,
        trim: true,
        lowercase: true,
      },

      phone: {
        type: String,
        trim: true,
      },

      alternatePhone: {
        type: String,
        trim: true,
      },
    },

    // ============================================================
    // CONTACT INFORMATION
    // ============================================================

    email: {
      type: String,
      trim: true,
      lowercase: true,
      index: true,
    },

    phone: {
      type: String,
      trim: true,
      index: true,
    },

    alternatePhone: {
      type: String,
      trim: true,
    },

    website: {
      type: String,
      trim: true,
    },

    // ============================================================
    // ADDRESS
    // ============================================================

    address: {
      line1: {
        type: String,
        trim: true,
      },

      line2: {
        type: String,
        trim: true,
      },

      landmark: {
        type: String,
        trim: true,
      },

      area: {
        type: String,
        trim: true,
      },

      city: {
        type: String,
        trim: true,
        index: true,
      },

      state: {
        type: String,
        trim: true,
        index: true,
      },

      country: {
        type: String,
        trim: true,
        default: "India",
      },

      pincode: {
        type: String,
        trim: true,
      },

      fullAddress: {
        type: String,
        trim: true,
      },

      latitude: {
        type: Number,
      },

      longitude: {
        type: Number,
      },
    },

    // ============================================================
    // BUSINESS INFORMATION
    // ============================================================

    business: {
      establishedYear: {
        type: Number,
        min: 1800,
        max: 2200,
      },

      numberOfBranches: {
        type: Number,
        default: 1,
        min: 1,
      },

      seatingCapacity: {
        type: Number,
        min: 0,
      },

      employeeCount: {
        type: Number,
        min: 0,
      },

      operatingHours: {
        monday: {
          open: String,
          close: String,
          closed: {
            type: Boolean,
            default: false,
          },
        },

        tuesday: {
          open: String,
          close: String,
          closed: {
            type: Boolean,
            default: false,
          },
        },

        wednesday: {
          open: String,
          close: String,
          closed: {
            type: Boolean,
            default: false,
          },
        },

        thursday: {
          open: String,
          close: String,
          closed: {
            type: Boolean,
            default: false,
          },
        },

        friday: {
          open: String,
          close: String,
          closed: {
            type: Boolean,
            default: false,
          },
        },

        saturday: {
          open: String,
          close: String,
          closed: {
            type: Boolean,
            default: false,
          },
        },

        sunday: {
          open: String,
          close: String,
          closed: {
            type: Boolean,
            default: false,
          },
        },
      },
    },

    // ============================================================
    // BUSINESS-SPECIFIC INFORMATION
    // ============================================================

    businessDetails: {
      restaurant: {
        diningType: {
          type: String,
          trim: true,
        },

        seatingCapacity: {
          type: Number,
          min: 0,
        },

        kitchenType: {
          type: String,
          trim: true,
        },

        deliveryAvailable: {
          type: Boolean,
          default: false,
        },

        takeawayAvailable: {
          type: Boolean,
          default: false,
        },
      },

      cloudKitchen: {
        numberOfBrands: {
          type: Number,
          min: 0,
        },

        brands: [
          {
            type: String,
            trim: true,
          },
        ],

        deliveryPlatforms: [
          {
            type: String,
            trim: true,
          },
        ],

        sharedKitchen: {
          type: Boolean,
          default: false,
        },

        kitchenArea: {
          type: String,
          trim: true,
        },
      },

      cafe: {
        cafeType: {
          type: String,
          trim: true,
        },

        seatingCapacity: {
          type: Number,
          min: 0,
        },

        bakeryOperations: {
          type: Boolean,
          default: false,
        },

        foodPreparation: {
          type: Boolean,
          default: false,
        },
      },

      hotel: {
        hotelName: {
          type: String,
          trim: true,
        },

        hotelCategory: {
          type: String,
          trim: true,
        },

        roomCount: {
          type: Number,
          min: 0,
        },

        restaurantCount: {
          type: Number,
          min: 0,
        },

        cuisine: {
          type: String,
          trim: true,
        },

        foodOperations: {
          type: String,
          trim: true,
        },

        banquetAvailable: {
          type: Boolean,
          default: false,
        },
      },
    },

    // ============================================================
    // COMPLIANCE / REGISTRATION INFORMATION
    // ============================================================

    registrations: {
      fssai: {
        number: {
          type: String,
          trim: true,
        },

        type: {
          type: String,
          enum: [
            "basic",
            "state",
            "central",
            "other",
            null,
          ],
          default: null,
        },

        issueDate: {
          type: Date,
        },

        expiryDate: {
          type: Date,
        },

        documentUrl: {
          type: String,
          trim: true,
        },

        documentPublicId: {
          type: String,
          trim: true,
        },

        verified: {
          type: Boolean,
          default: false,
        },
      },

      gst: {
        number: {
          type: String,
          trim: true,
          uppercase: true,
        },

        registrationDate: {
          type: Date,
        },

        documentUrl: {
          type: String,
          trim: true,
        },

        documentPublicId: {
          type: String,
          trim: true,
        },

        verified: {
          type: Boolean,
          default: false,
        },
      },

      shopLicense: {
        number: {
          type: String,
          trim: true,
        },

        issueDate: {
          type: Date,
        },

        expiryDate: {
          type: Date,
        },

        documentUrl: {
          type: String,
          trim: true,
        },

        documentPublicId: {
          type: String,
          trim: true,
        },

        verified: {
          type: Boolean,
          default: false,
        },
      },

      tradeLicense: {
        number: {
          type: String,
          trim: true,
        },

        issueDate: {
          type: Date,
        },

        expiryDate: {
          type: Date,
        },

        documentUrl: {
          type: String,
          trim: true,
        },

        documentPublicId: {
          type: String,
          trim: true,
        },

        verified: {
          type: Boolean,
          default: false,
        },
      },

      fireSafety: {
        number: {
          type: String,
          trim: true,
        },

        issueDate: {
          type: Date,
        },

        expiryDate: {
          type: Date,
        },

        documentUrl: {
          type: String,
          trim: true,
        },

        documentPublicId: {
          type: String,
          trim: true,
        },

        verified: {
          type: Boolean,
          default: false,
        },
      },

      other: [
        {
          name: {
            type: String,
            trim: true,
          },

          number: {
            type: String,
            trim: true,
          },

          issueDate: {
            type: Date,
          },

          expiryDate: {
            type: Date,
          },

          documentUrl: {
            type: String,
            trim: true,
          },

          verified: {
            type: Boolean,
            default: false,
          },
        },
      ],
    },

    // ============================================================
    // DOCUMENTS
    // ============================================================

    documents: [
      {
        title: {
          type: String,
          required: true,
          trim: true,
        },

        type: {
          type: String,
          enum: [
            "license",
            "certificate",
            "registration",
            "insurance",
            "identity",
            "food_safety",
            "fire_safety",
            "gst",
            "audit_request",
            "other",
          ],
          default: "other",
        },

        originalFileName: {
          type: String,
          trim: true,
        },

        fileName: {
          type: String,
          trim: true,
        },

        mimeType: {
          type: String,
          trim: true,
        },

        fileSize: {
          type: Number,
          min: 0,
        },

        fileUrl: {
          type: String,
          trim: true,
        },

        publicId: {
          type: String,
          trim: true,
        },

        storagePath: {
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

        uploadedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },

        uploadedAt: {
          type: Date,
          default: Date.now,
        },

        expiryDate: {
          type: Date,
        },

        verified: {
          type: Boolean,
          default: false,
        },

        verifiedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },

        verifiedAt: {
          type: Date,
        },

        notes: {
          type: String,
          trim: true,
        },
      },
    ],

    // ============================================================
    // AUDIT REQUEST DOCUMENT INFORMATION
    // ============================================================

    uploadedDocuments: [
      {
        originalFileName: {
          type: String,
          trim: true,
        },

        fileName: {
          type: String,
          trim: true,
        },

        fileUrl: {
          type: String,
          trim: true,
        },

        storagePath: {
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

        mimeType: {
          type: String,
          trim: true,
        },

        fileSize: {
          type: Number,
          min: 0,
        },

        documentType: {
          type: String,
          trim: true,
        },

        uploadedAt: {
          type: Date,
          default: Date.now,
        },

        uploadedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
      },
    ],

    documentTypes: [
      {
        type: String,
        trim: true,
      },
    ],

    // ============================================================
    // AUDIT REQUIREMENTS
    // ============================================================

    auditRequirements: {
      requireAuditReport: {
        type: Boolean,
        default: true,
      },

      requireCapa: {
        type: Boolean,
        default: false,
      },

      preferredAuditDate: {
        type: Date,
      },

      preferredTime: {
        type: String,
        trim: true,
      },

      numberOfLocations: {
        type: Number,
        min: 1,
        default: 1,
      },

      locationsSimilar: {
        type: Boolean,
        default: false,
      },
    },

    // ============================================================
    // AUDIT REQUEST / LEAD INFORMATION
    // ============================================================

    auditRequest: {
      requestNumber: {
        type: String,
        trim: true,
      },

      status: {
        type: String,
        enum: [
          "new",
          "reviewing",
          "contacted",
          "quoted",
          "scheduled",
          "converted",
          "rejected",
          "cancelled",
        ],
        default: "converted",
      },

      priority: {
        type: String,
        enum: [
          "low",
          "normal",
          "high",
          "urgent",
        ],
        default: "normal",
      },

      source: {
        type: String,
        enum: [
          "website",
          "referral",
          "social_media",
          "advertisement",
          "direct",
          "admin",
          "other",
        ],
        default: "admin",
      },

      services: [
        {
          type: String,
          trim: true,
        },
      ],

      hearAboutUs: {
        type: String,
        trim: true,
      },

      hearAboutOther: {
        type: String,
        trim: true,
      },

      finalConfirmation: {
        type: Boolean,
        default: true,
      },

      allowContact: {
        type: Boolean,
        default: true,
      },

      requestedAt: {
        type: Date,
        default: Date.now,
      },

      convertedAt: {
        type: Date,
      },

      internalNotes: {
        type: String,
        trim: true,
      },

      adminNotes: {
        type: String,
        trim: true,
      },
    },

    // ============================================================
    // RESTAURANT PORTAL USER
    // ============================================================

    clientUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    clientPortalEnabled: {
      type: Boolean,
      default: false,
    },

    // ============================================================
    // PRIMARY ASSIGNED AUDITOR
    // ============================================================

    assignedAuditor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    assignedAuditorName: {
      type: String,
      trim: true,
    },

    assignedAuditorEmail: {
      type: String,
      trim: true,
      lowercase: true,
    },

    assignedAuditorId: {
      type: String,
      trim: true,
    },

    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    assignedByName: {
      type: String,
      trim: true,
    },

    assignedAt: {
      type: Date,
    },

    // ============================================================
    // AUDIT INFORMATION
    // ============================================================

    auditStatus: {
      type: String,
      enum: [
        "not_started",
        "pending",
        "assigned",
        "in_progress",
        "submitted",
        "under_review",
        "approved",
        "completed",
      ],
      default: "not_started",
      index: true,
    },

    lastAudit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Audit",
    },

    lastAuditDate: {
      type: Date,
    },

    nextAuditDate: {
      type: Date,
      index: true,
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

    // ============================================================
    // AUDIT SCORE SUMMARY
    // ============================================================

    auditSummary: {
      lastScore: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
      },

      averageScore: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
      },

      lastResult: {
        type: String,
        enum: [
          "pending",
          "pass",
          "fail",
          "conditional",
          null,
        ],
        default: null,
      },

      totalFindings: {
        type: Number,
        default: 0,
        min: 0,
      },

      openFindings: {
        type: Number,
        default: 0,
        min: 0,
      },

      criticalFindings: {
        type: Number,
        default: 0,
        min: 0,
      },

      openCorrectiveActions: {
        type: Number,
        default: 0,
        min: 0,
      },

      resolvedCorrectiveActions: {
        type: Number,
        default: 0,
        min: 0,
      },
    },

    // ============================================================
    // CERTIFICATION
    // ============================================================

    certification: {
      status: {
        type: String,
        enum: [
          "not_certified",
          "pending",
          "active",
          "expired",
          "revoked",
        ],
        default: "not_certified",
      },

      certificate: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Certificate",
      },

      certificateNumber: {
        type: String,
        trim: true,
      },

      issuedAt: {
        type: Date,
      },

      validUntil: {
        type: Date,
      },
    },

    // ============================================================
    // BUSINESS STATUS
    // ============================================================

    status: {
      type: String,
      enum: [
        "prospect",
        "active",
        "audit_pending",
        "audit_in_progress",
        "certified",
        "inactive",
        "suspended",
        "blacklisted",
      ],
      default: "prospect",
      index: true,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    // ============================================================
    // SOFT DELETE
    // ============================================================

    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },

    deletedAt: {
      type: Date,
      default: null,
    },

    // ============================================================
    // PRIORITY
    // ============================================================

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

    // ============================================================
    // ACCOUNT MANAGEMENT
    // ============================================================

    accountManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    accountManagerName: {
      type: String,
      trim: true,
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

    notes: {
      type: String,
      trim: true,
    },

    internalNotes: {
      type: String,
      trim: true,
    },

    // ============================================================
    // MARKETING / SOURCE
    // ============================================================

    source: {
      type: String,
      enum: [
        "website",
        "referral",
        "social_media",
        "advertisement",
        "direct",
        "admin",
        "other",
      ],
      default: "website",
    },

    referralName: {
      type: String,
      trim: true,
    },

    // ============================================================
    // LOGO / IMAGES
    // ============================================================

    logo: {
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

    images: [
      {
        url: {
          type: String,
          trim: true,
        },

        publicId: {
          type: String,
          trim: true,
        },

        title: {
          type: String,
          trim: true,
        },

        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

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

restaurantSchema.index({
  name: 1,
  "address.city": 1,
});

restaurantSchema.index({
  "address.city": 1,
  status: 1,
});

restaurantSchema.index({
  "address.state": 1,
  status: 1,
});

restaurantSchema.index({
  status: 1,
  createdAt: -1,
});

restaurantSchema.index({
  isActive: 1,
  createdAt: -1,
});

restaurantSchema.index({
  auditStatus: 1,
  nextAuditDate: 1,
});

restaurantSchema.index({
  accountManager: 1,
  status: 1,
});

restaurantSchema.index({
  clientUser: 1,
});

restaurantSchema.index({
  assignedAuditor: 1,
  auditStatus: 1,
});

restaurantSchema.index({
  assignedAuditor: 1,
  createdAt: -1,
});

restaurantSchema.index({
  "auditRequest.status": 1,
  "auditRequest.priority": 1,
  createdAt: -1,
});

restaurantSchema.index({
  "auditRequest.requestNumber": 1,
});

restaurantSchema.index({
  "certification.status": 1,
  "certification.validUntil": 1,
});

restaurantSchema.index({
  "contactPerson.email": 1,
});

// ================================================================
// PRE-VALIDATE
// ================================================================
//
// IMPORTANT:
// This is intentionally a synchronous Mongoose middleware.
// Do NOT use function(next) or next() here.
// ================================================================

restaurantSchema.pre(
  "validate",
  function () {
    // ------------------------------------------------------------
    // KEEP NAME ALIASES IN SYNC
    // ------------------------------------------------------------

    if (
      !this.name &&
      this.restaurantName
    ) {
      this.name =
        this.restaurantName;
    }

    if (
      !this.restaurantName &&
      this.name
    ) {
      this.restaurantName =
        this.name;
    }

    // ------------------------------------------------------------
    // BUILD FULL ADDRESS
    // ------------------------------------------------------------

    if (this.address) {
      const parts = [
        this.address.line1,
        this.address.line2,
        this.address.area,
        this.address.city,
        this.address.state,
        this.address.pincode,
        this.address.country,
      ].filter(Boolean);

      if (
        !this.address.fullAddress &&
        parts.length
      ) {
        this.address.fullAddress =
          parts.join(", ");
      }

      if (
        !this.restaurantAddress
      ) {
        this.restaurantAddress =
          this.address.fullAddress ||
          this.address.line1 ||
          "";
      }
    }

    // ------------------------------------------------------------
    // KEEP AUDIT COUNTERS VALID
    // ------------------------------------------------------------

    if (
      this.completedAudits >
      this.totalAudits
    ) {
      this.completedAudits =
        this.totalAudits;
    }

    // ------------------------------------------------------------
    // KEEP ESTIMATED TOTAL CONSISTENT
    // ------------------------------------------------------------

    if (
      typeof this.estimatedAuditAmount ===
        "number" &&
      (!this.estimatedTotal ||
        this.estimatedTotal === 0)
    ) {
      this.estimatedTotal =
        this.estimatedAuditAmount;
    }

    // ------------------------------------------------------------
    // SYNC CONTACT PERSON
    // ------------------------------------------------------------

    if (this.contactPerson) {
      if (
        !this.contactPerson.name &&
        this.ownerName
      ) {
        this.contactPerson.name =
          this.ownerName;
      }

      if (
        !this.ownerName &&
        this.contactPerson.name
      ) {
        this.ownerName =
          this.contactPerson.name;
      }

      if (
        !this.contactPerson.email &&
        this.email
      ) {
        this.contactPerson.email =
          this.email;
      }

      if (
        !this.email &&
        this.contactPerson.email
      ) {
        this.email =
          this.contactPerson.email;
      }

      if (
        !this.contactPerson.phone &&
        this.phone
      ) {
        this.contactPerson.phone =
          this.phone;
      }

      if (
        !this.phone &&
        this.contactPerson.phone
      ) {
        this.phone =
          this.contactPerson.phone;
      }
    }

    // ------------------------------------------------------------
    // SYNC PRIMARY AUDITOR INFORMATION
    // ------------------------------------------------------------

    if (!this.assignedAuditor) {
      this.assignedAuditorName =
        undefined;

      this.assignedAuditorEmail =
        undefined;

      this.assignedAuditorId =
        undefined;

      this.assignedBy =
        undefined;

      this.assignedByName =
        undefined;

      this.assignedAt =
        undefined;
    }

    // ------------------------------------------------------------
    // SYNC AUDIT REQUEST SERVICES
    // ------------------------------------------------------------

    if (
      this.auditRequest &&
      Array.isArray(
        this.auditRequest.services
      )
    ) {
      this.requestedServices =
        this.auditRequest.services;
    }

    // ------------------------------------------------------------
    // SYNC AUDIT REQUEST PRIORITY
    // ------------------------------------------------------------

    if (
      this.auditRequest?.priority
    ) {
      this.priority =
        this.auditRequest.priority;
    }
  }
);

// ================================================================
// PRE-SAVE
// ================================================================
//
// IMPORTANT:
// This is intentionally a synchronous Mongoose middleware.
// Do NOT use function(next) or next() here.
// ================================================================

restaurantSchema.pre(
  "save",
  function () {
    // ------------------------------------------------------------
    // CERTIFICATION EXPIRY
    // ------------------------------------------------------------

    if (
      this.certification &&
      this.certification.validUntil &&
      new Date() >
        new Date(
          this.certification.validUntil
        ) &&
      this.certification.status ===
        "active"
    ) {
      this.certification.status =
        "expired";
    }

    // ------------------------------------------------------------
    // AUTOMATIC CERTIFIED STATUS
    // ------------------------------------------------------------

    if (
      this.certification &&
      this.certification.status ===
        "active"
    ) {
      if (
        this.status === "active" ||
        this.status ===
          "audit_pending" ||
        this.status ===
          "audit_in_progress"
      ) {
        this.status =
          "certified";
      }
    }

    // ------------------------------------------------------------
    // AUDITOR ASSIGNMENT STATUS
    // ------------------------------------------------------------

    if (
      this.assignedAuditor &&
      this.auditStatus ===
        "not_started"
    ) {
      this.auditStatus =
        "assigned";
    }

    // ------------------------------------------------------------
    // AUDIT STATUS → BUSINESS STATUS
    // ------------------------------------------------------------

    if (
      this.auditStatus ===
        "in_progress" &&
      this.status !==
        "certified"
    ) {
      this.status =
        "audit_in_progress";
    }

    if (
      this.auditStatus ===
        "pending" &&
      this.status !==
        "certified"
    ) {
      this.status =
        "audit_pending";
    }

    // ------------------------------------------------------------
    // SOFT DELETE
    // ------------------------------------------------------------

    if (this.isDeleted) {
      this.isActive = false;

      if (!this.deletedAt) {
        this.deletedAt =
          new Date();
      }
    }

    if (
      !this.isDeleted &&
      this.status !==
        "inactive"
    ) {
      this.isActive = true;
    }
  }
);

// ================================================================
// MODEL
// ================================================================

const Restaurant =
  mongoose.models.Restaurant ||
  mongoose.model(
    "Restaurant",
    restaurantSchema
  );

export default Restaurant;
