import mongoose from "mongoose";

const invoiceSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | INVOICE IDENTIFICATION
    |--------------------------------------------------------------------------
    */

    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | CUSTOMER / RESTAURANT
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
      required: true,
      trim: true,
    },

    customerName: {
      type: String,
      trim: true,
      default: "",
    },

    customerEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    customerPhone: {
      type: String,
      trim: true,
      default: "",
    },

    billingAddress: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | AUDIT
    |--------------------------------------------------------------------------
    */

    audit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Audit",
      default: null,
      // index: true,
    },

    auditNumber: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | INVOICE TYPE
    |--------------------------------------------------------------------------
    */

    type: {
      type: String,
      enum: [
        "audit",
        "course",
        "certificate",
        "service",
        "other",
      ],
      default: "audit",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | LINE ITEMS
    |--------------------------------------------------------------------------
    */

    items: [
      {
        name: {
          type: String,
          required: true,
          trim: true,
        },

        description: {
          type: String,
          trim: true,
          default: "",
        },

        quantity: {
          type: Number,
          required: true,
          min: 1,
          default: 1,
        },

        unitPrice: {
          type: Number,
          required: true,
          min: 0,
          default: 0,
        },

        amount: {
          type: Number,
          required: true,
          min: 0,
          default: 0,
        },

        category: {
          type: String,
          trim: true,
          default: "",
        },

        referenceId: {
          type: mongoose.Schema.Types.ObjectId,
          default: null,
        },
      },
    ],

    /*
    |--------------------------------------------------------------------------
    | AMOUNTS
    |--------------------------------------------------------------------------
    */

    subtotal: {
      type: Number,
      default: 0,
      min: 0,
    },

    discount: {
      type: Number,
      default: 0,
      min: 0,
    },

    discountType: {
      type: String,
      enum: [
        "fixed",
        "percentage",
      ],
      default: "fixed",
    },

    discountPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    taxableAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    /*
    |--------------------------------------------------------------------------
    | TAX
    |--------------------------------------------------------------------------
    */

    cgstPercentage: {
      type: Number,
      default: 0,
      min: 0,
    },

    cgstAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    sgstPercentage: {
      type: Number,
      default: 0,
      min: 0,
    },

    sgstAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    igstPercentage: {
      type: Number,
      default: 0,
      min: 0,
    },

    igstAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalTax: {
      type: Number,
      default: 0,
      min: 0,
    },

    /*
    |--------------------------------------------------------------------------
    | TOTAL
    |--------------------------------------------------------------------------
    */

    totalAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    amountPaid: {
      type: Number,
      default: 0,
      min: 0,
    },

    amountDue: {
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
    | PAYMENT STATUS
    |--------------------------------------------------------------------------
    */

    paymentStatus: {
      type: String,
      enum: [
        "unpaid",
        "partially_paid",
        "paid",
        "overdue",
        "refunded",
        "cancelled",
      ],
      default: "unpaid",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | PAYMENT
    |--------------------------------------------------------------------------
    */

    payments: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Payment",
      },
    ],

    lastPaymentAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | DATES
    |--------------------------------------------------------------------------
    */

    issueDate: {
      type: Date,
      default: Date.now,
      index: true,
    },

    dueDate: {
      type: Date,
      default: null,
      index: true,
    },

    paidDate: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | INVOICE STATUS
    |--------------------------------------------------------------------------
    */

    status: {
      type: String,
      enum: [
        "draft",
        "issued",
        "sent",
        "paid",
        "overdue",
        "cancelled",
      ],
      default: "draft",
      index: true,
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

    terms: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | PDF
    |--------------------------------------------------------------------------
    */

    pdf: {
      generated: {
        type: Boolean,
        default: false,
      },

      fileName: {
        type: String,
        trim: true,
        default: "",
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

      storageProvider: {
        type: String,
        enum: [
          "local",
          "cloudinary",
          "s3",
          "other",
        ],
        default: "local",
      },

      generatedAt: {
        type: Date,
        default: null,
      },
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
      enum: [
        "superadmin",
        "admin",
      ],
      required: true,
    },

    /*
    |--------------------------------------------------------------------------
    | SENT INFORMATION
    |--------------------------------------------------------------------------
    */

    sentAt: {
      type: Date,
      default: null,
    },

    sentToEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | CANCELLATION
    |--------------------------------------------------------------------------
    */

    cancelledAt: {
      type: Date,
      default: null,
    },

    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    cancellationReason: {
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

invoiceSchema.index({
  restaurant: 1,
  createdAt: -1,
});

invoiceSchema.index({
  audit: 1,
});

invoiceSchema.index({
  paymentStatus: 1,
  dueDate: 1,
});

invoiceSchema.index({
  status: 1,
  createdAt: -1,
});

invoiceSchema.index({
  createdBy: 1,
  createdAt: -1,
});

/*
|--------------------------------------------------------------------------
| CALCULATE LINE ITEM AMOUNTS
|--------------------------------------------------------------------------
*/

invoiceSchema.pre(
  "save",
  function () {
    if (
      Array.isArray(this.items)
    ) {
      this.items.forEach(
        (item) => {
          item.amount =
            (Number(
              item.quantity
            ) || 0) *
            (Number(
              item.unitPrice
            ) || 0);
        }
      );
    }

    /*
     * Calculate subtotal.
     */

    this.subtotal =
      this.items.reduce(
        (total, item) =>
          total +
          (Number(
            item.amount
          ) || 0),
        0
      );

    /*
     * Calculate discount.
     */

    if (
      this.discountType ===
      "percentage"
    ) {
      this.discount =
        this.subtotal *
        (this.discountPercentage /
          100);
    }

    this.discount =
      Math.max(
        0,
        Math.min(
          this.discount,
          this.subtotal
        )
      );

    /*
     * Taxable amount.
     */

    this.taxableAmount =
      Math.max(
        0,
        this.subtotal -
          this.discount
      );

    /*
     * Calculate taxes.
     */

    this.cgstAmount =
      this.taxableAmount *
      (this.cgstPercentage / 100);

    this.sgstAmount =
      this.taxableAmount *
      (this.sgstPercentage / 100);

    this.igstAmount =
      this.taxableAmount *
      (this.igstPercentage / 100);

    this.totalTax =
      this.cgstAmount +
      this.sgstAmount +
      this.igstAmount;

    /*
     * Final total.
     */

    this.totalAmount =
      this.taxableAmount +
      this.totalTax;

    /*
     * Amount due.
     */

    this.amountDue =
      Math.max(
        0,
        this.totalAmount -
          this.amountPaid
      );

    /*
     * Payment status.
     */

    if (
      this.amountPaid >=
      this.totalAmount &&
      this.totalAmount > 0
    ) {
      this.paymentStatus =
        "paid";

      this.status =
        "paid";

      if (!this.paidDate) {
        this.paidDate =
          new Date();
      }
    } else if (
      this.amountPaid > 0
    ) {
      this.paymentStatus =
        "partially_paid";
    } else if (
      this.dueDate &&
      new Date() >
        this.dueDate &&
      this.amountDue > 0
    ) {
      this.paymentStatus =
        "overdue";

      if (
        this.status !==
        "cancelled"
      ) {
        this.status =
          "overdue";
      }
    }

    return;
  }
);

/*
|--------------------------------------------------------------------------
| MODEL
|--------------------------------------------------------------------------
*/

const Invoice =
  mongoose.models.Invoice ||
  mongoose.model(
    "Invoice",
    invoiceSchema
  );

export default Invoice;