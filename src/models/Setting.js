import mongoose from "mongoose";

const settingSchema = new mongoose.Schema(
  {
    // ============================================================
    // SETTINGS IDENTIFICATION
    // ============================================================
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
    },

    // ============================================================
    // GENERAL SETTINGS
    // ============================================================
    general: {
      companyName: {
        type: String,
        default: "BizzCheck",
        trim: true,
      },

      legalName: {
        type: String,
        trim: true,
      },

      tagline: {
        type: String,
        default: "Audit. Assure. Grow.",
        trim: true,
      },

      description: {
        type: String,
        trim: true,
      },

      logoUrl: {
        type: String,
        trim: true,
      },

      logoPublicId: {
        type: String,
        trim: true,
      },

      faviconUrl: {
        type: String,
        trim: true,
      },

      websiteUrl: {
        type: String,
        trim: true,
      },

      supportEmail: {
        type: String,
        trim: true,
        lowercase: true,
      },

      supportPhone: {
        type: String,
        trim: true,
      },

      whatsappNumber: {
        type: String,
        trim: true,
      },

      address: {
        line1: {
          type: String,
          trim: true,
        },

        line2: {
          type: String,
          trim: true,
        },

        city: {
          type: String,
          trim: true,
        },

        state: {
          type: String,
          trim: true,
        },

        country: {
          type: String,
          default: "India",
          trim: true,
        },

        pincode: {
          type: String,
          trim: true,
        },
      },

      currency: {
        type: String,
        default: "INR",
        uppercase: true,
        trim: true,
      },

      timezone: {
        type: String,
        default: "Asia/Kolkata",
        trim: true,
      },

      dateFormat: {
        type: String,
        default: "DD/MM/YYYY",
        trim: true,
      },

      timeFormat: {
        type: String,
        enum: [
          "12-hour",
          "24-hour",
        ],
        default: "12-hour",
      },

      language: {
        type: String,
        default: "en",
        trim: true,
      },
    },

    // ============================================================
    // BRANDING
    // ============================================================
    branding: {
      primaryColor: {
        type: String,
        default: "#023F31",
        trim: true,
      },

      secondaryColor: {
        type: String,
        default: "#06863B",
        trim: true,
      },

      accentColor: {
        type: String,
        default: "#A4D770",
        trim: true,
      },

      backgroundColor: {
        type: String,
        default: "#F8FCF4",
        trim: true,
      },

      textColor: {
        type: String,
        default: "#023F31",
        trim: true,
      },

      mutedColor: {
        type: String,
        default: "#668078",
        trim: true,
      },

      darkModeEnabled: {
        type: Boolean,
        default: false,
      },
    },

    // ============================================================
    // AUDIT SETTINGS
    // ============================================================
    audit: {
      defaultPassingPercentage: {
        type: Number,
        default: 70,
        min: 0,
        max: 100,
      },

      defaultAssignmentDurationDays: {
        type: Number,
        default: 7,
        min: 1,
      },

      maximumAssignmentDurationDays: {
        type: Number,
        default: 30,
        min: 1,
      },

      allowAuditorSelfStart: {
        type: Boolean,
        default: true,
      },

      requireAuditAcceptance: {
        type: Boolean,
        default: true,
      },

      requireEvidence: {
        type: Boolean,
        default: true,
      },

      allowAuditReassignment: {
        type: Boolean,
        default: true,
      },

      requireAdminReview: {
        type: Boolean,
        default: true,
      },

      autoGenerateReport: {
        type: Boolean,
        default: true,
      },

      autoGenerateCertificate: {
        type: Boolean,
        default: false,
      },

      certificateValidityMonths: {
        type: Number,
        default: 12,
        min: 1,
      },

      allowAuditorEditAfterSubmission: {
        type: Boolean,
        default: false,
      },

      allowAdminEditCompletedAudit: {
        type: Boolean,
        default: false,
      },

      reminderBeforeDueDays: {
        type: Number,
        default: 2,
        min: 0,
      },
    },

    // ============================================================
    // REPORT SETTINGS
    // ============================================================
    report: {
      companyName: {
        type: String,
        default: "BizzCheck",
        trim: true,
      },

      reportTitle: {
        type: String,
        default: "Restaurant Audit Report",
        trim: true,
      },

      showLogo: {
        type: Boolean,
        default: true,
      },

      showAuditorDetails: {
        type: Boolean,
        default: true,
      },

      showRestaurantDetails: {
        type: Boolean,
        default: true,
      },

      showScore: {
        type: Boolean,
        default: true,
      },

      showCategoryScores: {
        type: Boolean,
        default: true,
      },

      showEvidence: {
        type: Boolean,
        default: true,
      },

      showFindings: {
        type: Boolean,
        default: true,
      },

      showCorrectiveActions: {
        type: Boolean,
        default: true,
      },

      showRecommendations: {
        type: Boolean,
        default: true,
      },

      showSignatures: {
        type: Boolean,
        default: true,
      },

      footerText: {
        type: String,
        trim: true,
      },

      termsText: {
        type: String,
        trim: true,
      },
    },

    // ============================================================
    // CERTIFICATE SETTINGS
    // ============================================================
    certificate: {
      organizationName: {
        type: String,
        default: "BizzCheck",
        trim: true,
      },

      title: {
        type: String,
        default: "Restaurant Audit Certificate",
        trim: true,
      },

      subtitle: {
        type: String,
        trim: true,
      },

      statement: {
        type: String,
        trim: true,
      },

      validityMonths: {
        type: Number,
        default: 12,
        min: 1,
      },

      showScore: {
        type: Boolean,
        default: true,
      },

      showPercentage: {
        type: Boolean,
        default: true,
      },

      showAuditNumber: {
        type: Boolean,
        default: true,
      },

      showCertificateNumber: {
        type: Boolean,
        default: true,
      },

      showVerificationCode: {
        type: Boolean,
        default: true,
      },

      showQrCode: {
        type: Boolean,
        default: true,
      },

      footerText: {
        type: String,
        trim: true,
      },

      signatureName: {
        type: String,
        trim: true,
      },

      signatureUrl: {
        type: String,
        trim: true,
      },
    },

    // ============================================================
    // INVOICE SETTINGS
    // ============================================================
    invoice: {
      prefix: {
        type: String,
        default: "INV",
        trim: true,
        uppercase: true,
      },

      startingNumber: {
        type: Number,
        default: 1001,
        min: 1,
      },

      defaultDueDays: {
        type: Number,
        default: 7,
        min: 0,
      },

      currency: {
        type: String,
        default: "INR",
        uppercase: true,
        trim: true,
      },

      taxEnabled: {
        type: Boolean,
        default: true,
      },

      cgstPercentage: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
      },

      sgstPercentage: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
      },

      igstPercentage: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
      },

      companyName: {
        type: String,
        default: "BizzCheck",
        trim: true,
      },

      companyAddress: {
        type: String,
        trim: true,
      },

      companyGstNumber: {
        type: String,
        trim: true,
        uppercase: true,
      },

      footerText: {
        type: String,
        trim: true,
      },

      termsText: {
        type: String,
        trim: true,
      },
    },

    // ============================================================
    // PAYMENT SETTINGS
    // ============================================================
    payment: {
      onlinePaymentEnabled: {
        type: Boolean,
        default: false,
      },

      cashEnabled: {
        type: Boolean,
        default: true,
      },

      upiEnabled: {
        type: Boolean,
        default: true,
      },

      bankTransferEnabled: {
        type: Boolean,
        default: true,
      },

      cardEnabled: {
        type: Boolean,
        default: true,
      },

      defaultGateway: {
        type: String,
        enum: [
          "razorpay",
          "stripe",
          "cashfree",
          "phonepe",
          "paytm",
          "other",
          null,
        ],
        default: null,
      },

      razorpay: {
        enabled: {
          type: Boolean,
          default: false,
        },

        keyId: {
          type: String,
          trim: true,
        },

        keySecret: {
          type: String,
          trim: true,
          select: false,
        },

        webhookSecret: {
          type: String,
          trim: true,
          select: false,
        },
      },

      stripe: {
        enabled: {
          type: Boolean,
          default: false,
        },

        publishableKey: {
          type: String,
          trim: true,
        },

        secretKey: {
          type: String,
          trim: true,
          select: false,
        },

        webhookSecret: {
          type: String,
          trim: true,
          select: false,
        },
      },
    },

    // ============================================================
    // EMAIL SETTINGS
    // ============================================================
    email: {
      enabled: {
        type: Boolean,
        default: false,
      },

      provider: {
        type: String,
        enum: [
          "smtp",
          "gmail",
          "sendgrid",
          "resend",
          "other",
          null,
        ],
        default: null,
      },

      host: {
        type: String,
        trim: true,
      },

      port: {
        type: Number,
      },

      secure: {
        type: Boolean,
        default: false,
      },

      username: {
        type: String,
        trim: true,
      },

      password: {
        type: String,
        trim: true,
        select: false,
      },

      fromName: {
        type: String,
        default: "BizzCheck",
        trim: true,
      },

      fromEmail: {
        type: String,
        trim: true,
        lowercase: true,
      },

      replyTo: {
        type: String,
        trim: true,
        lowercase: true,
      },
    },

    // ============================================================
    // NOTIFICATION SETTINGS
    // ============================================================
    notifications: {
      inAppEnabled: {
        type: Boolean,
        default: true,
      },

      emailEnabled: {
        type: Boolean,
        default: true,
      },

      auditAssigned: {
        type: Boolean,
        default: true,
      },

      auditAccepted: {
        type: Boolean,
        default: true,
      },

      auditRejected: {
        type: Boolean,
        default: true,
      },

      auditStarted: {
        type: Boolean,
        default: true,
      },

      auditSubmitted: {
        type: Boolean,
        default: true,
      },

      auditApproved: {
        type: Boolean,
        default: true,
      },

      auditCompleted: {
        type: Boolean,
        default: true,
      },

      evidenceUploaded: {
        type: Boolean,
        default: true,
      },

      correctiveActionCreated: {
        type: Boolean,
        default: true,
      },

      correctiveActionOverdue: {
        type: Boolean,
        default: true,
      },

      invoiceCreated: {
        type: Boolean,
        default: true,
      },

      invoiceDue: {
        type: Boolean,
        default: true,
      },

      paymentReceived: {
        type: Boolean,
        default: true,
      },

      certificateIssued: {
        type: Boolean,
        default: true,
      },

      certificateExpiring: {
        type: Boolean,
        default: true,
      },

      contactMessage: {
        type: Boolean,
        default: true,
      },
    },

    // ============================================================
    // SECURITY SETTINGS
    // ============================================================
    security: {
      sessionDurationHours: {
        type: Number,
        default: 24,
        min: 1,
      },

      maxLoginAttempts: {
        type: Number,
        default: 5,
        min: 1,
      },

      lockoutDurationMinutes: {
        type: Number,
        default: 30,
        min: 1,
      },

      passwordMinLength: {
        type: Number,
        default: 8,
        min: 6,
      },

      requireStrongPassword: {
        type: Boolean,
        default: true,
      },

      requireTwoFactor: {
        type: Boolean,
        default: false,
      },

      allowMultipleSessions: {
        type: Boolean,
        default: true,
      },

      passwordExpiryDays: {
        type: Number,
        default: 90,
        min: 0,
      },
    },

    // ============================================================
    // CLIENT PORTAL SETTINGS
    // ============================================================
    clientPortal: {
      enabled: {
        type: Boolean,
        default: true,
      },

      showDashboard: {
        type: Boolean,
        default: true,
      },

      showReports: {
        type: Boolean,
        default: true,
      },

      showCertificates: {
        type: Boolean,
        default: true,
      },

      showInvoices: {
        type: Boolean,
        default: true,
      },

      showPayments: {
        type: Boolean,
        default: true,
      },

      showDocuments: {
        type: Boolean,
        default: true,
      },

      allowDocumentUpload: {
        type: Boolean,
        default: true,
      },

      allowSignature: {
        type: Boolean,
        default: true,
      },

      allowReportDownload: {
        type: Boolean,
        default: true,
      },

      allowCertificateDownload: {
        type: Boolean,
        default: true,
      },
    },

    // ============================================================
    // WEBSITE SETTINGS
    // ============================================================
    website: {
      maintenanceMode: {
        type: Boolean,
        default: false,
      },

      maintenanceMessage: {
        type: String,
        trim: true,
      },

      registrationEnabled: {
        type: Boolean,
        default: true,
      },

      contactFormEnabled: {
        type: Boolean,
        default: true,
      },

      courseEnrollmentEnabled: {
        type: Boolean,
        default: true,
      },

      showCourses: {
        type: Boolean,
        default: true,
      },

      showServices: {
        type: Boolean,
        default: true,
      },

      showTestimonials: {
        type: Boolean,
        default: true,
      },

      showFaq: {
        type: Boolean,
        default: true,
      },

      showCareers: {
        type: Boolean,
        default: true,
      },
    },

    // ============================================================
    // SOCIAL MEDIA
    // ============================================================
    socialMedia: {
      instagram: {
        type: String,
        trim: true,
      },

      facebook: {
        type: String,
        trim: true,
      },

      linkedin: {
        type: String,
        trim: true,
      },

      youtube: {
        type: String,
        trim: true,
      },

      twitter: {
        type: String,
        trim: true,
      },

      whatsapp: {
        type: String,
        trim: true,
      },
    },

    // ============================================================
    // FILE / STORAGE SETTINGS
    // ============================================================
    storage: {
      provider: {
        type: String,
        enum: [
          "local",
          "cloudinary",
          "s3",
          "other",
        ],
        default: "local",
      },

      maxFileSizeMB: {
        type: Number,
        default: 10,
        min: 1,
      },

      allowedFileTypes: [
        {
          type: String,
          trim: true,
        },
      ],

      allowedImageTypes: [
        {
          type: String,
          trim: true,
        },
      ],

      allowedDocumentTypes: [
        {
          type: String,
          trim: true,
        },
      ],
    },

    // ============================================================
    // DATA / SYSTEM SETTINGS
    // ============================================================
    system: {
      auditNumberPrefix: {
        type: String,
        default: "AUD",
        trim: true,
        uppercase: true,
      },

      restaurantNumberPrefix: {
        type: String,
        default: "RES",
        trim: true,
        uppercase: true,
      },

      reportNumberPrefix: {
        type: String,
        default: "RPT",
        trim: true,
        uppercase: true,
      },

      certificateNumberPrefix: {
        type: String,
        default: "CERT",
        trim: true,
        uppercase: true,
      },

      paymentNumberPrefix: {
        type: String,
        default: "PAY",
        trim: true,
        uppercase: true,
      },

      assignmentNumberPrefix: {
        type: String,
        default: "ASN",
        trim: true,
        uppercase: true,
      },

      enableActivityLogs: {
        type: Boolean,
        default: true,
      },

      retainActivityLogsDays: {
        type: Number,
        default: 365,
        min: 0,
      },

      enableAutomaticBackups: {
        type: Boolean,
        default: false,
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

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    updatedByName: {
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

settingSchema.index({
  key: 1,
});

settingSchema.index({
  updatedAt: -1,
});

// ================================================================
// PRE-VALIDATE
// ================================================================

settingSchema.pre("validate", function () {
  // Keep passing percentage within valid range.
  if (
    this.audit &&
    this.audit.defaultPassingPercentage > 100
  ) {
    this.audit.defaultPassingPercentage = 100;
  }

  if (
    this.audit &&
    this.audit.defaultPassingPercentage < 0
  ) {
    this.audit.defaultPassingPercentage = 0;
  }

  // Keep certificate validity positive.
  if (
    this.certificate &&
    this.certificate.validityMonths < 1
  ) {
    this.certificate.validityMonths = 1;
  }

  // Keep invoice tax percentages valid.
  if (this.invoice) {
    this.invoice.cgstPercentage = Math.min(
      100,
      Math.max(
        0,
        this.invoice.cgstPercentage || 0
      )
    );

    this.invoice.sgstPercentage = Math.min(
      100,
      Math.max(
        0,
        this.invoice.sgstPercentage || 0
      )
    );

    this.invoice.igstPercentage = Math.min(
      100,
      Math.max(
        0,
        this.invoice.igstPercentage || 0
      )
    );
  }

  return;
});

// ================================================================
// PRE-SAVE
// ================================================================

settingSchema.pre("save", function () {
  // Keep report company name synchronized with general company name
  // when no custom report company name was provided.
  if (
    this.general &&
    this.report &&
    !this.report.companyName
  ) {
    this.report.companyName =
      this.general.companyName;
  }

  // Keep certificate organization synchronized.
  if (
    this.general &&
    this.certificate &&
    !this.certificate.organizationName
  ) {
    this.certificate.organizationName =
      this.general.companyName;
  }

  // Keep invoice company name synchronized.
  if (
    this.general &&
    this.invoice &&
    !this.invoice.companyName
  ) {
    this.invoice.companyName =
      this.general.companyName;
  }

  // Keep invoice currency synchronized with general currency.
  if (
    this.general &&
    this.invoice &&
    !this.invoice.currency
  ) {
    this.invoice.currency =
      this.general.currency;
  }

  return;
});

// ================================================================
// MODEL
// ================================================================

const Setting =
  mongoose.models.Setting ||
  mongoose.model("Setting", settingSchema);

export default Setting;