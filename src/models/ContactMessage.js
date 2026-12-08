import mongoose from "mongoose";

const contactMessageSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | MESSAGE NUMBER
    |--------------------------------------------------------------------------
    */

    messageNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | CONTACT INFORMATION
    |--------------------------------------------------------------------------
    */

    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },

    phone: {
      type: String,
      trim: true,
      default: "",
    },

    company: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | MESSAGE
    |--------------------------------------------------------------------------
    */

    subject: {
      type: String,
      required: true,
      trim: true,
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },

    /*
    |--------------------------------------------------------------------------
    | CONTACT TYPE
    |--------------------------------------------------------------------------
    */

    inquiryType: {
      type: String,
      enum: [
        "general",
        "audit",
        "restaurant",
        "certificate",
        "pricing",
        "course",
        "partnership",
        "support",
        "careers",
        "other",
      ],
      default: "general",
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
        "new",
        "read",
        "in_progress",
        "replied",
        "closed",
        "spam",
      ],
      default: "new",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | PRIORITY
    |--------------------------------------------------------------------------
    */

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

    /*
    |--------------------------------------------------------------------------
    | ASSIGNMENT
    |--------------------------------------------------------------------------
    */

    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    assignedToName: {
      type: String,
      trim: true,
      default: "",
    },

    assignedAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | READ INFORMATION
    |--------------------------------------------------------------------------
    */

    readAt: {
      type: Date,
      default: null,
    },

    readBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    readByName: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | REPLY
    |--------------------------------------------------------------------------
    */

    reply: {
      message: {
        type: String,
        trim: true,
        default: "",
      },

      repliedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },

      repliedByName: {
        type: String,
        trim: true,
        default: "",
      },

      repliedAt: {
        type: Date,
        default: null,
      },

      emailSent: {
        type: Boolean,
        default: false,
      },

      emailSentAt: {
        type: Date,
        default: null,
      },
    },

    /*
    |--------------------------------------------------------------------------
    | FOLLOW-UP
    |--------------------------------------------------------------------------
    */

    followUpRequired: {
      type: Boolean,
      default: false,
    },

    followUpDate: {
      type: Date,
      default: null,
    },

    followUpNotes: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | INTERNAL NOTES
    |--------------------------------------------------------------------------
    */

    internalNotes: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | SOURCE
    |--------------------------------------------------------------------------
    */

    source: {
      type: String,
      enum: [
        "website",
        "admin",
        "api",
        "other",
      ],
      default: "website",
      index: true,
    },

    pageUrl: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | VISITOR INFORMATION
    |--------------------------------------------------------------------------
    */

    ipAddress: {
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
    | AUTHENTICATED USER
    |--------------------------------------------------------------------------
    |
    | Usually null for public contact-form submissions.
    |
    */

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | SPAM / SECURITY
    |--------------------------------------------------------------------------
    */

    isSpam: {
      type: Boolean,
      default: false,
      index: true,
    },

    spamReason: {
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

// Latest messages first
contactMessageSchema.index({
  createdAt: -1,
});

// Admin inbox filtering
contactMessageSchema.index({
  status: 1,
  createdAt: -1,
});

// Assigned messages
contactMessageSchema.index({
  assignedTo: 1,
  status: 1,
});

// Priority messages
contactMessageSchema.index({
  priority: 1,
  status: 1,
});

// Follow-up reminders
contactMessageSchema.index({
  followUpDate: 1,
  followUpRequired: 1,
});

// Inquiry type
contactMessageSchema.index({
  inquiryType: 1,
  createdAt: -1,
});

/*
|--------------------------------------------------------------------------
| AUTOMATIC READ / REPLY STATUS
|--------------------------------------------------------------------------
*/

contactMessageSchema.pre(
  "save",
  function () {
    /*
     * If a reply has been added,
     * automatically mark the message as replied.
     */

    if (
      this.reply &&
      this.reply.message &&
      this.reply.message.trim() !== ""
    ) {
      this.status = "replied";

      if (
        !this.reply.repliedAt
      ) {
        this.reply.repliedAt =
          new Date();
      }
    }

    /*
     * If marked read and readAt
     * doesn't exist, create it.
     */

    if (
      this.status !== "new" &&
      !this.readAt
    ) {
      this.readAt = new Date();
    }

    return;
  }
);

/*
|--------------------------------------------------------------------------
| MODEL
|--------------------------------------------------------------------------
*/

const ContactMessage =
  mongoose.models.ContactMessage ||
  mongoose.model(
    "ContactMessage",
    contactMessageSchema
  );

export default ContactMessage;