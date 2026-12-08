
import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    paymentNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    transactionId: { type: String, trim: true, index: true },

    invoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Invoice",
      required: function () {
        return this.paymentType !== "course";
      },
      index: true,
    },
    invoiceNumber: { type: String, trim: true },

    restaurant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: function () {
        return this.paymentType !== "course";
      },
      index: true,
    },
    restaurantName: { type: String, trim: true },

    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, trim: true, lowercase: true },
    customerPhone: { type: String, trim: true },

    audit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Audit",
      index: true,
    },
    auditNumber: { type: String, trim: true },

    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      default: null,
      index: true,
    },
    courseEnrollment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseEnrollment",
      default: null,
      index: true,
    },
    courseTitle: { type: String, trim: true, default: "" },

    paymentType: {
      type: String,
      enum: ["audit", "course", "certificate", "service", "other"],
      default: "audit",
      index: true,
    },

    paymentMethod: {
      type: String,
      enum: [
        "cash",
        "upi",
        "card",
        "bank_transfer",
        "net_banking",
        "cheque",
        "razorpay",
        "stripe",
        "paypal",
        "online",
        "other",
      ],
      required: true,
      index: true,
    },

    gateway: {
      type: String,
      enum: [
        "razorpay",
        "stripe",
        "paypal",
        "cashfree",
        "phonepe",
        "paytm",
        "other",
        null,
      ],
      default: null,
    },
    gatewayOrderId: { type: String, trim: true, index: true },
    gatewayPaymentId: { type: String, trim: true, index: true },
    gatewaySignature: { type: String, trim: true },
    gatewayResponse: { type: mongoose.Schema.Types.Mixed },

    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR", uppercase: true, trim: true },
    baseAmount: { type: Number, default: 0, min: 0 },
    processingFee: { type: Number, default: 0, min: 0 },
    taxOnProcessingFee: { type: Number, default: 0, min: 0 },

    status: {
      type: String,
      enum: [
        "pending",
        "processing",
        "successful",
        "failed",
        "cancelled",
        "refunded",
        "partially_refunded",
      ],
      default: "pending",
      index: true,
    },
    failureReason: { type: String, trim: true },
    cancellationReason: { type: String, trim: true },

    refund: {
      isRefunded: { type: Boolean, default: false },
      amount: { type: Number, default: 0, min: 0 },
      reason: { type: String, trim: true },
      refundedAt: { type: Date },
      refundedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      refundedByName: { type: String, trim: true },
      gatewayRefundId: { type: String, trim: true },
    },

    paymentDate: { type: Date, default: Date.now, index: true },
    processedAt: { type: Date },

    receipt: {
      generated: { type: Boolean, default: false },
      receiptNumber: { type: String, trim: true },
      fileName: { type: String, trim: true },
      fileUrl: { type: String, trim: true },
      publicId: { type: String, trim: true },
      storageProvider: {
        type: String,
        enum: ["local", "cloudinary", "s3", "other", null],
        default: "local",
      },
      generatedAt: { type: Date },
    },

    notes: { type: String, trim: true },
    internalNotes: { type: String, trim: true },

    receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    receivedByName: { type: String, trim: true },
    receivedByRole: {
      type: String,
      enum: ["superadmin", "admin", "auditor"],
    },

    isVerified: { type: Boolean, default: false, index: true },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    verifiedByName: { type: String, trim: true },
    verifiedAt: { type: Date },
    verificationNotes: { type: String, trim: true },

    source: {
      type: String,
      enum: [
        "website",
        "admin",
        "superadmin",
        "auditor",
        "api",
        "gateway",
        "other",
      ],
      default: "admin",
    },

    metadata: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
);

paymentSchema.index({ invoice: 1, createdAt: -1 });
paymentSchema.index({ restaurant: 1, createdAt: -1 });
paymentSchema.index({ audit: 1, createdAt: -1 });
paymentSchema.index({ course: 1, createdAt: -1 });
paymentSchema.index({ courseEnrollment: 1, createdAt: -1 });
paymentSchema.index({ status: 1, paymentDate: -1 });
paymentSchema.index({ paymentMethod: 1, paymentDate: -1 });
paymentSchema.index({ gateway: 1, gatewayPaymentId: 1 });
paymentSchema.index({ customerEmail: 1, createdAt: -1 });

paymentSchema.pre("validate", function () {
  if ((!this.baseAmount || this.baseAmount === 0) && this.amount > 0) {
    this.baseAmount = this.amount;
  }

  if (this.refund && this.refund.amount > this.amount) {
    throw (
      new Error("Refund amount cannot be greater than payment amount.")
    );
  }

  if (this.paymentType === "course" && !this.course) {
    throw (new Error("Course is required for course payments."));
  }

  return;
});

