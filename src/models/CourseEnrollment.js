
import mongoose from "mongoose";

const lessonProgressSchema = new mongoose.Schema(
  {
    moduleId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    lessonId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    lessonTitle: {
      type: String,
      trim: true,
      default: "",
    },
    completed: {
      type: Boolean,
      default: false,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    watchedSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastPositionSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastWatchedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const courseEnrollmentSchema = new mongoose.Schema(
  {
    enrollmentNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
      index: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    studentName: {
      type: String,
      required: true,
      trim: true,
    },

    studentEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },

    studentPhone: {
      type: String,
      trim: true,
      default: "",
    },

    courseTitle: {
      type: String,
      required: true,
      trim: true,
    },

    coursePrice: {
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

    payment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
      index: true,
    },

    paymentStatus: {
      type: String,
      enum: [
        "not_required",
        "pending",
        "successful",
        "failed",
        "refunded",
      ],
      default: "pending",
      index: true,
    },

    paymentVerifiedAt: {
      type: Date,
      default: null,
    },

    // Enrolled through test mode (no payment taken). Used while testing the
    // course flow; switched off in production unless COURSE_TEST_MODE=true.
    isTestEnrollment: {
      type: Boolean,
      default: false,
      index: true,
    },

    status: {
      type: String,
      enum: [
        "pending",
        "active",
        "completed",
        "cancelled",
        "refunded",
        "expired",
      ],
      default: "pending",
      index: true,
    },

    enrolledAt: {
      type: Date,
      default: Date.now,
      index: true,
    },

    startedAt: {
      type: Date,
      default: null,
    },

    completedAt: {
      type: Date,
      default: null,
      index: true,
    },

    progress: {
      completedLessons: {
        type: Number,
        default: 0,
        min: 0,
      },
      totalRequiredLessons: {
        type: Number,
        default: 0,
        min: 0,
      },
      percentage: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
      },
      lastAccessedAt: {
        type: Date,
        default: null,
      },
      lastLessonId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
      },
    },

    lessonProgress: {
      type: [lessonProgressSchema],
      default: [],
    },

    certificate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Certificate",
      default: null,
    },

    certificateIssued: {
      type: Boolean,
      default: false,
      index: true,
    },

    certificateIssuedAt: {
      type: Date,
      default: null,
    },

    certificateEmailSent: {
      type: Boolean,
      default: false,
    },

    certificateEmailSentAt: {
      type: Date,
      default: null,
    },

    accessExpiresAt: {
      type: Date,
      default: null,
    },

    lastVideoActivityAt: {
      type: Date,
      default: null,
    },

    cancellationReason: {
      type: String,
      trim: true,
      default: "",
    },

    refundedAt: {
      type: Date,
      default: null,
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

courseEnrollmentSchema.index(
  { course: 1, studentEmail: 1 },
  { unique: true }
);

courseEnrollmentSchema.index({ user: 1, status: 1 });
courseEnrollmentSchema.index({ course: 1, status: 1 });
courseEnrollmentSchema.index({ payment: 1 });
courseEnrollmentSchema.index({ certificate: 1 });
courseEnrollmentSchema.index({ status: 1, enrolledAt: -1 });

// Every enrolment gets a unique number, e.g. ENR-2026-MIXK3Q7A-4F2.
courseEnrollmentSchema.pre("validate", function () {
  if (!this.enrollmentNumber) {
    const random = Math.random().toString(36).slice(2, 5).toUpperCase();
    this.enrollmentNumber = `ENR-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase()}-${random}`;
  }
});

courseEnrollmentSchema.pre("validate", function () {
  if (this.status === "active" && this.paymentStatus === "pending") {
    throw (
      new Error(
        "Enrollment cannot be activated until payment is confirmed."
      )
    );
  }

  if (
    this.status === "completed" &&
    this.progress.percentage < 100
  ) {
    throw (
      new Error(
        "Course cannot be marked completed until all required lessons are completed."
      )
    );
  }

  if (this.certificateIssued && !this.certificate) {
    throw (
      new Error(
        "A certificate record is required when certificateIssued is true."
      )
    );
  }

  return;
});

courseEnrollmentSchema.pre("save", function () {
  if (
    this.status === "active" &&
    !this.startedAt
  ) {
    this.startedAt = new Date();
  }

  if (
    this.status === "completed" &&
    !this.completedAt
  ) {
    this.completedAt = new Date();
  }

  if (this.paymentStatus === "successful" && !this.paymentVerifiedAt) {
    this.paymentVerifiedAt = new Date();
  }

  if (this.progress.totalRequiredLessons > 0) {
    this.progress.percentage = Math.min(
      100,
      Math.round(
        (this.progress.completedLessons /
          this.progress.totalRequiredLessons) *
          100
      )
    );
  } else {
    this.progress.percentage = 0;
  }

  return;
});

const CourseEnrollment =
  mongoose.models.CourseEnrollment ||
  mongoose.model("CourseEnrollment", courseEnrollmentSchema);

export default CourseEnrollment;
