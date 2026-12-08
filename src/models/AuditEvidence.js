import mongoose from "mongoose";

/*
|--------------------------------------------------------------------------
| AUDIT EVIDENCE SCHEMA
|--------------------------------------------------------------------------
*/

const auditEvidenceSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | EVIDENCE NUMBER
    |--------------------------------------------------------------------------
    */

    evidenceNumber: {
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
    |
    | Optional.
    | Evidence can belong to a specific audit question.
    |
    */

    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuditQuestion",
      default: null,
      index: true,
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
    |
    | These values MUST match the Auditor Evidence frontend.
    |
    | general
    | food_safety
    | hygiene
    | equipment
    | documentation
    |
    */

    category: {
      type: String,
      enum: [
        "general",
        "food_safety",
        "hygiene",
        "equipment",
        "documentation",
      ],
      default: "general",
      index: true,
    },

    categoryName: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | EVIDENCE TYPE
    |--------------------------------------------------------------------------
    */

    type: {
      type: String,
      enum: [
        "image",
        "video",
        "document",
        "pdf",
        "audio",
        "other",
      ],
      required: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | TITLE / DESCRIPTION
    |--------------------------------------------------------------------------
    */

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

    /*
    |--------------------------------------------------------------------------
    | FILE INFORMATION
    |--------------------------------------------------------------------------
    */

    originalFileName: {
      type: String,
      trim: true,
      default: "",
    },

    fileName: {
      type: String,
      trim: true,
      default: "",
    },

    mimeType: {
      type: String,
      trim: true,
      default: "",
    },

    fileSize: {
      type: Number,
      default: 0,
      min: 0,
    },

    fileExtension: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | STORAGE
    |--------------------------------------------------------------------------
    */

    storageProvider: {
      type: String,
      enum: [
        "local",
        "cloudinary",
        "s3",
        "other",
      ],
      default: "local",
      index: true,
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

    storagePath: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | THUMBNAIL
    |--------------------------------------------------------------------------
    */

    thumbnailUrl: {
      type: String,
      trim: true,
      default: "",
    },

    thumbnailPublicId: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | IMAGE / VIDEO DETAILS
    |--------------------------------------------------------------------------
    */

    width: {
      type: Number,
      default: null,
      min: 0,
    },

    height: {
      type: Number,
      default: null,
      min: 0,
    },

    duration: {
      type: Number,
      default: null,
      min: 0,
    },

    /*
    |--------------------------------------------------------------------------
    | UPLOADED BY
    |--------------------------------------------------------------------------
    */

    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    uploadedByName: {
      type: String,
      trim: true,
      default: "",
    },

    uploadedByRole: {
      type: String,
      enum: [
        "superadmin",
        "admin",
        "auditor",
      ],
      required: true,
    },

    uploadedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | EVIDENCE STATUS
    |--------------------------------------------------------------------------
    */

    status: {
      type: String,
      enum: [
        "pending",
        "uploaded",
        "verified",
        "rejected",
        "deleted",
      ],
      default: "uploaded",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | VERIFICATION
    |--------------------------------------------------------------------------
    */

    isVerified: {
      type: Boolean,
      default: false,
      index: true,
    },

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

    verifiedAt: {
      type: Date,
      default: null,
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
    | GPS / CAPTURE INFORMATION
    |--------------------------------------------------------------------------
    */

    capturedAt: {
      type: Date,
      default: null,
    },

    location: {
      latitude: {
        type: Number,
        default: null,
      },

      longitude: {
        type: Number,
        default: null,
      },

      accuracy: {
        type: Number,
        default: null,
        min: 0,
      },
    },

    /*
    |--------------------------------------------------------------------------
    | DEVICE INFORMATION
    |--------------------------------------------------------------------------
    */

    device: {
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
    | FILE HASH
    |--------------------------------------------------------------------------
    |
    | SHA-256 or another hash can be stored here for file integrity.
    |
    */

    fileHash: {
      type: String,
      trim: true,
      default: "",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | REMARKS
    |--------------------------------------------------------------------------
    |
    | Used directly by the Auditor Evidence page.
    |
    */

    remarks: {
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
    | EXTRA DATA
    |--------------------------------------------------------------------------
    */

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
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

// All evidence for an audit
auditEvidenceSchema.index({
  audit: 1,
  createdAt: -1,
});

// Active/non-deleted evidence for an audit
auditEvidenceSchema.index({
  audit: 1,
  status: 1,
  createdAt: -1,
});

// Evidence for a specific question
auditEvidenceSchema.index({
  question: 1,
  createdAt: -1,
});

// Evidence uploaded by a user
auditEvidenceSchema.index({
  uploadedBy: 1,
  createdAt: -1,
});

// Evidence by category
auditEvidenceSchema.index({
  category: 1,
  createdAt: -1,
});

// Evidence for audit + category
auditEvidenceSchema.index({
  audit: 1,
  category: 1,
  createdAt: -1,
});

// Evidence verification
auditEvidenceSchema.index({
  status: 1,
  isVerified: 1,
});

// Restaurant evidence
auditEvidenceSchema.index({
  restaurant: 1,
  createdAt: -1,
});

// Restaurant + category
auditEvidenceSchema.index({
  restaurant: 1,
  category: 1,
  createdAt: -1,
});

/*
|--------------------------------------------------------------------------
| MODEL
|--------------------------------------------------------------------------
*/

const AuditEvidence =
  mongoose.models.AuditEvidence ||
  mongoose.model(
    "AuditEvidence",
    auditEvidenceSchema
  );

export default AuditEvidence;