paymentSchema.pre("save", function () {
  if (this.status === "successful" && !this.processedAt) {
    this.processedAt = new Date();
  }

  if (this.refund && this.refund.isRefunded) {
    if (this.refund.amount >= this.amount) {
      this.status = "refunded";
    } else if (this.refund.amount > 0) {
      this.status = "partially_refunded";
    }

    if (!this.refund.refundedAt) {
      this.refund.refundedAt = new Date();
    }
  }

  if (
    this.status === "successful" &&
    this.receivedBy &&
    !this.isVerified &&
    this.paymentMethod === "cash"
  ) {
    this.isVerified = true;
    this.verifiedAt = new Date();
    this.verifiedBy = this.receivedBy;
    this.verifiedByName = this.receivedByName;
  }

  return;
});

const Payment =
  mongoose.models.Payment || mongoose.model("Payment", paymentSchema);

export default Payment;


























// import mongoose from "mongoose";

// const paymentSchema = new mongoose.Schema(
//   {
//     // ============================================================
//     // PAYMENT IDENTIFICATION
//     // ============================================================
//     paymentNumber: {
//       type: String,
//       required: true,
//       unique: true,
//       trim: true,
//       index: true,
//     },

//     transactionId: {
//       type: String,
//       trim: true,
//       index: true,
//     },

//     // ============================================================
//     // INVOICE
//     // ============================================================
//     invoice: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "Invoice",
//       required: true,
//       index: true,
//     },

//     invoiceNumber: {
//       type: String,
//       trim: true,
//     },

//     // ============================================================
//     // RESTAURANT / CUSTOMER
//     // ============================================================
//     restaurant: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "Restaurant",
//       required: true,
//       index: true,
//     },

//     restaurantName: {
//       type: String,
//       trim: true,
//     },

//     customerName: {
//       type: String,
//       required: true,
//       trim: true,
//     },

//     customerEmail: {
//       type: String,
//       trim: true,
//       lowercase: true,
//     },

//     customerPhone: {
//       type: String,
//       trim: true,
//     },

//     // ============================================================
//     // AUDIT
//     // ============================================================
//     audit: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "Audit",
//       index: true,
//     },

//     auditNumber: {
//       type: String,
//       trim: true,
//     },

//     // ============================================================
//     // PAYMENT TYPE
//     // ============================================================
//     paymentType: {
//       type: String,
//       enum: [
//         "audit",
//         "course",
//         "certificate",
//         "service",
//         "other",
//       ],
//       default: "audit",
//       index: true,
//     },

//     // ============================================================
//     // PAYMENT METHOD
//     // ============================================================
//     paymentMethod: {
//       type: String,
//       enum: [
//         "cash",
//         "upi",
//         "card",
//         "bank_transfer",
//         "net_banking",
//         "cheque",
//         "razorpay",
//         "stripe",
//         "paypal",
//         "online",
//         "other",
//       ],
//       required: true,
//       index: true,
//     },

//     // ============================================================
//     // PAYMENT GATEWAY
//     // ============================================================
//     gateway: {
//       type: String,
//       enum: [
//         "razorpay",
//         "stripe",
//         "paypal",
//         "cashfree",
//         "phonepe",
//         "paytm",
//         "other",
//         null,
//       ],
//       default: null,
//     },

//     gatewayOrderId: {
//       type: String,
//       trim: true,
//       index: true,
//     },

//     gatewayPaymentId: {
//       type: String,
//       trim: true,
//       index: true,
//     },

//     gatewaySignature: {
//       type: String,
//       trim: true,
//     },

//     gatewayResponse: {
//       type: mongoose.Schema.Types.Mixed,
//     },

//     // ============================================================
//     // AMOUNT
//     // ============================================================
//     amount: {
//       type: Number,
//       required: true,
//       min: 0,
//     },

//     currency: {
//       type: String,
//       default: "INR",
//       uppercase: true,
//       trim: true,
//     },

//     // Amount before processing fees
//     baseAmount: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     processingFee: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     taxOnProcessingFee: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     // ============================================================
//     // PAYMENT STATUS
//     // ============================================================
//     status: {
//       type: String,
//       enum: [
//         "pending",
//         "processing",
//         "successful",
//         "failed",
//         "cancelled",
//         "refunded",
//         "partially_refunded",
//       ],
//       default: "pending",
//       index: true,
//     },

//     failureReason: {
//       type: String,
//       trim: true,
//     },

//     cancellationReason: {
//       type: String,
//       trim: true,
//     },

//     // ============================================================
//     // REFUND
//     // ============================================================
//     refund: {
//       isRefunded: {
//         type: Boolean,
//         default: false,
//       },

//       amount: {
//         type: Number,
//         default: 0,
//         min: 0,
//       },

//       reason: {
//         type: String,
//         trim: true,
//       },

//       refundedAt: {
//         type: Date,
//       },

//       refundedBy: {
//         type: mongoose.Schema.Types.ObjectId,
//         ref: "User",
//       },

//       refundedByName: {
//         type: String,
//         trim: true,
//       },

//       gatewayRefundId: {
//         type: String,
//         trim: true,
//       },
//     },

//     // ============================================================
//     // PAYMENT DATE
//     // ============================================================
//     paymentDate: {
//       type: Date,
//       default: Date.now,
//       index: true,
//     },

