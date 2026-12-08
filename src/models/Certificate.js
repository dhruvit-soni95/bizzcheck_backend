
import mongoose from "mongoose";

const certificateSchema = new mongoose.Schema(
  {
    certificateType: {
      type: String,
      enum: ["audit", "course"],
      default: "audit",
      required: true,
      index: true,
    },

    certificateNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    audit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Audit",
      required: function () {
        return this.certificateType === "audit";
      },
      default: null,
    },
    auditNumber: { type: String, trim: true, default: "" },

    restaurant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: function () {
        return this.certificateType === "audit";
      },
      default: null,
      index: true,
    },
    restaurantName: {
      type: String,
      required: function () {
        return this.certificateType === "audit";
      },
      trim: true,
      default: "",
    },
    restaurantAddress: { type: String, trim: true, default: "" },

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuditCategory",
      default: null,
    },
    categoryName: { type: String, trim: true, default: "" },

    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: function () {
        return this.certificateType === "course";
      },
      default: null,
      index: true,
    },
    courseEnrollment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseEnrollment",
      required: function () {
        return this.certificateType === "course";
      },
      default: null,
      index: true,
    },
    courseTitle: { type: String, trim: true, default: "" },

    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    studentName: { type: String, trim: true, default: "" },
    studentEmail: { type: String, trim: true, lowercase: true, default: "" },

    title: {
      type: String,
      trim: true,
      default: "Restaurant Audit Certificate",
    },
    subtitle: { type: String, trim: true, default: "" },
    statement: {
      type: String,
      trim: true,
      default:
        "This certificate confirms that the above-mentioned restaurant has successfully completed a BizzCheck audit.",
    },

    result: {
      type: String,
      enum: ["pass", "fail", "conditional"],
      required: function () {
        return this.certificateType === "audit";
      },
    },
    score: { type: Number, default: 0, min: 0 },
    maximumScore: { type: Number, default: 0, min: 0 },
    percentage: { type: Number, default: 0, min: 0, max: 100 },

    issuedAt: { type: Date, default: Date.now, index: true },
    validFrom: { type: Date, default: Date.now, index: true },
    validUntil: { type: Date, default: null, index: true },
    validityPeriodMonths: { type: Number, default: 12, min: 0 },

    completedAt: { type: Date, default: null },

    status: {
      type: String,
      enum: [
        "draft",
        "generated",
        "issued",
        "active",
        "expired",
        "revoked",
        "cancelled",
      ],
      default: "draft",
      index: true,
    },

    verificationCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    verificationUrl: { type: String, trim: true, default: "" },
    qrCode: { type: String, trim: true, default: "" },

    pdf: {
      generated: { type: Boolean, default: false },
      fileName: { type: String, trim: true, default: "" },
      fileUrl: { type: String, trim: true, default: "" },
      publicId: { type: String, trim: true, default: "" },
      storageProvider: {
        type: String,
        enum: ["local", "cloudinary", "s3", "other"],
        default: "local",
      },
      generatedAt: { type: Date, default: null },
    },

    emailDelivery: {
      sent: { type: Boolean, default: false },
      sentTo: { type: String, trim: true, lowercase: true, default: "" },
      sentAt: { type: Date, default: null },
      messageId: { type: String, trim: true, default: "" },
      lastError: { type: String, trim: true, default: "" },
    },

    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: function () {
        return this.certificateType === "audit";
      },
      default: null,
      index: true,
    },
    generatedByName: { type: String, trim: true, default: "" },
    generatedByRole: {
      type: String,
      enum: ["superadmin", "admin"],
      required: function () {
        return this.certificateType === "audit";
      },
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    approvedByName: { type: String, trim: true, default: "" },
    approvedAt: { type: Date, default: null },

    signatures: {
      auditor: {
        name: { type: String, trim: true, default: "" },
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          default: null,
        },
        signatureUrl: { type: String, trim: true, default: "" },
        signedAt: { type: Date, default: null },
      },
      authorizedPerson: {
        name: { type: String, trim: true, default: "" },
        signatureUrl: { type: String, trim: true, default: "" },
        signedAt: { type: Date, default: null },
      },
      organization: {
        name: { type: String, trim: true, default: "Bizzcheck" },
        signatureUrl: { type: String, trim: true, default: "" },
        signedAt: { type: Date, default: null },
      },
    },

    revokedAt: { type: Date, default: null },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    revokedByName: { type: String, trim: true, default: "" },
    revocationReason: { type: String, trim: true, default: "" },

    notes: { type: String, trim: true, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

certificateSchema.index(
  { audit: 1 },
  {
    unique: true,
    partialFilterExpression: { audit: { $type: "objectId" } },
  }
);

certificateSchema.index(
  { courseEnrollment: 1 },
  {
    unique: true,
    partialFilterExpression: {
      courseEnrollment: { $type: "objectId" },
    },
  }
);

certificateSchema.index({ restaurant: 1, status: 1, issuedAt: -1 });
certificateSchema.index({ validUntil: 1, status: 1 });
certificateSchema.index({ result: 1, status: 1 });
certificateSchema.index({ generatedBy: 1, createdAt: -1 });
certificateSchema.index({ studentEmail: 1, issuedAt: -1 });

certificateSchema.pre("save", function () {
  if (
    this.validFrom &&
    this.validityPeriodMonths > 0 &&
    !this.validUntil
  ) {
    const validUntil = new Date(this.validFrom);
    validUntil.setMonth(
      validUntil.getMonth() + this.validityPeriodMonths
    );
    this.validUntil = validUntil;
  }

  if (this.certificateType === "course") {
    if (!this.studentName || !this.studentEmail || !this.course) {
      throw (
        new Error(
          "Student name, student email and course are required for course certificates."
        )
      );
    }

    if (!this.completedAt) {
      this.completedAt = new Date();
    }

    if (!this.title || this.title === "Restaurant Audit Certificate") {
      this.title = "Certificate of Completion";
    }

    if (!this.status || this.status === "draft") {
      this.status = "issued";
    }
  }

  return;
});

const Certificate =
  mongoose.models.Certificate ||
  mongoose.model("Certificate", certificateSchema);

export default Certificate;



























// import mongoose from "mongoose";

// const certificateSchema = new mongoose.Schema(
//   {
//     /*
//     |--------------------------------------------------------------------------
//     | CERTIFICATE NUMBER
//     |--------------------------------------------------------------------------
//     */

//     certificateNumber: {
//       type: String,
//       required: true,
//       unique: true,
//       trim: true,
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | AUDIT
//     |--------------------------------------------------------------------------
//     */

//     audit: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "Audit",
//       required: true,
//       unique: true,
//       index: true,
//     },

//     auditNumber: {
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
//       required: true,
//       trim: true,
//     },

//     restaurantAddress: {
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
//     },

//     categoryName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | CERTIFICATE TITLE
//     |--------------------------------------------------------------------------
//     */

//     title: {
//       type: String,
//       trim: true,
//       default:
//         "Restaurant Audit Certificate",
//     },

//     subtitle: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | CERTIFICATION STATEMENT
//     |--------------------------------------------------------------------------
//     */

//     statement: {
//       type: String,
//       trim: true,
//       default:
//         "This certificate confirms that the above-mentioned restaurant has successfully completed a BizzCheck audit.",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | AUDIT RESULT
//     |--------------------------------------------------------------------------
//     */

//     result: {
//       type: String,
//       enum: [
//         "pass",
//         "fail",
//         "conditional",
//       ],
//       required: true,
//       index: true,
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
//     | ISSUE / CERTIFICATION DATE
//     |--------------------------------------------------------------------------
//     */

//     issuedAt: {
//       type: Date,
//       default: Date.now,
//       index: true,
//     },

//     validFrom: {
//       type: Date,
//       default: Date.now,
//       index: true,
//     },

//     validUntil: {
//       type: Date,
//       default: null,
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | VALIDITY
//     |--------------------------------------------------------------------------
//     */

//     validityPeriodMonths: {
//       type: Number,
//       default: 12,
//       min: 0,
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
//         "generated",
//         "issued",
//         "active",
//         "expired",
//         "revoked",
//         "cancelled",
//       ],
//       default: "draft",
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | VERIFICATION
//     |--------------------------------------------------------------------------
//     */

//     verificationCode: {
//       type: String,
//       required: true,
//       unique: true,
//       trim: true,
//       index: true,
//     },

//     verificationUrl: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     qrCode: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | PDF FILE
//     |--------------------------------------------------------------------------
//     */

//     pdf: {
//       generated: {
//         type: Boolean,
//         default: false,
//       },

//       fileName: {
//         type: String,
//         trim: true,
//         default: "",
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

//       storageProvider: {
//         type: String,
//         enum: [
//           "local",
//           "cloudinary",
//           "s3",
//           "other",
//         ],
//         default: "local",
//       },

//       generatedAt: {
//         type: Date,
//         default: null,
//       },
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | GENERATED BY
//     |--------------------------------------------------------------------------
//     */

//     generatedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       required: true,
//       index: true,
//     },

//     generatedByName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     generatedByRole: {
//       type: String,
//       enum: [
//         "superadmin",
//         "admin",
//       ],
//       required: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | APPROVAL
//     |--------------------------------------------------------------------------
//     */

//     approvedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     approvedByName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     approvedAt: {
//       type: Date,
//       default: null,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | SIGNATURES
//     |--------------------------------------------------------------------------
//     */

//     signatures: {
//       auditor: {
//         name: {
//           type: String,
//           trim: true,
//           default: "",
//         },

//         user: {
//           type: mongoose.Schema.Types.ObjectId,
//           ref: "User",
//           default: null,
//         },

//         signatureUrl: {
//           type: String,
//           trim: true,
//           default: "",
//         },

//         signedAt: {
//           type: Date,
//           default: null,
//         },
//       },

//       authorizedPerson: {
//         name: {
//           type: String,
//           trim: true,
//           default: "",
//         },

//         signatureUrl: {
//           type: String,
//           trim: true,
//           default: "",
//         },

//         signedAt: {
//           type: Date,
//           default: null,
//         },
//       },

//       organization: {
//         name: {
//           type: String,
//           trim: true,
//           default: "BizzCheck",
//         },

//         signatureUrl: {
//           type: String,
//           trim: true,
//           default: "",
//         },

//         signedAt: {
//           type: Date,
//           default: null,
//         },
//       },
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | REVOCATION
//     |--------------------------------------------------------------------------
//     */

//     revokedAt: {
//       type: Date,
//       default: null,
//     },

//     revokedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     revokedByName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     revocationReason: {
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
//     | EXTRA DATA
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

// /*
// |--------------------------------------------------------------------------
// | INDEXES
// |--------------------------------------------------------------------------
// */

// certificateSchema.index({
//   restaurant: 1,
//   status: 1,
//   issuedAt: -1,
// });

// certificateSchema.index({
//   validUntil: 1,
//   status: 1,
// });

// certificateSchema.index({
//   result: 1,
//   status: 1,
// });

// certificateSchema.index({
//   generatedBy: 1,
//   createdAt: -1,
// });

// /*
// |--------------------------------------------------------------------------
// | CALCULATE VALID UNTIL
// |--------------------------------------------------------------------------
// */

// certificateSchema.pre(
//   "save",
//   function (next) {
//     if (
//       this.validFrom &&
//       this.validityPeriodMonths > 0 &&
//       !this.validUntil
//     ) {
//       const validUntil =
//         new Date(
//           this.validFrom
//         );

//       validUntil.setMonth(
//         validUntil.getMonth() +
//           this.validityPeriodMonths
//       );

//       this.validUntil =
//         validUntil;
//     }

//     next();
//   }
// );

// /*
// |--------------------------------------------------------------------------
// | MODEL
// |--------------------------------------------------------------------------
// */

// const Certificate =
//   mongoose.models.Certificate ||
//   mongoose.model(
//     "Certificate",
//     certificateSchema
//   );

// export default Certificate;