//     processedAt: {
//       type: Date,
//     },

//     // ============================================================
//     // RECEIPT
//     // ============================================================
//     receipt: {
//       generated: {
//         type: Boolean,
//         default: false,
//       },

//       receiptNumber: {
//         type: String,
//         trim: true,
//       },

//       fileName: {
//         type: String,
//         trim: true,
//       },

//       fileUrl: {
//         type: String,
//         trim: true,
//       },

//       publicId: {
//         type: String,
//         trim: true,
//       },

//       storageProvider: {
//         type: String,
//         enum: [
//           "local",
//           "cloudinary",
//           "s3",
//           "other",
//           null,
//         ],
//         default: "local",
//       },

//       generatedAt: {
//         type: Date,
//       },
//     },

//     // ============================================================
//     // NOTES
//     // ============================================================
//     notes: {
//       type: String,
//       trim: true,
//     },

//     internalNotes: {
//       type: String,
//       trim: true,
//     },

//     // ============================================================
//     // CREATED / RECEIVED BY
//     // ============================================================
//     receivedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//     },

//     receivedByName: {
//       type: String,
//       trim: true,
//     },

//     receivedByRole: {
//       type: String,
//       enum: [
//         "superadmin",
//         "admin",
//         "auditor",
//       ],
//     },

//     // ============================================================
//     // VERIFICATION
//     // ============================================================
//     isVerified: {
//       type: Boolean,
//       default: false,
//       index: true,
//     },

//     verifiedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//     },

//     verifiedByName: {
//       type: String,
//       trim: true,
//     },

//     verifiedAt: {
//       type: Date,
//     },

//     verificationNotes: {
//       type: String,
//       trim: true,
//     },

//     // ============================================================
//     // PAYMENT SOURCE
//     // ============================================================
//     source: {
//       type: String,
//       enum: [
//         "website",
//         "admin",
//         "superadmin",
//         "auditor",
//         "api",
//         "gateway",
//         "other",
//       ],
//       default: "admin",
//     },

//     // ============================================================
//     // METADATA
//     // ============================================================
//     metadata: {
//       type: mongoose.Schema.Types.Mixed,
//     },
//   },
//   {
//     timestamps: true,
//   }
// );

// // ================================================================
// // INDEXES
// // ================================================================

// paymentSchema.index({
//   invoice: 1,
//   createdAt: -1,
// });

// paymentSchema.index({
//   restaurant: 1,
//   createdAt: -1,
// });

// paymentSchema.index({
//   audit: 1,
//   createdAt: -1,
// });

// paymentSchema.index({
//   status: 1,
//   paymentDate: -1,
// });

// paymentSchema.index({
//   paymentMethod: 1,
//   paymentDate: -1,
// });

// paymentSchema.index({
//   gateway: 1,
//   gatewayPaymentId: 1,
// });

// paymentSchema.index({
//   customerEmail: 1,
//   createdAt: -1,
// });

// // ================================================================
// // PRE-VALIDATE
// // ================================================================

// paymentSchema.pre("validate", function (next) {
//   // If base amount is not explicitly provided,
//   // use the payment amount.
//   if (
//     (!this.baseAmount || this.baseAmount === 0) &&
//     this.amount > 0
//   ) {
//     this.baseAmount = this.amount;
//   }

//   // Prevent refund amount from exceeding payment amount.
//   if (
//     this.refund &&
//     this.refund.amount > this.amount
//   ) {
//     return next(
//       new Error(
//         "Refund amount cannot be greater than payment amount."
//       )
//     );
//   }

//   next();
// });

// // ================================================================
// // PRE-SAVE
// // ================================================================

// paymentSchema.pre("save", function (next) {
//   // Automatically set processedAt when payment succeeds.
//   if (
//     this.status === "successful" &&
//     !this.processedAt
//   ) {
//     this.processedAt = new Date();
//   }

//   // Automatically set refund status.
//   if (
//     this.refund &&
//     this.refund.isRefunded
//   ) {
//     if (
//       this.refund.amount >= this.amount
//     ) {
//       this.status = "refunded";
//     } else if (
//       this.refund.amount > 0
//     ) {
//       this.status = "partially_refunded";
//     }

//     if (!this.refund.refundedAt) {
//       this.refund.refundedAt = new Date();
//     }
//   }

//   // Automatically mark successful manual payments as verified
//   // when an authorized staff member receives them.
//   if (
//     this.status === "successful" &&
//     this.receivedBy &&
//     !this.isVerified &&
//     this.paymentMethod === "cash"
//   ) {
//     this.isVerified = true;
//     this.verifiedAt = new Date();
//     this.verifiedBy = this.receivedBy;
//     this.verifiedByName = this.receivedByName;
//   }

//   next();
// });

// // ================================================================
// // MODEL
// // ================================================================

// const Payment =
//   mongoose.models.Payment ||
//   mongoose.model("Payment", paymentSchema);

// export default Payment;