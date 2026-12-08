// ============================================================
// BIZZCHECK - AUDIT CONTROLLER
// backend/src/controllers/auditController.js
// ============================================================
import mongoose from "mongoose";
import {
  applyAuditStatus,
  syncRelatedRecords,
  markUnderReviewIfSubmitted,
} from "../services/auditLifecycleService.js";
import Audit from "../models/Audit.js";
import AuditAssignment from "../models/AuditAssignment.js";
import AuditCategory from "../models/AuditCategory.js";
import AuditQuestion from "../models/AuditQuestion.js";
import AuditResponse from "../models/AuditResponse.js";
import AuditEvidence from "../models/AuditEvidence.js";
import CorrectiveAction from "../models/CorrectiveAction.js";
import Report from "../models/Report.js";
import Certificate from "../models/Certificate.js";
import Restaurant from "../models/Restaurant.js";
import Notification from "../models/Notification.js";
import ActivityLog from "../models/ActivityLog.js";
import User from "../models/User.js";
import { onAuditCompleted } from "../services/autoInvoiceService.js";

// ============================================================
// CONSTANTS
// ============================================================

const VALID_STATUSES = [
  "draft",
  "pending",
  "assigned",
  "accepted",
  "in_progress",
  "submitted",
  "under_review",
  "approved",
  "rejected",
  "completed",
  "cancelled",
];

const TERMINAL_STATUSES = [
  "approved",
  "completed",
  "cancelled",
];

// ============================================================
// AUTH HELPERS
// ============================================================

const getAuthUser = (req) => {
  return req.user || req.admin || null;
};
const getAuthUserId = (req) => {
  const user = getAuthUser(req);
  return (
    user?._id ||
    user?.id ||
    user?.userId ||
    null
  );
};

const getUserRole = (user) => {
  return user?.role || user?.userRole || "";
};

const getUserName = (user) => {
  if (!user) return "";
  return (
    user.fullName ||
    user.name ||
    `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
    user.email ||
    ""
  );
};
const isAdminRole = (role) => {
  return role === "admin" || role === "superadmin";
};
const isSuperadmin = (role) => {
  // Admins have the same operational powers as SuperAdmin (except user management).
  return role === "superadmin" || role === "admin";
};
const validObjectId = (id) => {
  return Boolean(
    id &&
      mongoose.Types.ObjectId.isValid(id)
  );
};
const getAuditId = (audit) => {
  return audit?._id || audit?.id || null;
};
// ============================================================
// DATE HELPERS
// ============================================================

const parseOptionalDate = (value) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
};

const calculateDueDate = (startDate, durationDays) => {
  if (!startDate) {
    return null;
  }
  const days = Number(durationDays);
  if (!Number.isFinite(days) || days <= 0) {
    return null;
  }
  const date = new Date(startDate);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  date.setDate(date.getDate() + days);
  return date;
};

// ============================================================
// PRICING HELPERS
// IMPORTANT:
// Audit model stores pricing fields directly.
// There is NO `pricing` object in Audit.js.
// ============================================================

const normalizePricing = (body = {}) => {
  const source = body.pricing && typeof body.pricing === "object" ? body.pricing : body;
  const basePrice = Number(source.basePrice ?? 0);
  const additionalCharges = Number(source.additionalCharges ?? 0);
  const discount = Number(source.discount ?? 0);
  const tax = Number(source.tax ?? 0);
  const currency = source.currency || "INR";
  const safeBasePrice = Number.isFinite(basePrice) ? Math.max(0, basePrice) : 0;
  const safeAdditionalCharges = Number.isFinite(additionalCharges) ? Math.max(0, additionalCharges) : 0;
  const safeDiscount = Number.isFinite(discount) ? Math.max(0, discount) : 0;
  const safeTax = Number.isFinite(tax) ? Math.max(0, tax) : 0;
  const subtotal = safeBasePrice + safeAdditionalCharges;
  const afterDiscount = Math.max(0, subtotal - safeDiscount);
  const totalAmount = Math.max(0, afterDiscount + safeTax);
  return {
    basePrice: safeBasePrice,
    additionalCharges: safeAdditionalCharges,
    discount: safeDiscount,
    tax: safeTax,
    totalAmount: Number(totalAmount.toFixed(2)),
    currency,
  };
};

// ============================================================
// AUDIT NUMBER
// ============================================================
const generateAuditNumber = async () => {
  const year = new Date().getFullYear();
  const lastAudit = await Audit.findOne({
      auditNumber: new RegExp(`^AUD-${year}-`),
    }).sort({createdAt: -1,}).select("auditNumber");
  let nextNumber = 1;
  if (lastAudit?.auditNumber) {
    const parts = lastAudit.auditNumber.split("-");
    const lastNumber = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(lastNumber)) {
      nextNumber = lastNumber + 1;
    }
  }
  return `AUD-${year}-${String(nextNumber).padStart(5, "0")}`;
};

// ============================================================
// ASSIGNMENT NUMBER
// ============================================================
const generateAssignmentNumber = async () => {
    const year = new Date().getFullYear();
    const lastAssignment = await AuditAssignment.findOne({
        assignmentNumber: new RegExp(`^ASN-${year}-`),
      }).sort({createdAt: -1,}).select("assignmentNumber");
    let nextNumber = 1;
    if (lastAssignment?.assignmentNumber) {
      const parts = lastAssignment.assignmentNumber.split("-");
      const lastNumber = parseInt(parts[parts.length - 1], 10);
      if (!Number.isNaN(lastNumber)) {
        nextNumber = lastNumber + 1;
      }
    }
    return `ASN-${year}-${String(nextNumber).padStart(5, "0")}`;
  };

// ============================================================
// RESPONSE NUMBER
// ============================================================

const generateResponseNumber =
  async () => {
    const year = new Date().getFullYear();
    const lastResponse = await AuditResponse.findOne({ responseNumber: new RegExp(`^RESP-${year}-`),}).sort({createdAt: -1,}).select("responseNumber");
    let nextNumber = 1;
    if (lastResponse?.responseNumber) {
      const parts = lastResponse.responseNumber.split("-");
      const lastNumber = parseInt(parts[parts.length - 1],10);
      if (!Number.isNaN(lastNumber)) {
        nextNumber = lastNumber + 1;
      }
    }
    return `RESP-${year}-${String(nextNumber).padStart(6, "0")}`;
  };

// ============================================================
// POPULATE AUDIT
// ============================================================

const populateAudit = (query) => {
  return query.populate(
      "restaurant",
      [
        "restaurantNumber",
        "name",
        "restaurantName",
        "legalName",
        "email",
        "phone",
        "alternatePhone",
        "ownerName",
        "restaurantType",
        "cuisine",
        "cuisineType",
        "foodCategory",
        "restaurantAddress",
        "address",
        "status",
        "auditStatus",
        "assignedAuditor",
        "assignedAuditorName",
        "assignedAuditorEmail",
        "assignedAuditorId",
      ].join(" ")
    )
    .populate("category", "name slug code type passingPercentage price")
    .populate("createdBy", "name fullName firstName lastName email role")
    .populate("auditor",
      [
        "name",
        "fullName",
        "firstName",
        "lastName",
        "email",
        "phone",
        "auditorId",
        "designation",
        "specialization",
        "certification",
        "experience",
        "location",
        "role",
        "status",
      ].join(" ")
    )
    .populate("invoice", "invoiceNumber totalAmount amountPaid amountDue paymentStatus status")
    .populate("reviewedBy", "name fullName firstName lastName email role");
};

// ============================================================
// NOTIFICATION
// ============================================================

const createNotification =
  async ({
    recipient,
    type,
    category = "audit",
    priority = "normal",
    title,
    message,
    actionUrl,
    actionLabel,
    relatedType = "Audit",
    relatedId,
    relatedName,
    createdBy,
  }) => {
    try {
      if (!recipient) {
        return null;
      }
      const recipientUser = await User.findById(recipient).select("name fullName firstName lastName email role");
      if (!recipientUser) {
        return null;
      }

      const createdByUser = createdBy ? await User.findById(
              createdBy
            ).select(
              "name fullName firstName lastName email role"
            )
          : null;
      return await Notification.create(
        {
          notificationNumber: `NOT-${Date.now()}-${Math.floor(
            Math.random() * 10000
          )}`,
          recipient: recipientUser._id,
          recipientName: getUserName(recipientUser),
          recipientRole: getUserRole(recipientUser),
          type,
          category,
          priority,
          title,
          message,
          actionUrl,
          actionLabel,
          relatedType,
          relatedId,
          relatedName,
          isRead: false,
          createdBy,
          createdByName: getUserName(createdByUser),
        }
      );
    } catch (error) {
      console.error("Notification error:", error.message);
      return null;
    }
  };

// ============================================================
// ACTIVITY LOG
// ============================================================

const createActivityLog =
  async ({
    req,
    action,
    description,
    targetType = "Audit",
    targetId,
    targetName,
    oldValues,
    newValues,
    status = "success",
  }) => {
    try {
      const user = getAuthUser(req);
      if (!user) {
        return;
      }
      const userId = user._id || user.id || user.userId;
      if (!userId) {
        return;
      }
      await ActivityLog.create({
        user: userId,
        userName: getUserName(user),
        userEmail: user.email || "",
        userRole: getUserRole(user),
        action,
        category: "audit",
        description,
        targetType,
        targetId,
        targetName,
        oldValues,
        newValues,
        ipAddress: req.ip || req.headers?.["x-forwarded-for"] || "",
        userAgent: req.headers?.["user-agent"] || "",
        method: req.method,
        endpoint: req.originalUrl,
        status,
      });
    } catch (error) {
      console.error("Activity log error:", error.message);
    }
  };

// ============================================================
// CREATE QUESTION SNAPSHOT
// ============================================================

const createQuestionSnapshot =
  async (audit, categoryId = null) => {
    const filter = {
      isActive: true,
    };
    if (categoryId) {
      filter.category = categoryId;
    }
    const questions = await AuditQuestion.find(filter).sort({order: 1, createdAt: 1,}).populate("category", "name");
    audit.questions = questions.map(
        (question) => ({
          questionId: question._id,
          question: question.question,
          category: question.categoryName || question.category?.name || "",
          section: question.section || "",
          type: question.type,
          required: Boolean(question.required),
          answer: null,
          comment: "",
          score: 0,
          maxScore: Number(question.maxScore || 0),
          status: "pending",
        })
      );
    audit.totalQuestions = audit.questions.length;
    audit.answeredQuestions = 0;
    audit.passedQuestions = 0;
    audit.failedQuestions = 0;
    audit.notApplicableQuestions = 0;
    audit.totalScore = 0;
    audit.maximumScore = audit.questions.reduce((total, question) => total + Number(question.maxScore || 0), 0);
    audit.percentage = 0;
    return audit;
  };

// ============================================================
// RECALCULATE AUDIT
// ============================================================

const recalculateAudit = async (audit) => {
    if (!audit.questions) {
      audit.questions = [];
    }
    let answered = 0;
    let passed = 0;
    let failed = 0;
    let notApplicable = 0;
    let totalScore = 0;
    let maximumScore = 0;
    for (const question of audit.questions) {
      maximumScore += Number(question.maxScore || 0);
      if (question.status && question.status !== "pending") {
        answered++;
      }
      if (question.status === "passed") {
        passed++;
      }
      if (question.status === "failed") {
        failed++;
      }
      if (question.status === "not_applicable") {
        notApplicable++;
      }
      totalScore += Number(question.score || 0);
    }
    audit.totalQuestions = audit.questions.length;
    audit.answeredQuestions = answered;
    audit.passedQuestions = passed;
    audit.failedQuestions = failed;
    audit.notApplicableQuestions = notApplicable;
    audit.totalScore = totalScore;
    audit.maximumScore = maximumScore;
    audit.percentage = maximumScore > 0 ? Number(((totalScore / maximumScore) * 100).toFixed(2)) : 0;
    if (["completed", "approved",].includes(audit.status)) {
      audit.result = audit.percentage >= 70 ? "pass" : "fail";
    }
    return audit;
  };

// ============================================================
// CREATE AUDIT
// ============================================================

export const createAudit = async (req, res) => {
    try {
      const user = getAuthUser(req);
      const userId = getAuthUserId(req);
      const role = getUserRole(user);
      // --------------------------------------------------------
      // AUTHORIZATION
      // --------------------------------------------------------
      if (!userId || !isAdminRole(role)) {
        return res.status(403).json(
          {
            success: false,
            message: "Only admin or superadmin can create audits.",
          }
        );
      }
      // --------------------------------------------------------
      // REQUEST DATA
      // --------------------------------------------------------
      const {
        restaurantId,
        auditorId,
        categoryId,
        title,
        auditType,
        description,
        scheduledDate,
        startDate,
        dueDate,
        durationDays,
        notes,
        createQuestions = true,
      } = req.body;

      // --------------------------------------------------------
      // RESTAURANT
      // --------------------------------------------------------

      if (!restaurantId) {
        return res.status(400).json(
          {
            success: false,
            message: "Restaurant is required.",
          }
        );
      }

      if (!validObjectId(restaurantId)) {
        return res.status(400).json(
          {
            success: false,
            message: "Invalid restaurant ID.",
          }
        );
      }
      // --------------------------------------------------------
      // DATES
      // Auditor and dates are OPTIONAL.
      // --------------------------------------------------------
      const requestedStart = startDate || scheduledDate || null;
      let parsedStartDate = null;
      if (requestedStart) {
        parsedStartDate = parseOptionalDate(requestedStart);
        if (!parsedStartDate) {
          return res.status(400).json(
            {
              success: false,
              message: "Invalid start date.",
            }
          );
        }
      }
      // --------------------------------------------------------
      // DURATION
      // --------------------------------------------------------
      let parsedDurationDays =
        Number(
          durationDays
        );

      if (
        !Number.isFinite(
          parsedDurationDays
        ) ||
        parsedDurationDays <= 0
      ) {
        parsedDurationDays = 7;
      }

      // --------------------------------------------------------
      // DUE DATE
      // --------------------------------------------------------

      let calculatedDueDate =
        null;

      if (dueDate) {
        calculatedDueDate =
          parseOptionalDate(
            dueDate
          );

        if (!calculatedDueDate) {
          return res.status(400).json(
            {
              success: false,
              message:
                "Invalid due date.",
            }
          );
        }
      } else if (
        parsedStartDate
      ) {
        calculatedDueDate =
          calculateDueDate(
            parsedStartDate,
            parsedDurationDays
          );
      }

      if (
        parsedStartDate &&
        calculatedDueDate &&
        calculatedDueDate <=
          parsedStartDate
      ) {
        return res.status(400).json(
          {
            success: false,
            message:
              "Due date must be after the start date.",
          }
        );
      }

      // --------------------------------------------------------
      // LOAD RESTAURANT
      // --------------------------------------------------------

      const restaurant =
        await Restaurant.findById(
          restaurantId
        );

      if (!restaurant) {
        return res.status(404).json(
          {
            success: false,
            message:
              "Restaurant not found.",
          }
        );
      }

      if (
        restaurant.isDeleted
      ) {
        return res.status(400).json(
          {
            success: false,
            message:
              "Cannot create an audit for a deleted restaurant.",
          }
        );
      }

      // --------------------------------------------------------
      // RE-AUDIT INTERVAL
      // A business is re-audited every 3 months. An earlier visit needs
      // allowEarlyReaudit: true (the assign form asks for confirmation).
      // --------------------------------------------------------

      {
        const REAUDIT_MONTHS = 3;
        const lastVisit = await Audit.findOne({
          restaurant: restaurant._id,
          status: { $in: ["submitted", "under_review", "approved", "completed"] },
        })
          .sort({ completedAt: -1, submittedAt: -1, createdAt: -1 })
          .select("auditNumber completedAt submittedAt")
          .lean();
        const lastDate = lastVisit ? new Date(lastVisit.completedAt || lastVisit.submittedAt) : null;
        if (lastDate && !Number.isNaN(lastDate.getTime())) {
          const nextDue = new Date(lastDate);
          nextDue.setMonth(nextDue.getMonth() + REAUDIT_MONTHS);
          const early = req.body?.allowEarlyReaudit === true || req.body?.allowEarlyReaudit === "true";
          if (new Date() < nextDue && !early) {
            const fmt = (d) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
            return res.status(409).json({
              success: false,
              code: "REAUDIT_TOO_EARLY",
              message: `${restaurant.restaurantName || restaurant.name || "This business"} was last audited on ${fmt(lastDate)} (${lastVisit.auditNumber}). The next routine audit is due on ${fmt(nextDue)}. Confirm an early re-audit to continue.`,
              lastAuditNumber: lastVisit.auditNumber,
              lastAuditDate: lastDate,
              nextDueDate: nextDue,
            });
          }
        }
      }

      // --------------------------------------------------------
      // LOAD OPTIONAL AUDITOR
      // --------------------------------------------------------

      let auditor = null;

      if (auditorId) {
        if (
          !validObjectId(
            auditorId
          )
        ) {
          return res.status(400).json(
            {
              success: false,
              message:
                "Invalid auditor ID.",
            }
          );
        }

        auditor =
          await User.findOne({
            _id: auditorId,

            role: "auditor",

            status: "active",

            isDeleted: {
              $ne: true,
            },
          });

        if (!auditor) {
          return res.status(404).json(
            {
              success: false,
              message:
                "Active auditor not found.",
            }
          );
        }
      }

      // --------------------------------------------------------
      // CATEGORY
      // --------------------------------------------------------

      let category = null;

      if (categoryId) {
        if (
          !validObjectId(
            categoryId
          )
        ) {
          return res.status(400).json(
            {
              success: false,
              message:
                "Invalid category ID.",
            }
          );
        }

        category =
          await AuditCategory.findById(
            categoryId
          );

        if (!category) {
          return res.status(404).json(
            {
              success: false,
              message:
                "Audit category not found.",
            }
          );
        }
      }

      // --------------------------------------------------------
      // NUMBER
      // --------------------------------------------------------

      const auditNumber =
        await generateAuditNumber();

      // --------------------------------------------------------
      // USER DETAILS
      // --------------------------------------------------------

      const auditorName =
        auditor
          ? getUserName(
              auditor
            )
          : "";

      const auditorEmail =
        auditor?.email || "";

      const restaurantName =
        restaurant.name ||
        restaurant.restaurantName ||
        "";

      const createdByName =
        getUserName(user);

      // --------------------------------------------------------
      // PRICING
      // IMPORTANT:
      // Do NOT use `pricing: pricing || {}`.
      // Audit.js stores these individually.
      // --------------------------------------------------------

      const pricing =
        normalizePricing(
          req.body
        );

      // --------------------------------------------------------
      // STATUS
      // --------------------------------------------------------

      const initialStatus =
        auditor
          ? "assigned"
          : "draft";

      // --------------------------------------------------------
      // CREATE AUDIT
      // --------------------------------------------------------

      const audit =
        new Audit({
          auditNumber,

          title:
            title || "",

          restaurant:
            restaurant._id,

          restaurantName,

          category:
            category?._id ||
            null,

          categoryName:
            category?.name ||
            "",

          auditType:
            auditType ||
            "Restaurant Audit",

          description:
            description || "",

          notes:
            notes || "",

          createdBy:
            userId,

          createdByName,

          createdByRole:
            role,

          auditor:
            auditor?._id ||
            null,

          auditorName,

          auditorEmail,

          assignedAt:
            auditor
              ? new Date()
              : null,

          assignedBy:
            auditor
              ? userId
              : null,

          assignmentStartDate:
            parsedStartDate,

          assignmentDueDate:
            calculatedDueDate,

          scheduledDate:
            parsedStartDate,

          startDate:
            parsedStartDate,

          dueDate:
            calculatedDueDate,

          durationDays:
            parsedDurationDays,

          status:
            initialStatus,

          paymentStatus:
            "pending",

          basePrice:
            pricing.basePrice,

          additionalCharges:
            pricing.additionalCharges,

          discount:
            pricing.discount,

          tax:
            pricing.tax,

          totalAmount:
            pricing.totalAmount,

          currency:
            pricing.currency,

          questions: [],
        });

      // --------------------------------------------------------
      // QUESTION SNAPSHOT
      // --------------------------------------------------------

      if (createQuestions) {
        await createQuestionSnapshot(
          audit,
          category?._id ||
            null
        );
      }

      // --------------------------------------------------------
      // RECALCULATE
      // --------------------------------------------------------

      await recalculateAudit(
        audit
      );

      // --------------------------------------------------------
      // SAVE AUDIT
      // --------------------------------------------------------

      await audit.save();

      // --------------------------------------------------------
      // ASSIGNMENT
      // Only create assignment if auditor exists.
      // --------------------------------------------------------

      let assignment =
        null;

      if (auditor) {
        const assignmentNumber =
          await generateAssignmentNumber();

        assignment =
          await AuditAssignment.findOneAndUpdate(
            {
              audit:
                audit._id,
            },
            {
              $set: {
                audit:
                  audit._id,

                auditNumber,

                restaurant:
                  restaurant._id,

                restaurantName,

                auditor:
                  auditor._id,

                auditorName,

                auditorEmail,

                assignedBy:
                  userId,

                assignedByName:
                  createdByName,

                assignedByRole:
                  role,

                status:
                  "assigned",

                assignedAt:
                  new Date(),

                startDate:
                  parsedStartDate,

                dueDate:
                  calculatedDueDate,

                durationDays:
                  parsedDurationDays,

                category:
                  category?._id ||
                  null,

                categoryName:
                  category?.name ||
                  "",

                completionPercentage:
                  0,
              },

              $setOnInsert: {
                assignmentNumber,
              },
            },
            {
              upsert: true,
              new: true,
              setDefaultsOnInsert:
                true,
              runValidators: true,
            }
          );
      }

      // --------------------------------------------------------
      // UPDATE RESTAURANT
      // --------------------------------------------------------

      if (auditor) {
        restaurant.assignedAuditor =
          auditor._id;

        restaurant.assignedAuditorName =
          auditorName;

        restaurant.assignedAuditorEmail =
          auditorEmail;

        restaurant.assignedAuditorId =
          auditor.auditorId ||
          "";

        restaurant.assignedBy =
          userId;

        restaurant.assignedByName =
          createdByName;

        restaurant.assignedAt =
          new Date();

        restaurant.auditStatus =
          "assigned";

        if (
          [
            "prospect",
            "active",
          ].includes(
            restaurant.status
          )
        ) {
          restaurant.status =
            "audit_pending";
        }
      } else {
        restaurant.auditStatus =
          "pending";
      }

      restaurant.lastAudit =
        audit._id;

      if (
        parsedStartDate
      ) {
        restaurant.lastAuditDate =
          parsedStartDate;
      }

      await restaurant.save();

      // --------------------------------------------------------
      // NOTIFICATION
      // --------------------------------------------------------

      if (auditor) {
        await createNotification({
          recipient:
            auditor._id,

          type:
            "audit_assigned",

          category:
            "audit",

          priority:
            "high",

          title:
            "New Audit Assigned",

          message:
            `Audit ${audit.auditNumber} for ${restaurantName} has been assigned to you.`,

          actionUrl:
            `/auditor/audits/${audit._id}`,

          actionLabel:
            "View Audit",

          relatedType:
            "Audit",

          relatedId:
            audit._id,

          relatedName:
            audit.auditNumber,

          createdBy:
            userId,
        });
      }

      // --------------------------------------------------------
      // ACTIVITY
      // --------------------------------------------------------

      await createActivityLog({
        req,

        action:
          auditor
            ? "create_audit"
            : "create_audit_draft",

        description:
          auditor
            ? `Audit ${audit.auditNumber} created and assigned to ${auditorName}.`
            : `Audit ${audit.auditNumber} created as a draft.`,

        targetId:
          audit._id,

        targetName:
          audit.auditNumber,

        newValues: {
          auditNumber,

          restaurantId:
            restaurant._id,

          restaurantName,

          auditorId:
            auditor?._id ||
            null,

          auditorName,

          categoryId:
            category?._id ||
            null,

          auditType:
            audit.auditType,

          status:
            audit.status,

          startDate:
            parsedStartDate,

          dueDate:
            calculatedDueDate,

          durationDays:
            parsedDurationDays,

          basePrice:
            audit.basePrice,

          additionalCharges:
            audit.additionalCharges,

          discount:
            audit.discount,

          tax:
            audit.tax,

          totalAmount:
            audit.totalAmount,

          currency:
            audit.currency,
        },
      });

      // --------------------------------------------------------
      // RESULT
      // --------------------------------------------------------

      const populated =
        await populateAudit(
          Audit.findById(
            audit._id
          )
        );

      return res.status(201).json(
        {
          success: true,

          message:
            auditor
              ? "Audit created and assigned successfully."
              : "Audit created successfully.",

          audit:
            populated,

          assignment,

          data:
            populated,
        }
      );
    } catch (error) {
      console.error(
        "Create audit error:",
        error
      );

      if (
        error?.name ===
        "ValidationError"
      ) {
        const errors =
          Object.values(
            error.errors || {}
          ).map(
            (item) => ({
              field:
                item.path,

              message:
                item.message,

              value:
                item.value,
            })
          );

        console.error(
          "Audit validation details:",
          errors
        );

        return res.status(400).json(
          {
            success: false,

            message:
              "Audit validation failed.",

            errors,
          }
        );
      }

      if (
        error?.code ===
        11000
      ) {
        return res.status(400).json(
          {
            success: false,

            message:
              "Duplicate audit number or related unique value.",

            duplicateFields:
              error.keyValue ||
              {},
          }
        );
      }

      return res.status(500).json(
        {
          success: false,

          message:
            "Failed to create audit.",

          error:
            process.env.NODE_ENV ===
            "development"
              ? error.message
              : undefined,
        }
      );
    }
  };

// ============================================================
// GET ALL AUDITS
// ============================================================

export const getAudits =
  async (req, res) => {
    try {
      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(user);

      if (!userId) {
        return res.status(401).json(
          {
            success: false,
            message:
              "Authentication required.",
          }
        );
      }

      const {
        page = 1,
        limit = 20,
        status,
        result,
        restaurantId,
        categoryId,
        auditorId,
        paymentStatus,
        search,
        fromDate,
        toDate,
      } = req.query;

      const pageNumber =
        Math.max(
          1,
          parseInt(
            page,
            10
          ) || 1
        );

      const limitNumber =
        Math.min(
          100,
          Math.max(
            1,
            parseInt(
              limit,
              10
            ) || 20
          )
        );

      const filter = {};

      if (
        role === "auditor"
      ) {
        filter.auditor =
          userId;
      } else if (
        !isAdminRole(role)
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "Unauthorized.",
          }
        );
      }

      if (
        status &&
        VALID_STATUSES.includes(
          status
        )
      ) {
        filter.status =
          status;
      }

      if (result) {
        filter.result =
          result;
      }

      if (
        restaurantId &&
        validObjectId(
          restaurantId
        )
      ) {
        filter.restaurant =
          restaurantId;
      }

      if (
        categoryId &&
        validObjectId(
          categoryId
        )
      ) {
        filter.category =
          categoryId;
      }

      if (
        auditorId &&
        validObjectId(
          auditorId
        )
      ) {
        filter.auditor =
          auditorId;
      }

      if (paymentStatus) {
        filter.paymentStatus =
          paymentStatus;
      }

      if (
        search?.trim()
      ) {
        const regex =
          {
            $regex:
              search.trim(),

            $options:
              "i",
          };

        filter.$or = [
          {
            auditNumber:
              regex,
          },
          {
            title:
              regex,
          },
          {
            restaurantName:
              regex,
          },
          {
            auditorName:
              regex,
          },
          {
            categoryName:
              regex,
          },
          {
            auditType:
              regex,
          },
        ];
      }

      if (
        fromDate ||
        toDate
      ) {
        filter.createdAt =
          {};

        if (fromDate) {
          const date =
            new Date(
              fromDate
            );

          if (
            !Number.isNaN(
              date.getTime()
            )
          ) {
            date.setHours(
              0,
              0,
              0,
              0
            );

            filter.createdAt.$gte =
              date;
          }
        }

        if (toDate) {
          const date =
            new Date(
              toDate
            );

          if (
            !Number.isNaN(
              date.getTime()
            )
          ) {
            date.setHours(
              23,
              59,
              59,
              999
            );

            filter.createdAt.$lte =
              date;
          }
        }

        if (
          !Object.keys(
            filter.createdAt
          ).length
        ) {
          delete filter.createdAt;
        }
      }

      const skip =
        (pageNumber - 1) *
        limitNumber;

      const [
        audits,
        total,
      ] = await Promise.all([
        populateAudit(
          Audit.find(filter)
            .sort({
              createdAt: -1,
            })
            .skip(skip)
            .limit(
              limitNumber
            )
        ),

        Audit.countDocuments(
          filter
        ),
      ]);

      const auditIds =
        audits.map(
          (audit) =>
            audit._id
        );

      const assignments =
        auditIds.length
          ? await AuditAssignment.find(
              {
                audit: {
                  $in:
                    auditIds,
                },
              }
            )
              .select(
                "audit assignmentNumber auditor restaurant status assignedBy assignedAt startDate dueDate durationDays completionPercentage instructions priority"
              )
              .lean()
          : [];

      const assignmentMap =
        new Map(
          assignments.map(
            (item) => [
              item.audit.toString(),
              item,
            ]
          )
        );

      const data =
        audits.map(
          (audit) => {
            const item =
              audit.toObject();

            const assignment =
              assignmentMap.get(
                audit._id.toString()
              );

            return {
              ...item,

              assignment:
                assignment ||
                null,

              startDate:
                assignment?.startDate ||
                item.assignmentStartDate ||
                item.scheduledDate ||
                null,

              dueDate:
                assignment?.dueDate ||
                item.assignmentDueDate ||
                null,

              durationDays:
                assignment?.durationDays ||
                item.durationDays ||
                0,

              completionPercentage:
                assignment?.completionPercentage ??
                item.completionPercentage ??
                0,
            };
          }
        );

      return res.status(200).json(
        {
          success: true,

          audits:
            data,

          data,

          pagination: {
            page:
              pageNumber,

            limit:
              limitNumber,

            total,

            totalPages:
              Math.ceil(
                total /
                  limitNumber
              ),
          },
        }
      );
    } catch (error) {
      console.error(
        "Get audits error:",
        error
      );

      return res.status(500).json(
        {
          success: false,
          message:
            "Failed to fetch audits.",
          error:
            error.message,
        }
      );
    }
  };

// ============================================================
// GET MY AUDITS
// ============================================================

export const getMyAudits =
  async (req, res) => {
    try {
      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      if (
        !userId ||
        getUserRole(user) !==
          "auditor"
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "Only auditors can access their audits.",
          }
        );
      }

      const {
        page = 1,
        limit = 20,
        status,
        search,
      } = req.query;

      const pageNumber =
        Math.max(
          1,
          parseInt(
            page,
            10
          ) || 1
        );

      const limitNumber =
        Math.min(
          100,
          Math.max(
            1,
            parseInt(
              limit,
              10
            ) || 20
          )
        );

      const filter = {
        auditor:
          userId,
      };

      if (
        status &&
        VALID_STATUSES.includes(
          status
        )
      ) {
        filter.status =
          status;
      }

      if (
        search?.trim()
      ) {
        filter.$or = [
          {
            auditNumber: {
              $regex:
                search.trim(),
              $options:
                "i",
            },
          },
          {
            title: {
              $regex:
                search.trim(),
              $options:
                "i",
            },
          },
          {
            restaurantName: {
              $regex:
                search.trim(),
              $options:
                "i",
            },
          },
        ];
      }

      const skip =
        (pageNumber - 1) *
        limitNumber;

      const [
        audits,
        total,
      ] = await Promise.all([
        populateAudit(
          Audit.find(filter)
            .sort({
              scheduledDate:
                1,
              createdAt:
                -1,
            })
            .skip(skip)
            .limit(
              limitNumber
            )
        ),

        Audit.countDocuments(
          filter
        ),
      ]);

      return res.status(200).json(
        {
          success: true,

          audits,

          data:
            audits,

          pagination: {
            page:
              pageNumber,

            limit:
              limitNumber,

            total,

            totalPages:
              Math.ceil(
                total /
                  limitNumber
              ),
          },
        }
      );
    } catch (error) {
      console.error(
        "Get my audits error:",
        error
      );

      return res.status(500).json(
        {
          success: false,
          message:
            "Failed to fetch your audits.",
          error:
            error.message,
        }
      );
    }
  };

// ============================================================
// GET AUDIT BY ID
// ============================================================

export const getAuditById =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json(
          {
            success: false,
            message:
              "Invalid audit ID.",
          }
        );
      }

      const audit =
        await populateAudit(
          Audit.findById(id)
        );

      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message:
              "Audit not found.",
          }
        );
      }

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(user);

      if (
        role === "auditor" &&
        audit.auditor?._id?.toString() !==
          userId?.toString()
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "You are not authorized to view this audit.",
          }
        );
      }

      if (["admin", "superadmin"].includes(role) && audit.status === "submitted") {
      await markUnderReviewIfSubmitted(audit);
    }
    const assignment = await AuditAssignment.findOne(
          {
            audit:
              audit._id,
          }
        )
          .populate(
            "auditor",
            "name fullName firstName lastName email phone auditorId"
          )
          .lean();

      return res.status(200).json(
        {
          success: true,

          audit,

          assignment:
            assignment ||
            null,

          data: {
            ...audit.toObject(),

            assignment:
              assignment ||
              null,
          },
        }
      );
    } catch (error) {
      console.error(
        "Get audit error:",
        error
      );

      return res.status(500).json(
        {
          success: false,
          message:
            "Failed to fetch audit.",
          error:
            error.message,
        }
      );
    }
  };

// ============================================================
// UPDATE AUDIT
// ============================================================

export const updateAudit =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(user);

      if (
        !userId ||
        !isAdminRole(role)
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "Only admin or superadmin can update audits.",
          }
        );
      }

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json(
          {
            success: false,
            message:
              "Invalid audit ID.",
          }
        );
      }

      const audit =
        await Audit.findById(id);

      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message:
              "Audit not found.",
          }
        );
      }

      const oldValues =
        audit.toObject();

      const {
        title,
        description,
        scheduledDate,
        startDate,
        dueDate,
        durationDays,
        notes,
        categoryId,
        auditorId,
        status,
        resultNotes,
        reviewNotes,
        cancellationReason,
      } = req.body;

      if (
        title !== undefined
      ) {
        audit.title =
          title || "";
      }

      if (
        description !==
        undefined
      ) {
        audit.description =
          description || "";
      }

      if (
        notes !== undefined
      ) {
        audit.notes =
          notes || "";
      }

      // --------------------------------------------------------
      // CATEGORY
      // --------------------------------------------------------

      if (
        categoryId !==
        undefined
      ) {
        if (
          !categoryId
        ) {
          audit.category =
            null;

          audit.categoryName =
            "";
        } else {
          if (
            !validObjectId(
              categoryId
            )
          ) {
            return res.status(400).json(
              {
                success: false,
                message:
                  "Invalid category ID.",
              }
            );
          }

          const category =
            await AuditCategory.findById(
              categoryId
            );

          if (!category) {
            return res.status(404).json(
              {
                success: false,
                message:
                  "Audit category not found.",
              }
            );
          }

          audit.category =
            category._id;

          audit.categoryName =
            category.name ||
            "";
        }
      }

      // --------------------------------------------------------
      // AUDIT TYPE
      // --------------------------------------------------------

      if (
        req.body.auditType !==
        undefined
      ) {
        audit.auditType =
          req.body.auditType ||
          "Restaurant Audit";
      }

      // --------------------------------------------------------
      // DATES
      // --------------------------------------------------------

      const requestedStart =
        startDate !==
        undefined
          ? startDate
          : scheduledDate !==
            undefined
          ? scheduledDate
          : undefined;

      if (
        requestedStart !==
        undefined
      ) {
        if (
          requestedStart ===
          null ||
          requestedStart ===
          ""
        ) {
          audit.scheduledDate =
            null;

          audit.startDate =
            null;

          audit.assignmentStartDate =
            null;
        } else {
          const parsedStart =
            parseOptionalDate(
              requestedStart
            );

          if (!parsedStart) {
            return res.status(400).json(
              {
                success: false,
                message:
                  "Invalid start date.",
              }
            );
          }

          audit.scheduledDate =
            parsedStart;

          audit.startDate =
            parsedStart;

          audit.assignmentStartDate =
            parsedStart;
        }
      }

      // --------------------------------------------------------
      // DURATION
      // --------------------------------------------------------

      if (
        durationDays !==
        undefined
      ) {
        const parsed =
          Number(
            durationDays
          );

        if (
          !Number.isFinite(
            parsed
          ) ||
          parsed <= 0
        ) {
          return res.status(400).json(
            {
              success: false,
              message:
                "Duration must be greater than 0 days.",
            }
          );
        }

        audit.durationDays =
          parsed;
      }

      // --------------------------------------------------------
      // DUE DATE
      // --------------------------------------------------------

      if (
        dueDate !==
        undefined
      ) {
        if (
          dueDate ===
            null ||
          dueDate ===
            ""
        ) {
          audit.dueDate =
            null;

          audit.assignmentDueDate =
            null;
        } else {
          const parsedDue =
            parseOptionalDate(
              dueDate
            );

          if (!parsedDue) {
            return res.status(400).json(
              {
                success: false,
                message:
                  "Invalid due date.",
              }
            );
          }

          audit.dueDate =
            parsedDue;

          audit.assignmentDueDate =
            parsedDue;
        }
      } else if (
        audit.assignmentStartDate &&
        audit.durationDays
      ) {
        const calculated =
          calculateDueDate(
            audit.assignmentStartDate,
            audit.durationDays
          );

        if (calculated) {
          audit.dueDate =
            calculated;

          audit.assignmentDueDate =
            calculated;
        }
      }

      if (
        audit.assignmentStartDate &&
        audit.assignmentDueDate &&
        audit.assignmentDueDate <=
          audit.assignmentStartDate
      ) {
        return res.status(400).json(
          {
            success: false,
            message:
              "Due date must be after the start date.",
          }
        );
      }

      // --------------------------------------------------------
      // PRICING
      // --------------------------------------------------------

      if (
        req.body.basePrice !==
          undefined ||
        req.body.additionalCharges !==
          undefined ||
        req.body.discount !==
          undefined ||
        req.body.tax !==
          undefined ||
        req.body.currency !==
          undefined ||
        req.body.pricing !==
          undefined
      ) {
        const pricing =
          normalizePricing(
            req.body
          );

        audit.basePrice =
          pricing.basePrice;

        audit.additionalCharges =
          pricing.additionalCharges;

        audit.discount =
          pricing.discount;

        audit.tax =
          pricing.tax;

        audit.totalAmount =
          pricing.totalAmount;

        audit.currency =
          pricing.currency;
      }

      // --------------------------------------------------------
      // RESULT / REVIEW / CANCEL
      // --------------------------------------------------------

      if (
        resultNotes !==
        undefined
      ) {
        audit.resultNotes =
          resultNotes || "";
      }

      if (
        reviewNotes !==
        undefined
      ) {
        audit.reviewNotes =
          reviewNotes || "";
      }

      if (
        cancellationReason !==
        undefined
      ) {
        audit.cancellationReason =
          cancellationReason ||
          "";
      }

      // --------------------------------------------------------
      // AUDITOR
      // --------------------------------------------------------

      let auditorChanged =
        false;

      if (
        auditorId !==
        undefined
      ) {
        if (
          auditorId ===
            null ||
          auditorId ===
            ""
        ) {
          auditorChanged =
            Boolean(
              audit.auditor
            );

          audit.auditor =
            null;

          audit.auditorName =
            "";

          audit.auditorEmail =
            "";

          audit.assignedAt =
            null;

          audit.assignedBy =
            null;

          if (
            [
              "assigned",
              "accepted",
            ].includes(
              audit.status
            )
          ) {
            audit.status =
              "draft";
          }
        } else {
          if (
            !validObjectId(
              auditorId
            )
          ) {
            return res.status(400).json(
              {
                success: false,
                message:
                  "Invalid auditor ID.",
              }
            );
          }

          const auditor =
            await User.findOne({
              _id: auditorId,

              role: "auditor",

              status: "active",

              isDeleted: {
                $ne: true,
              },
            });

          if (!auditor) {
            return res.status(404).json(
              {
                success: false,
                message:
                  "Active auditor not found.",
              }
            );
          }

          auditorChanged =
            !audit.auditor ||
            audit.auditor.toString() !==
              auditor._id.toString();

          audit.auditor =
            auditor._id;

          audit.auditorName =
            getUserName(
              auditor
            );

          audit.auditorEmail =
            auditor.email ||
            "";

          audit.assignedAt =
            new Date();

          audit.assignedBy =
            userId;

          if (
            [
              "draft",
              "pending",
            ].includes(
              audit.status
            )
          ) {
            audit.status =
              "assigned";
          }

          const restaurant =
            await Restaurant.findById(
              audit.restaurant
            );

          if (restaurant) {
            restaurant.assignedAuditor =
              auditor._id;

            restaurant.assignedAuditorName =
              getUserName(
                auditor
              );

            restaurant.assignedAuditorEmail =
              auditor.email ||
              "";

            restaurant.assignedAuditorId =
              auditor.auditorId ||
              "";

            restaurant.assignedBy =
              userId;

            restaurant.assignedByName =
              getUserName(
                user
              );

            restaurant.assignedAt =
              new Date();

            restaurant.auditStatus =
              "assigned";

            if (
              [
                "prospect",
                "active",
              ].includes(
                restaurant.status
              )
            ) {
              restaurant.status =
                "audit_pending";
            }

            await restaurant.save();
          }
        }
      }

      // --------------------------------------------------------
      // STATUS
      // --------------------------------------------------------

      if (
        status !== undefined
      ) {
        if (
          !VALID_STATUSES.includes(
            status
          )
        ) {
          return res.status(400).json(
            {
              success: false,
              message:
                `Invalid audit status. Allowed statuses: ${VALID_STATUSES.join(
                  ", "
                )}.`,
            }
          );
        }

        audit.status =
          status;
      }

      // --------------------------------------------------------
      // RECALCULATE + SAVE
      // --------------------------------------------------------

      await recalculateAudit(
        audit
      );

      await audit.save();

      // --------------------------------------------------------
      // ASSIGNMENT SYNC
      // --------------------------------------------------------

      let assignment =
        await AuditAssignment.findOne(
          {
            audit:
              audit._id,
          }
        );

      if (audit.auditor) {
        if (!assignment) {
          assignment =
            await AuditAssignment.create(
              {
                assignmentNumber:
                  await generateAssignmentNumber(),

                audit:
                  audit._id,

                auditNumber:
                  audit.auditNumber,

                restaurant:
                  audit.restaurant,

                restaurantName:
                  audit.restaurantName ||
                  "",

                auditor:
                  audit.auditor,

                auditorName:
                  audit.auditorName ||
                  "",

                auditorEmail:
                  audit.auditorEmail ||
                  "",

                assignedBy:
                  audit.assignedBy ||
                  userId,

                assignedByName:
                  getUserName(
                    user
                  ),

                assignedByRole:
                  role,

                assignedAt:
                  audit.assignedAt ||
                  new Date(),

                startDate:
                  audit.assignmentStartDate ||
                  null,

                dueDate:
                  audit.assignmentDueDate ||
                  null,

                durationDays:
                  audit.durationDays ||
                  7,

                category:
                  audit.category ||
                  null,

                categoryName:
                  audit.categoryName ||
                  "",

                status:
                  audit.status,

                completionPercentage:
                  audit.completionPercentage ||
                  0,
              }
            );
        } else {
          assignment.auditor =
            audit.auditor;

          assignment.auditorName =
            audit.auditorName;

          assignment.auditorEmail =
            audit.auditorEmail;

          assignment.startDate =
            audit.assignmentStartDate ||
            null;

          assignment.dueDate =
            audit.assignmentDueDate ||
            null;

          assignment.durationDays =
            audit.durationDays ||
            7;

          assignment.category =
            audit.category ||
            null;

          assignment.categoryName =
            audit.categoryName ||
            "";

          if (
            auditorChanged
          ) {
            assignment.status =
              "assigned";

            assignment.assignedBy =
              userId;

            assignment.assignedByName =
              getUserName(
                user
              );

            assignment.assignedByRole =
              role;

            assignment.assignedAt =
              new Date();
          } else if (
            status
          ) {
            assignment.status =
              status;
          }

          await assignment.save();
        }
      } else if (
        assignment
      ) {
        await AuditAssignment.findByIdAndDelete(
          assignment._id
        );

        assignment =
          null;
      }

      // --------------------------------------------------------
      // NOTIFICATION
      // --------------------------------------------------------

      if (
        auditorChanged &&
        audit.auditor
      ) {
        await createNotification({
          recipient:
            audit.auditor,

          type:
            "audit_assigned",

          category:
            "audit",

          priority:
            "high",

          title:
            "Audit Assigned",

          message:
            `Audit ${audit.auditNumber} has been assigned to you.`,

          actionUrl:
            `/auditor/audits/${audit._id}`,

          actionLabel:
            "View Audit",

          relatedType:
            "Audit",

          relatedId:
            audit._id,

          relatedName:
            audit.auditNumber,

          createdBy:
            userId,
        });
      }

      // --------------------------------------------------------
      // ACTIVITY
      // --------------------------------------------------------

      await createActivityLog({
        req,

        action:
          auditorChanged
            ? "assign_audit"
            : "update_audit",

        description:
          auditorChanged
            ? `Audit ${audit.auditNumber} assigned to ${audit.auditorName}.`
            : `Audit ${audit.auditNumber} updated.`,

        targetId:
          audit._id,

        targetName:
          audit.auditNumber,

        oldValues,

        newValues: {
          ...audit.toObject(),

          assignment:
            assignment?.toObject?.() ||
            assignment ||
            null,
        },
      });

      const populated =
        await populateAudit(
          Audit.findById(id)
        );

      return res.status(200).json(
        {
          success: true,

          message:
            auditorChanged
              ? "Audit assigned successfully."
              : "Audit updated successfully.",

          audit:
            populated,

          assignment,

          data:
            populated,
        }
      );
    } catch (error) {
      console.error(
        "Update audit error:",
        error
      );

      if (
        error?.name ===
        "ValidationError"
      ) {
        return res.status(400).json(
          {
            success: false,

            message:
              "Audit validation failed.",

            errors:
              Object.values(
                error.errors ||
                  {}
              ).map(
                (item) => ({
                  field:
                    item.path,

                  message:
                    item.message,
                })
              ),
          }
        );
      }

      return res.status(500).json(
        {
          success: false,

          message:
            "Failed to update audit.",

          error:
            error.message,
        }
      );
    }
  };

// ============================================================
// ACCEPT AUDIT
// ============================================================

export const acceptAudit =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      if (
        !userId ||
        getUserRole(user) !==
          "auditor"
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "Only auditors can accept audits.",
          }
        );
      }

      const audit =
        await Audit.findById(id);

      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message:
              "Audit not found.",
          }
        );
      }

      if (
        !audit.auditor ||
        audit.auditor.toString() !==
          userId.toString()
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "This audit is not assigned to you.",
          }
        );
      }

      if (["accepted", "in_progress"].includes(audit.status)) {
      const already = await populateAudit(Audit.findById(audit._id));
      return res.status(200).json({ success: true, message: "Audit already accepted.", audit: already, data: already });
    }
    if ( audit.status !== "assigned" ) {
        return res.status(400).json(
          {
            success: false,
            message:
              `Audit cannot be accepted from "${audit.status}" status.`,
          }
        );
      }

      audit.status =
        "accepted";

      audit.acceptedAt =
        new Date();

      await audit.save();
    await syncRelatedRecords(audit);

      await AuditAssignment.findOneAndUpdate(
        {
          audit:
            audit._id,

          auditor:
            userId,
        },
        {
          status:
            "accepted",

          acceptedAt:
            new Date(),
        }
      );

      await createNotification({
        recipient:
          audit.createdBy,

        type:
          "audit_accepted",

        category:
          "audit",

        title:
          "Audit Accepted",

        message:
          `Audit ${audit.auditNumber} has been accepted by ${getUserName(
            user
          )}.`,

        actionUrl:
          `/admin/audits/${audit._id}`,

        actionLabel:
          "View Audit",

        relatedType:
          "Audit",

        relatedId:
          audit._id,

        relatedName:
          audit.auditNumber,

        createdBy:
          userId,
      });

      await createActivityLog({
        req,

        action:
          "accept_audit",

        description:
          `Audit ${audit.auditNumber} accepted.`,

        targetId:
          audit._id,

        targetName:
          audit.auditNumber,
      });

      const populated =
        await populateAudit(
          Audit.findById(
            audit._id
          )
        );

      return res.status(200).json(
        {
          success: true,

          message:
            "Audit accepted successfully.",

          audit:
            populated,

          data:
            populated,
        }
      );
    } catch (error) {
      console.error(
        "Accept audit error:",
        error
      );

      return res.status(500).json(
        {
          success: false,

          message:
            "Failed to accept audit.",

          error:
            error.message,
        }
      );
    }
  };

// ============================================================
// START AUDIT
// ============================================================

export const startAudit =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      if (
        !userId ||
        getUserRole(user) !==
          "auditor"
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "Only auditors can start audits.",
          }
        );
      }

      const audit =
        await Audit.findById(id);

      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message:
              "Audit not found.",
          }
        );
      }

      if (
        !audit.auditor ||
        audit.auditor.toString() !==
          userId.toString()
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "This audit is not assigned to you.",
          }
        );
      }

      if (audit.status === "in_progress") {
      const current = await populateAudit(Audit.findById(audit._id));
      return res.status(200).json({ success: true, message: "Audit is already in progress.", audit: current, data: current });
    }
    if ( !["assigned", "accepted", "rejected"].includes(audit.status) ) {
        return res.status(400).json(
          {
            success: false,
            message:
              `Audit cannot be started from "${audit.status}" status.`,
          }
        );
      }

      audit.status =
        "in_progress";

      audit.startedAt =
        new Date();

      await audit.save();
    await syncRelatedRecords(audit);

      await AuditAssignment.findOneAndUpdate(
        {
          audit:
            audit._id,

          auditor:
            userId,
        },
        {
          status:
            "in_progress",

          startedAt:
            new Date(),

          completionPercentage:
            0,
        }
      );

      const restaurant =
        await Restaurant.findById(
          audit.restaurant
        );

      if (restaurant) {
        restaurant.auditStatus =
          "in_progress";

        restaurant.status =
          "audit_in_progress";

        await restaurant.save();
      }

      await createNotification({
        recipient:
          audit.createdBy,

        type:
          "audit_started",

        category:
          "audit",

        title:
          "Audit Started",

        message:
          `Audit ${audit.auditNumber} has been started.`,

        actionUrl:
          `/admin/audits/${audit._id}`,

        actionLabel:
          "View Audit",

        relatedType:
          "Audit",

        relatedId:
          audit._id,

        relatedName:
          audit.auditNumber,

        createdBy:
          userId,
      });

      await createActivityLog({
        req,

        action:
          "start_audit",

        description:
          `Audit ${audit.auditNumber} started.`,

        targetId:
          audit._id,

        targetName:
          audit.auditNumber,
      });

      const populated =
        await populateAudit(
          Audit.findById(
            audit._id
          )
        );

      return res.status(200).json(
        {
          success: true,

          message:
            "Audit started successfully.",

          audit:
            populated,

          data:
            populated,
        }
      );
    } catch (error) {
      console.error(
        "Start audit error:",
        error
      );

      return res.status(500).json(
        {
          success: false,

          message:
            "Failed to start audit.",

          error:
            error.message,
        }
      );
    }
  };

// ============================================================
// GET AUDIT QUESTIONS
// ============================================================

// ============================================================
// GET AUDIT QUESTIONS
// ============================================================

export const getAuditQuestions =
  async (req, res) => {
    try {
      const { id } = req.params;

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      // --------------------------------------------------------
      // VALIDATE AUDIT ID
      // --------------------------------------------------------

      if (!validObjectId(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid audit ID.",
        });
      }

      // --------------------------------------------------------
      // AUTHENTICATION
      // --------------------------------------------------------

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
      }

      // --------------------------------------------------------
      // LOAD AUDIT
      // --------------------------------------------------------

      const audit =
        await Audit.findById(id).select(
          "auditor status questions category categoryName auditType"
        );

      if (!audit) {
        return res.status(404).json({
          success: false,
          message: "Audit not found.",
        });
      }

      // --------------------------------------------------------
      // AUDITOR AUTHORIZATION
      // --------------------------------------------------------

      if (
        getUserRole(user) === "auditor" &&
        audit.auditor?.toString() !==
          userId.toString()
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to view these questions.",
        });
      }

      // --------------------------------------------------------
      // IMPORTANT
      // --------------------------------------------------------
      //
      // Audit.questions is only a snapshot.
      //
      // It may contain an old/partial list.
      //
      // AuditQuestion is the master collection.
      //
      // Therefore ALWAYS load the active master questions
      // instead of returning the snapshot immediately.
      //
      // --------------------------------------------------------

      const questionFilter = {
        isActive: true,
      };

      // --------------------------------------------------------
      // CATEGORY FILTER
      // --------------------------------------------------------
      //
      // If this audit has a category, return all active
      // questions belonging to that category.
      //
      // If the audit has no category, return all active
      // questions.
      //
      // --------------------------------------------------------

      if (audit.category) {
        questionFilter.category =
          audit.category;
      }

      // --------------------------------------------------------
      // LOAD ALL MASTER QUESTIONS
      // --------------------------------------------------------

      let questions =
        await AuditQuestion.find(
          questionFilter
        )
          .sort({
            order: 1,
            createdAt: 1,
          })
          .populate(
            "category",
            "name slug code type"
          )
          .lean();

      // --------------------------------------------------------
      // FALLBACK
      // --------------------------------------------------------
      //
      // If the audit has a category but there are no active
      // questions in that category, do NOT silently return
      // the old partial snapshot.
      //
      // Instead, return the snapshot only when it is actually
      // the only available source.
      //
      // --------------------------------------------------------

      // A submitted / finished audit keeps the checklist it was done
      // against: questions added to the master list later must not be
      // merged into it (that would change its score and report).
      const snapshotLocked = [
        "submitted",
        "under_review",
        "approved",
        "completed",
        "cancelled",
      ].includes(audit.status);

      if (
        (questions.length === 0 || snapshotLocked) &&
        Array.isArray(audit.questions) &&
        audit.questions.length > 0
      ) {
        questions =
          audit.questions.map(
            (question) => {
              const item =
                typeof question.toObject ===
                "function"
                  ? question.toObject()
                  : {
                      ...question,
                    };

              return {
                ...item,

                _id:
                  item.questionId ||
                  item._id,

                id:
                  item.questionId ||
                  item._id,

                questionId:
                  item.questionId ||
                  item._id,

                question:
                  item.question ||
                  item.questionText ||
                  "",

                questionNumber:
                  item.questionNumber ||
                  "",

                category:
                  item.category ||
                  "",

                section:
                  item.section ||
                  "",

                type:
                  item.type ||
                  "yes_no",

                required:
                  Boolean(
                    item.required
                  ),

                answer:
                  item.answer ??
                  null,

                comment:
                  item.comment ||
                  "",

                score:
                  Number(
                    item.score || 0
                  ),

                maxScore:
                  Number(
                    item.maxScore || 0
                  ),

                status:
                  item.status ||
                  "pending",
              };
            }
          );
      }

      // --------------------------------------------------------
      // PRESERVE EXISTING ANSWERS
      // --------------------------------------------------------
      //
      // The master questions contain the question definition.
      // The audit snapshot contains auditor progress.
      //
      // Merge the two so that going back to Perform Audit does
      // NOT lose already submitted answers.
      //
      // --------------------------------------------------------

      const snapshotMap =
        new Map();

      if (
        Array.isArray(
          audit.questions
        )
      ) {
        audit.questions.forEach(
          (snapshot) => {
            const questionId =
              snapshot.questionId?.toString();

            if (questionId) {
              snapshotMap.set(
                questionId,
                snapshot
              );
            }
          }
        );
      }

      const mergedQuestions =
        questions.map(
          (question) => {
            const questionId =
              (
                question._id ||
                question.questionId
              )?.toString();

            const snapshot =
              questionId
                ? snapshotMap.get(
                    questionId
                  )
                : null;

            return {
              ...question,

              _id:
                question._id ||
                question.questionId,

              id:
                question._id ||
                question.questionId,

              questionId:
                question._id ||
                question.questionId,

              question:
                question.question ||
                question.questionText ||
                "",

              questionNumber:
                question.questionNumber ||
                snapshot?.questionNumber ||
                "",

              category:
                question.categoryName ||
                question.category?.name ||
                snapshot?.category ||
                "",

              categoryName:
                question.categoryName ||
                question.category?.name ||
                snapshot?.category ||
                "",

              section:
                question.section ||
                snapshot?.section ||
                "",

              type:
                question.type ||
                snapshot?.type ||
                "yes_no",

              required:
                Boolean(
                  question.required ??
                    snapshot?.required
                ),

              // ------------------------------------------------
              // PRESERVE AUDITOR ANSWER
              // ------------------------------------------------

              answer:
                snapshot?.answer ??
                null,

              comment:
                snapshot?.comment ||
                "",

              score:
                Number(
                  snapshot?.score || 0
                ),

              status:
                snapshot?.status ||
                "pending",

              answeredAt:
                snapshot?.answeredAt ||
                null,

              evidenceRequired:
                Boolean(
                  question.evidenceRequired ??
                    snapshot?.evidenceRequired
                ),

              evidenceCount:
                Number(
                  snapshot?.evidenceCount ||
                    0
                ),

              evidence:
                snapshot?.evidence ||
                [],

              correctiveActionRequired:
                Boolean(
                  question.correctiveActionRequired ??
                    snapshot?.correctiveActionRequired
                ),

              maxScore:
                Number(
                  question.maxScore ??
                    snapshot?.maxScore ??
                    0
                ),

              weight:
                Number(
                  question.weight ??
                    snapshot?.weight ??
                    1
                ),
            };
          }
        );

      // --------------------------------------------------------
      // SYNCHRONIZE AUDIT SNAPSHOT
      // --------------------------------------------------------
      //
      // This is important.
      //
      // If the audit previously had only 1 question in its
      // snapshot, update it to contain ALL current active
      // questions.
      //
      // Existing answers are preserved.
      //
      // --------------------------------------------------------

      const synchronizedSnapshot =
        mergedQuestions.map(
          (question) => ({
            questionId:
              question._id ||
              question.questionId,

            question:
              question.question ||
              "",

            questionNumber:
              question.questionNumber ||
              "",

            category:
              question.categoryName ||
              question.category?.name ||
              "",

            section:
              question.section ||
              "",

            type:
              question.type ||
              "yes_no",

            required:
              Boolean(
                question.required
              ),

            answer:
              question.answer ??
              null,

            comment:
              question.comment ||
              "",

            score:
              Number(
                question.score || 0
              ),

            maxScore:
              Number(
                question.maxScore || 0
              ),

            weight:
              Number(
                question.weight || 1
              ),

            status:
              question.status ||
              "pending",

            answeredAt:
              question.answeredAt ||
              null,

            evidenceRequired:
              Boolean(
                question.evidenceRequired
              ),

            evidenceCount:
              Number(
                question.evidenceCount ||
                  0
              ),

            evidence:
              question.evidence ||
              [],

            correctiveActionRequired:
              Boolean(
                question.correctiveActionRequired
              ),
          })
        );

      // --------------------------------------------------------
      // UPDATE AUDIT SNAPSHOT ONLY WHEN NEEDED
      // --------------------------------------------------------

      const currentQuestionIds =
        Array.isArray(
          audit.questions
        )
          ? audit.questions.map(
              (item) =>
                item.questionId?.toString()
            )
          : [];

      const newQuestionIds =
        synchronizedSnapshot.map(
          (item) =>
            item.questionId?.toString()
        );

      const snapshotChanged =
        JSON.stringify(
          currentQuestionIds
        ) !==
        JSON.stringify(
          newQuestionIds
        );

      if (snapshotChanged && !snapshotLocked) {
        audit.questions =
          synchronizedSnapshot;

        // ------------------------------------------------------
        // RECALCULATE TOTALS
        // ------------------------------------------------------

        await recalculateAudit(
          audit
        );

        await audit.save();
      }

      // --------------------------------------------------------
      // RESPONSE
      // --------------------------------------------------------

      return res.status(200).json({
        success: true,

        count:
          mergedQuestions.length,

        totalQuestions:
          mergedQuestions.length,

        questions:
          mergedQuestions,

        data:
          mergedQuestions,
      });
    } catch (error) {
      console.error(
        "Get audit questions error:",
        error
      );

      return res.status(500).json({
        success: false,

        message:
          "Failed to fetch audit questions.",

        error:
          process.env.NODE_ENV ===
          "development"
            ? error.message
            : undefined,
      });
    }
  };

// ============================================================
// SUBMIT RESPONSE
// ============================================================

// ============================================================
// SUBMIT RESPONSE
// ============================================================

export const submitResponse =
  async (req, res) => {
    try {
      /*
      |--------------------------------------------------------------------------
      | REQUEST DATA
      |--------------------------------------------------------------------------
      */

      const {
        auditId,
        questionId,
        answer,
        normalizedAnswer,
        comment,
        score,
        result,
        evidenceRequired,
        evidenceCount = 0,
        evidence = [],
        correctiveActionRequired,
      } = req.body;

      /*
      |--------------------------------------------------------------------------
      | AUTHENTICATION
      |--------------------------------------------------------------------------
      */

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      const userRole =
        getUserRole(user);

      /*
      |--------------------------------------------------------------------------
      | ONLY AUDITOR CAN SUBMIT RESPONSE
      |--------------------------------------------------------------------------
      */

      if (
        !userId ||
        userRole !== "auditor"
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only auditors can submit audit responses.",
        });
      }

      /*
      |--------------------------------------------------------------------------
      | VALIDATE USER ROLE
      |--------------------------------------------------------------------------
      |
      | AuditResponse.answeredByRole is required.
      |
      */

      const answeredByRole =
        String(
          userRole || ""
        )
          .trim()
          .toLowerCase();

      if (
        ![
          "superadmin",
          "admin",
          "auditor",
        ].includes(
          answeredByRole
        )
      ) {
        return res.status(401).json({
          success: false,
          message:
            "Authenticated user role is missing or invalid.",
        });
      }

      /*
      |--------------------------------------------------------------------------
      | VALIDATE IDS
      |--------------------------------------------------------------------------
      */

      if (
        !auditId ||
        !questionId ||
        !validObjectId(
          auditId
        ) ||
        !validObjectId(
          questionId
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Valid audit ID and question ID are required.",
        });
      }

      /*
      |--------------------------------------------------------------------------
      | LOAD AUDIT
      |--------------------------------------------------------------------------
      */

      const audit =
        await Audit.findById(
          auditId
        );

      if (!audit) {
        return res.status(404).json({
          success: false,
          message:
            "Audit not found.",
        });
      }

      /*
      |--------------------------------------------------------------------------
      | VERIFY AUDITOR ASSIGNMENT
      |--------------------------------------------------------------------------
      */

      if (
        !audit.auditor ||
        audit.auditor.toString() !==
          userId.toString()
      ) {
        return res.status(403).json({
          success: false,
          message:
            "This audit is not assigned to you.",
        });
      }

      /*
      |--------------------------------------------------------------------------
      | AUDIT STATUS
      |--------------------------------------------------------------------------
      |
      | Responses are allowed only after the auditor has:
      |
      | assigned -> accepted -> in_progress
      |
      */

      if (
        !["assigned", "accepted", "in_progress", "rejected"].includes(audit.status)
      ) {
        return res.status(400).json({
          success: false,
          message:
            `Audit is not open for responses. Current status: ${audit.status}.`,
          status:
            audit.status,
        });
      }

      /*
      |--------------------------------------------------------------------------
      | LOAD QUESTION
      |--------------------------------------------------------------------------
      */

      const question =
        await AuditQuestion.findById(
          questionId
        ).populate(
          "category",
          "name"
        );

      if (!question) {
        return res.status(404).json({
          success: false,
          message:
            "Question not found.",
        });
      }

      /*
      |--------------------------------------------------------------------------
      | VERIFY QUESTION BELONGS TO AUDIT
      |--------------------------------------------------------------------------
      |
      | If the audit contains a question snapshot, make sure the
      | submitted question actually belongs to this audit.
      |
      */

      if (
        Array.isArray(
          audit.questions
        ) &&
        audit.questions.length > 0
      ) {
        const questionExists =
          audit.questions.some(
            (item) =>
              item.questionId?.toString() ===
              questionId.toString()
          );

        if (
          !questionExists
        ) {
          return res.status(400).json({
            success: false,
            message:
              "This question does not belong to the selected audit.",
          });
        }
      }

      /*
      |--------------------------------------------------------------------------
      | EVIDENCE REQUIREMENT
      |--------------------------------------------------------------------------
      */

      const requiresEvidence =
        Boolean(
          evidenceRequired
        ) ||
        Boolean(
          question.evidenceRequired
        );

      /*
      |--------------------------------------------------------------------------
      | NORMALIZE RESULT
      |--------------------------------------------------------------------------
      */

      const normalizedResult =
        [
          "pass",
          "fail",
          "not_applicable",
        ].includes(
          result
        )
          ? result
          : "pending";

      /*
      |--------------------------------------------------------------------------
      | FAILED RESPONSE
      |--------------------------------------------------------------------------
      */

      const isFail =
        normalizedResult ===
        "fail";

      /*
      |--------------------------------------------------------------------------
      | SAFE EVIDENCE COUNT
      |--------------------------------------------------------------------------
      */

      const safeEvidenceCount =
        Math.max(
          0,
          Number(
            evidenceCount || 0
          )
        );

      /*
      |--------------------------------------------------------------------------
      | SAFE EVIDENCE ARRAY
      |--------------------------------------------------------------------------
      */

      const safeEvidence =
        Array.isArray(
          evidence
        )
          ? evidence.filter(
              Boolean
            )
          : [];

      /*
      |--------------------------------------------------------------------------
      | ACTUAL EVIDENCE COUNT
      |--------------------------------------------------------------------------
      */

      const actualEvidenceCount =
        Math.max(
          safeEvidenceCount,
          safeEvidence.length
        );

      /*
      |--------------------------------------------------------------------------
      | MINIMUM REQUIRED EVIDENCE
      |--------------------------------------------------------------------------
      */

      const minimumEvidence =
        Math.max(
          1,
          Number(
            question.minimumEvidence ||
              1
          )
        );

      /*
      |--------------------------------------------------------------------------
      | VALIDATE REQUIRED EVIDENCE
      |--------------------------------------------------------------------------
      */

      if (
        requiresEvidence &&
        isFail &&
        actualEvidenceCount <
          minimumEvidence
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Evidence is required for this failed question.",
          evidenceRequired:
            true,
          evidenceCount:
            actualEvidenceCount,
          minimumEvidence,
        });
      }

      /*
      |--------------------------------------------------------------------------
      | NORMALIZED ANSWER
      |--------------------------------------------------------------------------
      |
      | The frontend may send normalizedAnswer.
      | If not, calculate it here.
      |
      */

      let safeNormalizedAnswer =
        "";

      if (
        normalizedAnswer !==
          undefined &&
        normalizedAnswer !==
          null &&
        normalizedAnswer !== ""
      ) {
        safeNormalizedAnswer =
          String(
            normalizedAnswer
          )
            .trim()
            .toLowerCase();
      } else if (
        answer !== undefined &&
        answer !== null &&
        answer !== ""
      ) {
        if (
          typeof answer ===
          "string"
        ) {
          safeNormalizedAnswer =
            answer
              .trim()
              .toLowerCase();
        } else {
          safeNormalizedAnswer =
            String(
              answer
            )
              .trim()
              .toLowerCase();
        }
      }

      /*
      |--------------------------------------------------------------------------
      | SAFE SCORE
      |--------------------------------------------------------------------------
      */

      const maxScore =
        Number(
          question.maxScore || 0
        );

      let safeScore =
        Number(score);

      if (
        !Number.isFinite(
          safeScore
        )
      ) {
        safeScore = 0;
      }

      safeScore =
        Math.max(
          0,
          Math.min(
            safeScore,
            maxScore
          )
        );

      /*
      |--------------------------------------------------------------------------
      | CORRECTIVE ACTION
      |--------------------------------------------------------------------------
      */

      const requiresCorrectiveAction =
        Boolean(
          correctiveActionRequired
        ) ||
        Boolean(
          question.correctiveActionRequired
        );

      /*
      |--------------------------------------------------------------------------
      | USER NAME
      |--------------------------------------------------------------------------
      */

      const answeredByName =
        getUserName(user);

      /*
      |--------------------------------------------------------------------------
      | FIND EXISTING RESPONSE
      |--------------------------------------------------------------------------
      */

      let response =
        await AuditResponse.findOne({
          audit:
            audit._id,

          question:
            question._id,
        });

      /*
      |--------------------------------------------------------------------------
      | CREATE NEW RESPONSE
      |--------------------------------------------------------------------------
      */

      if (!response) {
        response =
          new AuditResponse({
            /*
            |--------------------------------------------------------------------------
            | RESPONSE NUMBER
            |--------------------------------------------------------------------------
            */

            responseNumber:
              await generateResponseNumber(),

            /*
            |--------------------------------------------------------------------------
            | AUDIT
            |--------------------------------------------------------------------------
            */

            audit:
              audit._id,

            auditNumber:
              audit.auditNumber,

            /*
            |--------------------------------------------------------------------------
            | RESTAURANT
            |--------------------------------------------------------------------------
            */

            restaurant:
              audit.restaurant,

            restaurantName:
              audit.restaurantName ||
              "",

            /*
            |--------------------------------------------------------------------------
            | QUESTION
            |--------------------------------------------------------------------------
            */

            question:
              question._id,

            questionNumber:
              question.questionNumber ||
              "",

            questionText:
              question.question ||
              "",

            /*
            |--------------------------------------------------------------------------
            | CATEGORY
            |--------------------------------------------------------------------------
            */

            category:
              question.category?._id ||
              question.category ||
              null,

            categoryName:
              question.categoryName ||
              question.category?.name ||
              "",

            section:
              question.section ||
              "",

            /*
            |--------------------------------------------------------------------------
            | ANSWER TYPE
            |--------------------------------------------------------------------------
            */

            answerType:
              question.type ||
              "yes_no",

            /*
            |--------------------------------------------------------------------------
            | ANSWER
            |--------------------------------------------------------------------------
            */

            answer,

            normalizedAnswer:
              safeNormalizedAnswer,

            /*
            |--------------------------------------------------------------------------
            | COMMENT
            |--------------------------------------------------------------------------
            */

            comment:
              comment || "",

            /*
            |--------------------------------------------------------------------------
            | SCORE
            |--------------------------------------------------------------------------
            */

            score:
              safeScore,

            maxScore,

            weight:
              Number(
                question.weight || 1
              ),

            /*
            |--------------------------------------------------------------------------
            | RESULT
            |--------------------------------------------------------------------------
            */

            result:
              normalizedResult,

            /*
            |--------------------------------------------------------------------------
            | STATUS
            |--------------------------------------------------------------------------
            */

            status:
              "answered",

            /*
            |--------------------------------------------------------------------------
            | EVIDENCE
            |--------------------------------------------------------------------------
            */

            evidenceRequired:
              requiresEvidence,

            evidenceCount:
              actualEvidenceCount,

            evidence:
              safeEvidence,

            /*
            |--------------------------------------------------------------------------
            | CORRECTIVE ACTION
            |--------------------------------------------------------------------------
            */

            correctiveActionRequired:
              requiresCorrectiveAction,

            /*
            |--------------------------------------------------------------------------
            | ANSWERED BY
            |--------------------------------------------------------------------------
            |
            | THIS FIXES:
            |
            | answeredByRole:
            | Path `answeredByRole` is required
            |
            */

            answeredBy:
              userId,

            answeredByName:
              answeredByName,

            answeredByRole:
              answeredByRole,

            /*
            |--------------------------------------------------------------------------
            | QUESTION SNAPSHOT
            |--------------------------------------------------------------------------
            */

            questionSnapshot:
              question.toObject(),

            /*
            |--------------------------------------------------------------------------
            | METADATA
            |--------------------------------------------------------------------------
            */

            metadata: {
              source:
                "audit_response",

              submittedFrom:
                "auditor_panel",
            },
          });
      } else {
        /*
        |--------------------------------------------------------------------------
        | UPDATE EXISTING RESPONSE
        |--------------------------------------------------------------------------
        */

        response.answer =
          answer;

        response.normalizedAnswer =
          safeNormalizedAnswer;

        response.comment =
          comment || "";

        response.score =
          safeScore;

        response.maxScore =
          maxScore;

        response.weight =
          Number(
            question.weight || 1
          );

        response.result =
          normalizedResult;

        response.status =
          "answered";

        /*
        |--------------------------------------------------------------------------
        | EVIDENCE
        |--------------------------------------------------------------------------
        */

        response.evidenceRequired =
          requiresEvidence;

        response.evidenceCount =
          actualEvidenceCount;

        response.evidence =
          safeEvidence;

        /*
        |--------------------------------------------------------------------------
        | CORRECTIVE ACTION
        |--------------------------------------------------------------------------
        */

        response.correctiveActionRequired =
          requiresCorrectiveAction;

        /*
        |--------------------------------------------------------------------------
        | ANSWERED BY
        |--------------------------------------------------------------------------
        |
        | IMPORTANT:
        | Set all three fields even when
        | updating an existing response.
        |
        */

        response.answeredBy =
          userId;

        response.answeredByName =
          answeredByName;

        response.answeredByRole =
          answeredByRole;

        /*
        |--------------------------------------------------------------------------
        | QUESTION SNAPSHOT
        |--------------------------------------------------------------------------
        */

        response.questionSnapshot =
          question.toObject();

        /*
        |--------------------------------------------------------------------------
        | METADATA
        |--------------------------------------------------------------------------
        */

        response.metadata = {
          ...(response.metadata &&
          typeof response.metadata ===
            "object"
            ? response.metadata
            : {}),

          source:
            "audit_response",

          submittedFrom:
            "auditor_panel",
        };
      }

      /*
      |--------------------------------------------------------------------------
      | SAVE RESPONSE
      |--------------------------------------------------------------------------
      */

      await response.save();

      /*
      |--------------------------------------------------------------------------
      | UPDATE AUDIT QUESTION SNAPSHOT
      |--------------------------------------------------------------------------
      */

      if (
        !Array.isArray(
          audit.questions
        )
      ) {
        audit.questions =
          [];
      }

      const snapshotIndex =
        audit.questions.findIndex(
          (item) =>
            item.questionId?.toString() ===
            questionId.toString()
        );

      /*
      |--------------------------------------------------------------------------
      | QUESTION STATUS
      |--------------------------------------------------------------------------
      */

      const questionStatus =
        normalizedResult ===
        "pass"
          ? "passed"
          : normalizedResult ===
            "fail"
          ? "failed"
          : normalizedResult ===
            "not_applicable"
          ? "not_applicable"
          : "pending";

      /*
      |--------------------------------------------------------------------------
      | UPDATE EXISTING QUESTION SNAPSHOT
      |--------------------------------------------------------------------------
      */

      if (
        snapshotIndex >=
        0
      ) {
        const snapshot =
          audit.questions[
            snapshotIndex
          ];

        snapshot.answer =
          answer;

        snapshot.comment =
          comment || "";

        snapshot.score =
          safeScore;

        snapshot.status =
          questionStatus;

        snapshot.answeredAt =
          new Date();

        /*
        |--------------------------------------------------------------------------
        | EVIDENCE INFORMATION
        |--------------------------------------------------------------------------
        */

        snapshot.evidenceRequired =
          requiresEvidence;

        snapshot.evidenceCount =
          actualEvidenceCount;

        snapshot.evidence =
          safeEvidence;

        /*
        |--------------------------------------------------------------------------
        | CORRECTIVE ACTION
        |--------------------------------------------------------------------------
        */

        snapshot.correctiveActionRequired =
          requiresCorrectiveAction;
      } else {
        /*
        |--------------------------------------------------------------------------
        | ADD NEW QUESTION SNAPSHOT
        |--------------------------------------------------------------------------
        */

        audit.questions.push({
          questionId:
            question._id,

          question:
            question.question,

          questionNumber:
            question.questionNumber ||
            "",

          category:
            question.categoryName ||
            question.category?.name ||
            "",

          section:
            question.section ||
            "",

          type:
            question.type ||
            "yes_no",

          required:
            Boolean(
              question.required
            ),

          answer,

          comment:
            comment || "",

          score:
            safeScore,

          maxScore,

          status:
            questionStatus,

          evidenceRequired:
            requiresEvidence,

          evidenceCount:
            actualEvidenceCount,

          evidence:
            safeEvidence,

          correctiveActionRequired:
            requiresCorrectiveAction,

          answeredAt:
            new Date(),
        });
      }

      /*
      |--------------------------------------------------------------------------
      | RECALCULATE AUDIT
      |--------------------------------------------------------------------------
      */

      await recalculateAudit(
        audit
      );

      /*
      |--------------------------------------------------------------------------
      | AUDIT IS NOW IN PROGRESS
      |--------------------------------------------------------------------------
      */

      applyAuditStatus(audit, "in_progress");

      /*
      |--------------------------------------------------------------------------
      | SAVE AUDIT
      |--------------------------------------------------------------------------
      */

      await audit.save();
      await syncRelatedRecords(audit);

      /*
      |--------------------------------------------------------------------------
      | COMPLETION PERCENTAGE
      |--------------------------------------------------------------------------
      */

      const totalQuestions =
        Number(
          audit.totalQuestions ||
            0
        );

      const answeredQuestions =
        Number(
          audit.answeredQuestions ||
            0
        );

      const completionPercentage =
        totalQuestions > 0
          ? Math.round(
              (answeredQuestions /
                totalQuestions) *
                100
            )
          : 0;

      /*
      |--------------------------------------------------------------------------
      | UPDATE ASSIGNMENT
      |--------------------------------------------------------------------------
      */

      await AuditAssignment.findOneAndUpdate(
        {
          audit:
            audit._id,

          auditor:
            userId,
        },
        {
          $set: {
            status:
              "in_progress",

            completionPercentage,
          },
        }
      );

      /*
      |--------------------------------------------------------------------------
      | ACTIVITY LOG
      |--------------------------------------------------------------------------
      */

      await createActivityLog({
        req,

        action:
          "submit_audit_response",

        description:
          `Response submitted for question ${
            question.questionNumber ||
            question._id
          } in audit ${
            audit.auditNumber
          }.`,

        targetType:
          "AuditResponse",

        targetId:
          response._id,

        targetName:
          response.responseNumber,

        newValues: {
          auditId:
            audit._id,

          questionId:
            question._id,

          answer,

          normalizedAnswer:
            safeNormalizedAnswer,

          result:
            normalizedResult,

          score:
            safeScore,

          evidenceRequired:
            requiresEvidence,

          evidenceCount:
            actualEvidenceCount,

          answeredBy:
            userId,

          answeredByRole:
            answeredByRole,
        },
      });

      /*
      |--------------------------------------------------------------------------
      | RESPONSE
      |--------------------------------------------------------------------------
      */

      return res.status(200).json({
        success: true,

        message:
          "Audit response saved successfully.",

        response,

        audit: {
          id:
            audit._id,

          status:
            audit.status,

          answeredQuestions:
            audit.answeredQuestions,

          totalQuestions:
            audit.totalQuestions,

          completionPercentage,

          passedQuestions:
            audit.passedQuestions,

          failedQuestions:
            audit.failedQuestions,

          notApplicableQuestions:
            audit.notApplicableQuestions,

          totalScore:
            audit.totalScore,

          maximumScore:
            audit.maximumScore,

          percentage:
            audit.percentage,
        },
      });
    } catch (error) {
      /*
      |--------------------------------------------------------------------------
      | ERROR HANDLING
      |--------------------------------------------------------------------------
      */

      console.error(
        "Submit response error:",
        error
      );

      /*
      |--------------------------------------------------------------------------
      | MONGOOSE VALIDATION ERROR
      |--------------------------------------------------------------------------
      */

      if (
        error?.name ===
        "ValidationError"
      ) {
        const errors =
          Object.values(
            error.errors || {}
          ).map(
            (item) => ({
              field:
                item.path,

              message:
                item.message,

              value:
                item.value,
            })
          );

        console.error(
          "AuditResponse validation details:",
          errors
        );

        return res.status(400).json({
          success: false,

          message:
            "Audit response validation failed.",

          errors,
        });
      }

      /*
      |--------------------------------------------------------------------------
      | DUPLICATE RESPONSE NUMBER
      |--------------------------------------------------------------------------
      */

      if (
        error?.code ===
        11000
      ) {
        return res.status(400).json({
          success: false,

          message:
            "Duplicate audit response number.",

          duplicateFields:
            error.keyValue ||
            {},
        });
      }

      /*
      |--------------------------------------------------------------------------
      | SERVER ERROR
      |--------------------------------------------------------------------------
      */

      return res.status(500).json({
        success: false,

        message:
          "Failed to save audit response.",

        error:
          process.env.NODE_ENV ===
          "development"
            ? error.message
            : undefined,
      });
    }
  };

// ============================================================
// GET RESPONSES
// ============================================================

export const getAuditResponses =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      if (!userId) {
        return res.status(401).json(
          {
            success: false,
            message:
              "Authentication required.",
          }
        );
      }

      const audit =
        await Audit.findById(
          id
        ).select(
          "auditor createdBy"
        );

      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message:
              "Audit not found.",
          }
        );
      }

      if (
        getUserRole(user) ===
          "auditor" &&
        audit.auditor?.toString() !==
          userId.toString()
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "You are not authorized to view these responses.",
          }
        );
      }

      const responses =
        await AuditResponse.find(
          {
            audit:
              audit._id,
          }
        )
          .populate(
            "question",
            "questionNumber question type options"
          )
          .populate(
            "category",
            "name"
          )
          .populate(
            "evidence",
            "evidenceNumber title type fileUrl status"
          )
          .sort({
            createdAt: 1,
          });

      return res.status(200).json(
        {
          success: true,

          responses,

          data:
            responses,
        }
      );
    } catch (error) {
      console.error(
        "Get responses error:",
        error
      );

      return res.status(500).json(
        {
          success: false,
          message:
            "Failed to fetch audit responses.",
          error:
            error.message,
        }
      );
    }
  };

// ============================================================
// SUBMIT AUDIT
// ============================================================

export const submitAudit = async (req, res) => {
  try {
    const { id } = req.params;
    const user = getAuthUser(req);
    const userId = getAuthUserId(req);

    if (!userId || getUserRole(user) !== "auditor") {
      return res.status(403).json({
        success: false,
        message: "Only auditors can submit audits.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid audit ID." });
    }

    const audit = await Audit.findById(id);
    if (!audit) {
      return res.status(404).json({ success: false, message: "Audit not found." });
    }

    if (String(audit.auditor || "") !== String(userId)) {
      return res.status(403).json({
        success: false,
        message: "This audit is not assigned to you.",
      });
    }

    if (!["in_progress", "rejected"].includes(audit.status)) {
      return res.status(400).json({
        success: false,
        message: "Only an in-progress audit can be submitted.",
        currentStatus: audit.status,
      });
    }

    // The report shows the manager on duty, so their photo is required.
    if (!audit.metadata?.managerPhoto?.fileName) {
      return res.status(400).json({
        success: false,
        code: "MANAGER_PHOTO_REQUIRED",
        message: "Take a photo of the manager on duty before submitting the audit.",
      });
    }

    const snapshotQuestions = Array.isArray(audit.questions) ? audit.questions : [];
    if (!snapshotQuestions.length) {
      return res.status(400).json({
        success: false,
        message: "This audit has no checklist questions and cannot be submitted.",
      });
    }

    // Fetch persisted responses. Submission never trusts client-supplied score/result values.
    const responses = await AuditResponse.find({ audit: audit._id });
    const responseByQuestionId = new Map();
    for (const response of responses) {
      const qid = response.question ? String(response.question) : "";
      if (qid) responseByQuestionId.set(qid, response);
    }

    const unanswered = [];
    const evidenceIssues = [];
    const responseUpdates = [];
    let passed = 0;
    let failed = 0;
    let notApplicable = 0;
    let totalScore = 0;
    let maximumScore = 0;
    let answeredCount = 0;

    const isAnswered = (answer) => {
      if (answer === undefined || answer === null) return false;
      if (typeof answer === "string") return answer.trim().length > 0;
      if (Array.isArray(answer)) return answer.length > 0;
      if (typeof answer === "object") return Object.keys(answer).length > 0;
      return true; // Includes numeric zero and boolean false as valid answers.
    };

    for (const snapshotQuestion of snapshotQuestions) {
      const questionId = snapshotQuestion.questionId
        ? String(snapshotQuestion.questionId)
        : "";
      const response = questionId ? responseByQuestionId.get(questionId) : null;
      const answer = response?.answer;
      const answerExists = Boolean(response && isAnswered(answer));

      // BizzCheck submission requires every checklist item to have a recorded answer.
      if (!answerExists) {
        unanswered.push({
          questionId: questionId || null,
          question: snapshotQuestion.question || snapshotQuestion.questionText || "Untitled question",
          required: Boolean(snapshotQuestion.required),
        });
        continue;
      }
      answeredCount += 1;

      let masterQuestion = null;
      if (questionId && mongoose.Types.ObjectId.isValid(questionId)) {
        masterQuestion = await AuditQuestion.findById(questionId).lean();
      }

      const answerText = Array.isArray(answer)
        ? answer.map((item) => String(item)).join(", ")
        : typeof answer === "object"
          ? JSON.stringify(answer)
          : String(answer).trim();
      const normalized = answerText.toLowerCase().trim();
      const notApplicableAnswer = ["n/a", "na", "not applicable", "not_applicable"].includes(normalized);

      // Derive pass/fail from the question configuration when possible.
      let result = notApplicableAnswer ? "not_applicable" : "pending";
      let score = 0;
      const scoringEnabled = masterQuestion?.scoringEnabled !== false;
      const maxScore = Math.max(0, Number(masterQuestion?.maxScore ?? response.maxScore ?? snapshotQuestion.maxScore ?? 0));
      const options = Array.isArray(masterQuestion?.options) ? masterQuestion.options : [];
      const matchedOption = options.find((option) => {
        const value = String(option.value ?? option.label ?? "").trim().toLowerCase();
        return value && (Array.isArray(answer)
          ? answer.some((item) => String(item).trim().toLowerCase() === value)
          : normalized === value);
      });

      if (result !== "not_applicable") {
        const passingAnswer = masterQuestion?.passingAnswer;
        const failingAnswer = masterQuestion?.failingAnswer;
        const passing = passingAnswer !== undefined && passingAnswer !== null && String(passingAnswer).trim() !== ""
          ? normalized === String(passingAnswer).trim().toLowerCase()
          : matchedOption?.isPassing === true;
        const failing = failingAnswer !== undefined && failingAnswer !== null && String(failingAnswer).trim() !== ""
          ? normalized === String(failingAnswer).trim().toLowerCase()
          : matchedOption?.isPassing === false;

        if (passing) result = "pass";
        else if (failing) result = "fail";
        else if (matchedOption) result = matchedOption.isPassing === false ? "fail" : "pass";
        else if (["yes", "pass", "passed", "compliant", "true"].includes(normalized)) result = "pass";
        else if (["no", "fail", "failed", "non-compliant", "non_compliant", "false"].includes(normalized)) result = "fail";
        else if (response.result === "pass" || response.result === "fail") result = response.result;
        else result = "pass"; // Non-binary responses are answered; the saved response is retained for review.

        if (scoringEnabled) {
          if (matchedOption && Number.isFinite(Number(matchedOption.score))) {
            score = Math.max(0, Math.min(maxScore, Number(matchedOption.score)));
          } else if (result === "pass") {
            score = maxScore;
          }
          maximumScore += maxScore;
          totalScore += score;
        }
      }

      if (result === "pass") passed += 1;
      if (result === "fail") failed += 1;
      if (result === "not_applicable") notApplicable += 1;

      // Validate evidence against database records belonging to this audit, restaurant and question.
      const evidenceRequiredOn = masterQuestion?.evidenceRequiredOn || "no";
      // An explicit "fail"/"pass" rule wins over the plain evidenceRequired flag.
      const requiresEvidence =
        evidenceRequiredOn === "always" ||
        (evidenceRequiredOn === "fail" && result === "fail") ||
        (evidenceRequiredOn === "pass" && result === "pass") ||
        (masterQuestion?.evidenceRequired === true && !["fail", "pass"].includes(evidenceRequiredOn));
      const evidenceRecords = await AuditEvidence.find({
        audit: audit._id,
        question: questionId,
        status: { $nin: ["deleted", "rejected"] },
      }).select("_id").lean();
      response.evidenceCount = evidenceRecords.length;
      response.evidenceRequired = requiresEvidence;
      if (requiresEvidence) {
        const minimumEvidence = Math.max(1, Number(masterQuestion?.minimumEvidence || 1));
        if (evidenceRecords.length < minimumEvidence) {
          evidenceIssues.push({
            questionId,
            question: snapshotQuestion.question || response.questionText || "Untitled question",
            evidenceCount: evidenceRecords.length,
            minimumEvidence,
          });
        }
      }

      // Save server-calculated result and score to response. Do not overwrite auditor comments/answer.
      response.result = result;
      response.score = score;
      response.maxScore = maxScore;
      if (response.status === "pending") response.status = "answered";
      responseUpdates.push(response); // saved only after all validation passes

      // Keep the audit's embedded snapshot consistent with persisted responses.
      snapshotQuestion.answer = answer;
      snapshotQuestion.score = score;
      snapshotQuestion.maxScore = maxScore;
      snapshotQuestion.status = result === "pass" ? "passed" : result === "fail" ? "failed" : result === "not_applicable" ? "not_applicable" : "pending";
      snapshotQuestion.answeredAt = response.answeredAt || new Date();
    }

    if (unanswered.length) {
      return res.status(400).json({
        success: false,
        message: "Please answer every audit checklist question before submitting.",
        unansweredQuestions: unanswered,
      });
    }

    if (evidenceIssues.length) {
      return res.status(400).json({
        success: false,
        message: "Required evidence is missing for one or more audit questions.",
        evidenceIssues,
      });
    }

    await Promise.all(responseUpdates.map((doc) => doc.save()));

    const submittedActions = Array.isArray(req.body?.correctiveActions)
      ? req.body.correctiveActions
      : [];
    audit.correctiveActions = submittedActions
      .filter((action) => action && String(action.description || "").trim())
      .map((action, index) => ({
        title: `Action ${index + 1}`,
        description: String(action.description || "").trim(),
        priority: "medium",
        assignedToName: String(action.responsiblePerson || "").trim(),
        dueDate: action.deadline ? new Date(action.deadline) : null,
        status: action.completedDate ? "resolved" : "open",
        resolution: action.completedDate ? "Completed" : "",
        resolvedAt: action.completedDate ? new Date(action.completedDate) : null,
      }));

    // Report details entered on the final step (all optional).
    const reportText = (value) => String(value || "").trim().slice(0, 4000);
    if (reportText(req.body?.auditorSummary)) audit.auditorNotes = reportText(req.body.auditorSummary);
    audit.metadata = {
      ...(audit.metadata || {}),
      personInCharge: reportText(req.body?.personInCharge),
      recognitionComment: reportText(req.body?.recognitionComment),
    };
    audit.markModified("metadata");

    // Auditor completion finishes the audit: report + invoice are generated right away.
    audit.status = "completed";
    audit.submittedAt = new Date();
    audit.completedAt = new Date();
    audit.totalQuestions = snapshotQuestions.length;
    audit.answeredQuestions = answeredCount;
    audit.passedQuestions = passed;
    audit.failedQuestions = failed;
    audit.notApplicableQuestions = notApplicable;
    audit.totalScore = totalScore;
    audit.maximumScore = maximumScore;
    audit.percentage = maximumScore > 0 ? Number(((totalScore / maximumScore) * 100).toFixed(2)) : 0;
    audit.progress = 100;
    await audit.save();
    await syncRelatedRecords(audit);
    const assignment = await AuditAssignment.findOne({ audit: audit._id, auditor: userId });
    if (assignment) {
      assignment.status = "completed";
      assignment.submittedAt = new Date();
      assignment.completedAt = new Date();
      assignment.completionPercentage = 100;
      await assignment.save();
    }
    const autoInvoice = await onAuditCompleted(audit, user);

    await createNotification({
      recipient: audit.createdBy,
      type: "audit_submitted",
      category: "audit",
      priority: "high",
      title: "Audit Submitted for Review",
      message: `Audit ${audit.auditNumber} has been submitted by ${getUserName(user)}.`,
      actionUrl: `/admin/audits/${audit._id}`,
      actionLabel: "Review Audit",
      relatedType: "Audit",
      relatedId: audit._id,
      relatedName: audit.auditNumber,
      createdBy: userId,
    });

    await createActivityLog({
      req,
      action: "submit_audit",
      description: `Audit ${audit.auditNumber} submitted for review.`,
      targetId: audit._id,
      targetName: audit.auditNumber,
    });

    const populated = await populateAudit(Audit.findById(audit._id));
    return res.status(200).json({
      success: true,
      message: "Audit completed successfully. The report and invoice are ready.",
      audit: populated,
      data: populated,
      invoice: autoInvoice,
      report: { status: "not_generated", message: "Generate the PDF using the configured report service/endpoint." },
      email: { status: "not_sent", message: "Email delivery is not triggered by this controller unless an email service is configured." },
    });
  } catch (error) {
    console.error("Submit audit error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to submit audit.",
      error: process.env.NODE_ENV === "production" ? undefined : error.message,
    });
  }
};

// ============================================================
// REVIEW AUDIT
// ============================================================

export const reviewAudit =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      const {
        decision,
        reviewNotes,
      } = req.body;

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(user);

      if (
        !userId ||
        !isAdminRole(role)
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "Only admin or superadmin can review audits.",
          }
        );
      }

      if (
        ![
          "approved",
          "rejected",
        ].includes(
          decision
        )
      ) {
        return res.status(400).json(
          {
            success: false,
            message:
              "Decision must be approved or rejected.",
          }
        );
      }

      const audit =
        await Audit.findById(id);

      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message:
              "Audit not found.",
          }
        );
      }

      if (
        ![
          "submitted",
          "under_review",
        ].includes(
          audit.status
        )
      ) {
        return res.status(400).json(
          {
            success: false,
            message:
              "Only submitted audits can be reviewed.",
          }
        );
      }

      audit.status =
        decision;

      audit.reviewNotes =
        reviewNotes || "";

      audit.reviewedBy =
        userId;

      audit.reviewedAt =
        new Date();

      if (
        decision ===
        "rejected"
      ) {
        audit.rejectionReason =
          reviewNotes ||
          "Audit rejected during review.";
      }

      await recalculateAudit(
        audit
      );

      await audit.save();
      await syncRelatedRecords(audit);
      await AuditAssignment.findOneAndUpdate(
        {
          audit:
            audit._id,
        },
        {
          status: decision === "approved" ? "completed" : "in_progress",

          ...(decision ===
          "approved"
            ? {
                completedAt:
                  new Date(),

                completionPercentage:
                  100,
              }
            : {}),
        }
      );

      const restaurant =
        await Restaurant.findById(
          audit.restaurant
        );

      if (restaurant) {
        if (
          decision ===
          "approved"
        ) {
          restaurant.auditStatus =
            "completed";

          restaurant.status =
            "certified";

          restaurant.completedAudits =
            Number(
              restaurant.completedAudits ||
                0
            ) + 1;
        } else {
          restaurant.auditStatus = "in_progress";
        }

        await restaurant.save();
      }

      if (
        audit.auditor
      ) {
        await createNotification({
          recipient:
            audit.auditor,

          type:
            decision ===
            "approved"
              ? "audit_approved"
              : "audit_rejected",

          category:
            "audit",

          priority:
            decision ===
            "approved"
              ? "normal"
              : "high",

          title:
            decision ===
            "approved"
              ? "Audit Approved"
              : "Audit Requires Revision",

          message:
            decision ===
            "approved"
              ? `Audit ${audit.auditNumber} has been approved.`
              : `Audit ${audit.auditNumber} was rejected during review.`,

          actionUrl:
            `/auditor/audits/${audit._id}`,

          actionLabel:
            "View Audit",

          relatedType:
            "Audit",

          relatedId:
            audit._id,

          relatedName:
            audit.auditNumber,

          createdBy:
            userId,
        });
      }

      await createActivityLog({
        req,

        action:
          "review_audit",

        description:
          `Audit ${audit.auditNumber} was ${decision}.`,

        targetId:
          audit._id,

        targetName:
          audit.auditNumber,

        newValues: {
          decision,

          reviewNotes,
        },
      });

      const populated =
        await populateAudit(
          Audit.findById(
            audit._id
          )
        );

      return res.status(200).json(
        {
          success: true,

          message:
            `Audit ${decision} successfully.`,

          audit:
            populated,

          data:
            populated,
        }
      );
    } catch (error) {
      console.error(
        "Review audit error:",
        error
      );

      return res.status(500).json(
        {
          success: false,

          message:
            "Failed to review audit.",

          error:
            error.message,
        }
      );
    }
  };

// ============================================================
// APPROVE AUDIT
// ============================================================

export const approveAudit =
  async (req, res) => {
    req.body.decision =
      "approved";

    return reviewAudit(
      req,
      res
    );
  };

// ============================================================
// REJECT AUDIT
// ============================================================

export const rejectAudit =
  async (req, res) => {
    req.body.decision =
      "rejected";

    return reviewAudit(
      req,
      res
    );
  };

// ============================================================
// GENERATE REPORT
// ============================================================

export const generateAuditReport =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(user);

      if (
        !userId ||
        !isAdminRole(role)
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "Only admin or superadmin can generate reports.",
          }
        );
      }

      const audit =
        await Audit.findById(id);

      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message:
              "Audit not found.",
          }
        );
      }

      await recalculateAudit(
        audit
      );

      const restaurant =
        await Restaurant.findById(
          audit.restaurant
        );

      const responses =
        await AuditResponse.find(
          {
            audit:
              audit._id,
          }
        );

      const findings =
        responses
          .filter(
            (response) =>
              response.result ===
              "fail"
          )
          .map(
            (
              response,
              index
            ) => ({
              findingNumber:
                index + 1,

              question:
                response.question,

              questionNumber:
                response.questionNumber,

              category:
                response.category,

              categoryName:
                response.categoryName,

              title:
                response.questionText,

              description:
                response.comment ||
                "",

              type:
                "non_conformity",

              severity:
                "medium",

              status:
                "open",

              evidence:
                response.evidence ||
                [],

              correctiveAction:
                response.correctiveAction ||
                "",
            })
          );

      const correctiveActions =
        await CorrectiveAction.find(
          {
            audit:
              audit._id,
          }
        ).sort({
          createdAt: 1,
        });

      const evidence =
        await AuditEvidence.find(
          {
            audit:
              audit._id,
          }
        ).select(
          "_id evidenceNumber title type fileUrl status"
        );

      const reportNumber =
        `RPT-${new Date().getFullYear()}-${Date.now()}`;

      const report =
        await Report.create({
          reportNumber,

          reportTitle:
            "Restaurant Audit Report",

          reportType:
            "audit",

          version:
            1,

          isLatestVersion:
            true,

          audit:
            audit._id,

          auditNumber:
            audit.auditNumber,

          auditType:
            audit.auditType,

          restaurant:
            audit.restaurant,

          restaurantName:
            audit.restaurantName,

          restaurantAddress:
            restaurant?.address
              ?.fullAddress ||
            "",

          restaurantPhone:
            restaurant?.phone ||
            "",

          restaurantEmail:
            restaurant?.email ||
            "",

          category:
            audit.category,

          categoryName:
            audit.categoryName,

          auditor:
            audit.auditor,

          auditorName:
            audit.auditorName,

          auditorEmail:
            audit.auditorEmail,

          createdBy:
            userId,

          createdByName:
            getUserName(user),

          createdByRole:
            role,

          scheduledDate:
            audit.scheduledDate,

          auditStartDate:
            audit.startedAt,

          auditEndDate:
            audit.completedAt ||
            audit.submittedAt,

          reportGeneratedAt:
            new Date(),

          status:
            "generated",

          result:
            audit.result,

          resultSummary:
            audit.resultNotes ||
            "",

          scoring: {
            totalQuestions:
              audit.totalQuestions,

            answeredQuestions:
              audit.answeredQuestions,

            passedQuestions:
              audit.passedQuestions,

            failedQuestions:
              audit.failedQuestions,

            notApplicableQuestions:
              audit.notApplicableQuestions,

            totalScore:
              audit.totalScore,

            maximumScore:
              audit.maximumScore,

            percentage:
              audit.percentage,

            passingPercentage:
              70,
          },

          findings,

          correctiveActions:
            correctiveActions.map(
              (action) => ({
                action:
                  action._id,

                actionNumber:
                  action.actionNumber,

                title:
                  action.title,

                priority:
                  action.priority,

                status:
                  action.status,

                dueDate:
                  action.dueDate,

                assignedTo:
                  action.assignedTo,

                assignedToName:
                  action.assignedToName,
              })
            ),

          evidenceSummary: {
            totalEvidence:
              evidence.length,

            images:
              evidence.filter(
                (item) =>
                  item.type ===
                  "image"
              ).length,

            videos:
              evidence.filter(
                (item) =>
                  item.type ===
                  "video"
              ).length,

            documents:
              evidence.filter(
                (item) =>
                  [
                    "document",
                    "pdf",
                  ].includes(
                    item.type
                  )
              ).length,

            other:
              evidence.filter(
                (item) =>
                  ![
                    "image",
                    "video",
                    "document",
                    "pdf",
                  ].includes(
                    item.type
                  )
              ).length,

            verified:
              evidence.filter(
                (item) =>
                  item.status ===
                  "verified"
              ).length,

            rejected:
              evidence.filter(
                (item) =>
                  item.status ===
                  "rejected"
              ).length,
          },

          evidence:
            evidence.map(
              (item) =>
                item._id
            ),

          executiveSummary:
            audit.resultNotes ||
            `Audit completed with a score of ${audit.percentage}%.`,

          keyIssues:
            findings.map(
              (finding) =>
                finding.title
            ),

          keyRecommendations:
            correctiveActions.map(
              (action) =>
                action.proposedSolution ||
                action.actionRequired ||
                ""
            ),

          published:
            false,

          clientVisible:
            false,
        });

      audit.report = {
        generated:
          true,

        generatedAt:
          new Date(),

        fileUrl:
          report.pdf?.fileUrl ||
          "",

        publicId:
          report.pdf?.publicId ||
          "",
      };

      await audit.save();

      await createActivityLog({
        req,

        action:
          "generate_audit_report",

        description:
          `Report ${report.reportNumber} generated for audit ${audit.auditNumber}.`,

        targetType:
          "Report",

        targetId:
          report._id,

        targetName:
          report.reportNumber,
      });

      return res.status(201).json(
        {
          success: true,

          message:
            "Audit report generated successfully.",

          report,

          data:
            report,
        }
      );
    } catch (error) {
      console.error(
        "Generate report error:",
        error
      );

      return res.status(500).json(
        {
          success: false,

          message:
            "Failed to generate audit report.",

          error:
            error.message,
        }
      );
    }
  };

// ============================================================
// GENERATE CERTIFICATE
// ============================================================

export const generateCertificate =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(user);

      if (
        !userId ||
        !isAdminRole(role)
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "Only admin or superadmin can generate certificates.",
          }
        );
      }

      const audit =
        await Audit.findById(id);

      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message:
              "Audit not found.",
          }
        );
      }

      if (
        ![
          "approved",
          "completed",
        ].includes(
          audit.status
        )
      ) {
        return res.status(400).json(
          {
            success: false,

            message:
              "Audit must be approved or completed before certificate generation.",
          }
        );
      }

      await recalculateAudit(
        audit
      );

      const restaurant =
        await Restaurant.findById(
          audit.restaurant
        );

      const certificateNumber =
        `CERT-${new Date().getFullYear()}-${Date.now()}`;

      const verificationCode =
        `BC-${Math.random()
          .toString(36)
          .substring(
            2,
            10
          )
          .toUpperCase()}`;

      const validFrom =
        new Date();

      const validUntil =
        new Date(
          validFrom
        );

      validUntil.setMonth(
        validUntil.getMonth() +
          12
      );

      const certificate =
        await Certificate.create(
          {
            certificateNumber,

            audit:
              audit._id,

            auditNumber:
              audit.auditNumber,

            restaurant:
              audit.restaurant,

            restaurantName:
              audit.restaurantName,

            restaurantAddress:
              restaurant?.address
                ?.fullAddress ||
              "",

            category:
              audit.category,

            categoryName:
              audit.categoryName,

            title:
              "Restaurant Audit Certificate",

            subtitle:
              "Audit. Assure. Grow.",

            statement:
              "This certificate confirms that the restaurant has completed a BizzCheck restaurant audit.",

            result:
              audit.result,

            score:
              audit.totalScore,

            maxScore:
              audit.maximumScore,

            percentage:
              audit.percentage,

            issuedAt:
              new Date(),

            validFrom,

            validUntil,

            validityPeriodMonths:
              12,

            status:
              "generated",

            verificationCode,

            generatedBy:
              userId,

            generatedByName:
              getUserName(user),

            signatures: {
              auditor: {
                name:
                  audit.auditorName ||
                  "",

                user:
                  audit.auditor ||
                  null,
              },

              organization: {
                name:
                  "BizzCheck",
              },
            },
          }
        );

      audit.certificate = {
        generated:
          true,

        certificateNumber,

        generatedAt:
          new Date(),

        issuedAt:
          new Date(),

        validUntil,

        fileUrl:
          "",

        publicId:
          "",
      };

      await audit.save();

      if (restaurant) {
        restaurant.certification = {
          status:
            "active",

          certificate:
            certificate._id,

          certificateNumber,

          issuedAt:
            new Date(),

          validUntil,
        };

        restaurant.status =
          "certified";

        restaurant.auditStatus =
          "completed";

        restaurant.lastAuditDate =
          new Date();

        await restaurant.save();
      }

      if (
        audit.auditor
      ) {
        await createNotification({
          recipient:
            audit.auditor,

          type:
            "certificate_generated",

          category:
            "certificate",

          title:
            "Certificate Generated",

          message:
            `Certificate ${certificateNumber} has been generated for audit ${audit.auditNumber}.`,

          actionUrl:
            `/auditor/audits/${audit._id}`,

          actionLabel:
            "View Certificate",

          relatedType:
            "Certificate",

          relatedId:
            certificate._id,

          relatedName:
            certificateNumber,

          createdBy:
            userId,
        });
      }

      await createActivityLog({
        req,

        action:
          "generate_certificate",

        description:
          `Certificate ${certificateNumber} generated for audit ${audit.auditNumber}.`,

        targetType:
          "Certificate",

        targetId:
          certificate._id,

        targetName:
          certificateNumber,
      });

      return res.status(201).json(
        {
          success: true,

          message:
            "Certificate generated successfully.",

          certificate,

          data:
            certificate,
        }
      );
    } catch (error) {
      console.error(
        "Generate certificate error:",
        error
      );

      return res.status(500).json(
        {
          success: false,

          message:
            "Failed to generate certificate.",

          error:
            error.message,
        }
      );
    }
  };

// ============================================================
// CANCEL AUDIT
// ============================================================

export const cancelAudit =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      const {
        cancellationReason,
      } = req.body;

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(user);

      if (
        !userId ||
        !isAdminRole(role)
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "Only admin or superadmin can cancel audits.",
          }
        );
      }

      if (
        !cancellationReason?.trim()
      ) {
        return res.status(400).json(
          {
            success: false,
            message:
              "Cancellation reason is required.",
          }
        );
      }

      const audit =
        await Audit.findById(id);

      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message:
              "Audit not found.",
          }
        );
      }

      if (
        [
          "completed",
          "cancelled",
        ].includes(
          audit.status
        )
      ) {
        return res.status(400).json(
          {
            success: false,
            message:
              "This audit cannot be cancelled.",
          }
        );
      }

      audit.status =
        "cancelled";

      audit.cancellationReason =
        cancellationReason.trim();

      await audit.save();

      await AuditAssignment.updateMany(
        {
          audit:
            audit._id,

          status: {
            $nin: [
              "completed",
              "cancelled",
            ],
          },
        },
        {
          status:
            "cancelled",

          cancelledAt:
            new Date(),

          cancellationReason:
            cancellationReason.trim(),
        }
      );

      const restaurant =
        await Restaurant.findById(
          audit.restaurant
        );

      if (restaurant) {
        restaurant.auditStatus =
          "pending";

        if (
          [
            "audit_pending",
            "audit_in_progress",
          ].includes(
            restaurant.status
          )
        ) {
          restaurant.status =
            "active";
        }

        await restaurant.save();
      }

      if (
        audit.auditor
      ) {
        await createNotification({
          recipient:
            audit.auditor,

          type:
            "system",

          category:
            "audit",

          priority:
            "high",

          title:
            "Audit Cancelled",

          message:
            `Audit ${audit.auditNumber} has been cancelled.`,

          actionUrl:
            `/auditor/audits`,

          actionLabel:
            "View Audits",

          relatedType:
            "Audit",

          relatedId:
            audit._id,

          relatedName:
            audit.auditNumber,

          createdBy:
            userId,
        });
      }

      await createActivityLog({
        req,

        action:
          "cancel_audit",

        description:
          `Audit ${audit.auditNumber} cancelled.`,

        targetId:
          audit._id,

        targetName:
          audit.auditNumber,

        newValues: {
          cancellationReason:
            cancellationReason.trim(),
        },
      });

      const populated =
        await populateAudit(
          Audit.findById(
            audit._id
          )
        );

      return res.status(200).json(
        {
          success: true,

          message:
            "Audit cancelled successfully.",

          audit:
            populated,

          data:
            populated,
        }
      );
    } catch (error) {
      console.error(
        "Cancel audit error:",
        error
      );

      return res.status(500).json(
        {
          success: false,

          message:
            "Failed to cancel audit.",

          error:
            error.message,
        }
      );
    }
  };

// ============================================================
// DELETE AUDIT
// ============================================================

export const deleteAudit =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(user);

      if (
        !userId ||
        !isSuperadmin(role)
      ) {
        return res.status(403).json(
          {
            success: false,
            message:
              "Only superadmin can delete audits.",
          }
        );
      }

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json(
          {
            success: false,
            message:
              "Invalid audit ID.",
          }
        );
      }

      const audit =
        await Audit.findById(id);

      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message:
              "Audit not found.",
          }
        );
      }

      // Superadmin permanent deletion is allowed for every audit status.
      // Related assignment, response, evidence and corrective-action records
      // are removed below before the audit itself is deleted.
      await AuditAssignment.deleteMany(
        {
          audit: audit._id,
        }
      );
      await AuditResponse.deleteMany(
        {
          audit: audit._id,
        }
      );
      await AuditEvidence.deleteMany(
        {
          audit: audit._id,
        }
      );
      await CorrectiveAction.deleteMany(
        {
          audit: audit._id,
        }
      );
      await Audit.findByIdAndDelete(id);
      const restaurant = await Restaurant.findById(audit.restaurant);
      if (restaurant && restaurant.lastAudit?.toString() === audit._id.toString()) {
        restaurant.lastAudit = null;
        restaurant.auditStatus = "pending";
        if (
          [
            "audit_pending",
            "audit_in_progress",
          ].includes(restaurant.status)
        ) {
          restaurant.status = "active";
        }
        await restaurant.save();
      }

      await createActivityLog({
        req,
        action: "delete_audit",
        description: `Audit ${audit.auditNumber} deleted.`,
        targetId: audit._id,
        targetName: audit.auditNumber,
        oldValues: audit.toObject(),
      });

      return res.status(200).json(
        {
          success: true,
          message: "Audit deleted successfully.",
        }
      );
    } catch (error) {
      console.error("Delete audit error:", error);
      return res.status(500).json(
        {
          success: false,
          message: "Failed to delete audit.",
          error: error.message,
        }
      );
    }
  };

// ============================================================
// AUDIT STATISTICS
// ============================================================

export const getAuditStats =
  async (req, res) => {
    try {
      const user = getAuthUser(req);
      const userId = getAuthUserId(req);
      const role = getUserRole(user);
      if (!userId) {
        return res.status(401).json(
          {
            success: false,
            message: "Authentication required.",
          }
        );
      }
      const filter = {};
      if (role === "auditor") {
        filter.auditor = userId;
      } else if (!isAdminRole(role)) {
        return res.status(403).json(
          {
            success: false,
            message:
              "Unauthorized.",
          }
        );
      }

      const [
        total,
        draft,
        pending,
        assigned,
        accepted,
        inProgress,
        submitted,
        underReview,
        approved,
        rejected,
        completed,
        cancelled,
        passed,
        failed,
      ] =
        await Promise.all([
          Audit.countDocuments(
            filter
          ),
          Audit.countDocuments({
            ...filter,
            status: "draft",
          }),
          Audit.countDocuments({
            ...filter,
            status: "pending",
          }),
          Audit.countDocuments({
            ...filter,
            status: "assigned",
          }),
          Audit.countDocuments({
            ...filter,
            status: "accepted",
          }),

          Audit.countDocuments({
            ...filter,
            status: "in_progress",
          }),
          Audit.countDocuments({
            ...filter,
            status: "submitted",
          }),
          Audit.countDocuments({
            ...filter,
            status: "under_review",
          }),
          Audit.countDocuments({
            ...filter,
            status: "approved",
          }),
          Audit.countDocuments({
            ...filter,
            status: "rejected",
          }),
          Audit.countDocuments({
            ...filter,
            status: "completed",
          }),
          Audit.countDocuments({
            ...filter,
            status: "cancelled",
          }),
          Audit.countDocuments({
            ...filter,
            result: "pass",
          }),
          Audit.countDocuments({
            ...filter,
            result: "fail",
          }),
        ]);

      const auditIds =
        await Audit.find(
          filter
        )
          .select(
            "_id status"
          )
          .lean();

      const activeAuditIds =
        auditIds
          .filter(
            (audit) =>
              !TERMINAL_STATUSES.includes(
                audit.status
              )
          )
          .map(
            (audit) =>
              audit._id
          );

      const overdue = activeAuditIds.length ? await AuditAssignment.countDocuments(
              {
                audit: {
                  $in: activeAuditIds,
                },
                dueDate: {
                  $lt: new Date(),
                },
                status: {
                  $nin: [
                    "completed",
                    "cancelled",
                    "approved",
                  ],
                },
              }
            ) : 0;

      const scoreResult = await Audit.aggregate([
          {
            $match: filter,
          },
          {
            $match: {
              maximumScore: {
                $gt: 0,
              },
            },
          },
          {
            $group: {
              _id: null,
              averagePercentage:
                {
                  $avg: "$percentage",
                },
              averageScore:
                {
                  $avg: "$totalScore",
                },
            },
          },
        ]);

      const stats = {
        total,
        draft,
        pending,
        assigned,
        accepted,
        inProgress,
        submitted,
        underReview,
        approved,
        rejected,
        completed,
        cancelled,
        passed,
        failed,
        overdue,
        submittedOrReview: submitted + underReview,
        averagePercentage:
          Number(
            (
              scoreResult[0]
                ?.averagePercentage ||
              0
            ).toFixed(2)
          ),

        averageScore:
          Number(
            (scoreResult[0] ?.averageScore || 0).toFixed(2)
          ),
      };
      return res.status(200).json(
        {
          success: true,
          stats,
          data: stats,
        }
      );
    } catch (error) {
      console.error("Audit stats error:", error);
      return res.status(500).json(
        {
          success: false,
          message: "Failed to fetch audit statistics.",
          error: error.message,
        }
      );
    }
  };

// ============================================================
// AUDIT HISTORY
// ============================================================

export const getAuditHistory =
  async (req, res) => {
    try {
      const { id } = req.params;
      const user = getAuthUser(req);
      const userId = getAuthUserId(req);
      if (!userId) {
        return res.status(401).json(
          {
            success: false,
            message: "Authentication required.",
          }
        );
      }
      const audit = await Audit.findById(id).select("auditor createdBy auditNumber");
      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message: "Audit not found.",
          }
        );
      }

      if (getUserRole(user) === "auditor" && audit.auditor?.toString() !== userId.toString()) {
        return res.status(403).json(
          {
            success: false,
            message: "You are not authorized to view audit history.",
          }
        );
      }
      const logs = await ActivityLog.find(
          {
            targetType: "Audit",
            targetId: audit._id,
          }
        ).sort({createdAt: -1,}).limit(100).populate("user", "name email role");
      return res.status(200).json(
        {
          success: true,
          history: logs,
          data: logs,
        }
      );
    } catch (error) {
      console.error("Audit history error:", error);
      return res.status(500).json(
        {
          success: false,
          message: "Failed to fetch audit history.",
          error: error.message,
        }
      );
    }
  };

// ============================================================
// UPDATE AUDIT PROGRESS
// ============================================================
export const updateAuditProgress =
  async (req, res) => {
    try {
      const { id } = req.params;
      const user = getAuthUser(req);
      const userId = getAuthUserId(req);
      if (!userId || getUserRole(user) !== "auditor") {
        return res.status(403).json(
          {
            success: false,
            message: "Only auditors can update audit progress.",
          }
        );
      }
      const audit = await Audit.findById(id);
      if (!audit) {
        return res.status(404).json(
          {
            success: false,
            message: "Audit not found.",
          }
        );
      }

      if (audit.auditor?.toString() !== userId.toString()) {
        return res.status(403).json(
          {
            success: false,
            message: "This audit is not assigned to you.",
          }
        );
      }
      await recalculateAudit(audit);
      await audit.save();
      const total = audit.totalQuestions || 0;
      const answered = audit.answeredQuestions || 0;
      const completionPercentage = total > 0 ? Math.round((answered / total) * 100) : 0;
      await AuditAssignment.findOneAndUpdate(
        {
          audit: audit._id,
          auditor: userId,
        },
        {
          completionPercentage,
        }
      );
      return res.status(200).json(
        {
          success: true,
          progress: {
            totalQuestions: total,
            answeredQuestions: answered,
            completionPercentage,
            passedQuestions: audit.passedQuestions,
            failedQuestions: audit.failedQuestions,
            notApplicableQuestions: audit.notApplicableQuestions,
            score: audit.totalScore,
            maximumScore: audit.maximumScore,
            percentage: audit.percentage,
          },
        }
      );
    } catch (error) {
      console.error("Update audit progress error:", error);
      return res.status(500).json(
        {
          success: false,
          message: "Failed to update audit progress.",
          error: error.message,
        }
      );
    }
  };

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default {
  createAudit,
  getAudits,
  getMyAudits,
  getAuditById,
  updateAudit,
  acceptAudit,
  startAudit,
  getAuditQuestions,
  submitResponse,
  getAuditResponses,
  submitAudit,
  reviewAudit,
  approveAudit,
  rejectAudit,
  generateAuditReport,
  generateCertificate,
  cancelAudit,
  deleteAudit,
  getAuditStats,
  getAuditHistory,
  updateAuditProgress,
};




























// // ============================================================
// // BIZZCHECK - AUDIT CONTROLLER
// // backend/src/controllers/auditController.js
// // ============================================================
// import mongoose from "mongoose";
// import Audit from "../models/Audit.js";
// import AuditAssignment from "../models/AuditAssignment.js";
// import AuditCategory from "../models/AuditCategory.js";
// import AuditQuestion from "../models/AuditQuestion.js";
// import AuditResponse from "../models/AuditResponse.js";
// import AuditEvidence from "../models/AuditEvidence.js";
// import CorrectiveAction from "../models/CorrectiveAction.js";
// import Report from "../models/Report.js";
// import Certificate from "../models/Certificate.js";
// import Restaurant from "../models/Restaurant.js";
// import Notification from "../models/Notification.js";
// import ActivityLog from "../models/ActivityLog.js";
// import User from "../models/User.js";

// // ============================================================
// // CONSTANTS
// // ============================================================

// const VALID_STATUSES = [
//   "draft",
//   "pending",
//   "assigned",
//   "accepted",
//   "in_progress",
//   "submitted",
//   "under_review",
//   "approved",
//   "rejected",
//   "completed",
//   "cancelled",
// ];

// const TERMINAL_STATUSES = [
//   "approved",
//   "completed",
//   "cancelled",
// ];

// // ============================================================
// // AUTH HELPERS
// // ============================================================

// const getAuthUser = (req) => {
//   return req.user || req.admin || null;
// };
// const getAuthUserId = (req) => {
//   const user = getAuthUser(req);
//   return (
//     user?._id ||
//     user?.id ||
//     user?.userId ||
//     null
//   );
// };

// const getUserRole = (user) => {
//   return user?.role || user?.userRole || "";
// };

// const getUserName = (user) => {
//   if (!user) return "";
//   return (
//     user.fullName ||
//     user.name ||
//     `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
//     user.email ||
//     ""
//   );
// };
// const isAdminRole = (role) => {
//   return role === "admin" || role === "superadmin";
// };
// const isSuperadmin = (role) => {
//   return role === "superadmin";
// };
// const validObjectId = (id) => {
//   return Boolean(
//     id &&
//       mongoose.Types.ObjectId.isValid(id)
//   );
// };
// const getAuditId = (audit) => {
//   return audit?._id || audit?.id || null;
// };
// // ============================================================
// // DATE HELPERS
// // ============================================================

// const parseOptionalDate = (value) => {
//   if (value === undefined || value === null || value === "") {
//     return null;
//   }
//   const date = new Date(value);
//   if (Number.isNaN(date.getTime())) {
//     return null;
//   }
//   return date;
// };

// const calculateDueDate = (startDate, durationDays) => {
//   if (!startDate) {
//     return null;
//   }
//   const days = Number(durationDays);
//   if (!Number.isFinite(days) || days <= 0) {
//     return null;
//   }
//   const date = new Date(startDate);
//   if (Number.isNaN(date.getTime())) {
//     return null;
//   }
//   date.setDate(date.getDate() + days);
//   return date;
// };

// // ============================================================
// // PRICING HELPERS
// // IMPORTANT:
// // Audit model stores pricing fields directly.
// // There is NO `pricing` object in Audit.js.
// // ============================================================

// const normalizePricing = (body = {}) => {
//   const source = body.pricing && typeof body.pricing === "object" ? body.pricing : body;
//   const basePrice = Number(source.basePrice ?? 0);
//   const additionalCharges = Number(source.additionalCharges ?? 0);
//   const discount = Number(source.discount ?? 0);
//   const tax = Number(source.tax ?? 0);
//   const currency = source.currency || "INR";
//   const safeBasePrice = Number.isFinite(basePrice) ? Math.max(0, basePrice) : 0;
//   const safeAdditionalCharges = Number.isFinite(additionalCharges) ? Math.max(0, additionalCharges) : 0;
//   const safeDiscount = Number.isFinite(discount) ? Math.max(0, discount) : 0;
//   const safeTax = Number.isFinite(tax) ? Math.max(0, tax) : 0;
//   const subtotal = safeBasePrice + safeAdditionalCharges;
//   const afterDiscount = Math.max(0, subtotal - safeDiscount);
//   const totalAmount = Math.max(0, afterDiscount + safeTax);
//   return {
//     basePrice: safeBasePrice,
//     additionalCharges: safeAdditionalCharges,
//     discount: safeDiscount,
//     tax: safeTax,
//     totalAmount: Number(totalAmount.toFixed(2)),
//     currency,
//   };
// };

// // ============================================================
// // AUDIT NUMBER
// // ============================================================
// const generateAuditNumber = async () => {
//   const year = new Date().getFullYear();
//   const lastAudit = await Audit.findOne({
//       auditNumber: new RegExp(`^AUD-${year}-`),
//     }).sort({createdAt: -1,}).select("auditNumber");
//   let nextNumber = 1;
//   if (lastAudit?.auditNumber) {
//     const parts = lastAudit.auditNumber.split("-");
//     const lastNumber = parseInt(parts[parts.length - 1], 10);
//     if (!Number.isNaN(lastNumber)) {
//       nextNumber = lastNumber + 1;
//     }
//   }
//   return `AUD-${year}-${String(nextNumber).padStart(5, "0")}`;
// };

// // ============================================================
// // ASSIGNMENT NUMBER
// // ============================================================
// const generateAssignmentNumber = async () => {
//     const year = new Date().getFullYear();
//     const lastAssignment = await AuditAssignment.findOne({
//         assignmentNumber: new RegExp(`^ASN-${year}-`),
//       }).sort({createdAt: -1,}).select("assignmentNumber");
//     let nextNumber = 1;
//     if (lastAssignment?.assignmentNumber) {
//       const parts = lastAssignment.assignmentNumber.split("-");
//       const lastNumber = parseInt(parts[parts.length - 1], 10);
//       if (!Number.isNaN(lastNumber)) {
//         nextNumber = lastNumber + 1;
//       }
//     }
//     return `ASN-${year}-${String(nextNumber).padStart(5, "0")}`;
//   };

// // ============================================================
// // RESPONSE NUMBER
// // ============================================================

// const generateResponseNumber =
//   async () => {
//     const year = new Date().getFullYear();
//     const lastResponse = await AuditResponse.findOne({ responseNumber: new RegExp(`^RESP-${year}-`),}).sort({createdAt: -1,}).select("responseNumber");
//     let nextNumber = 1;
//     if (lastResponse?.responseNumber) {
//       const parts = lastResponse.responseNumber.split("-");
//       const lastNumber = parseInt(parts[parts.length - 1],10);
//       if (!Number.isNaN(lastNumber)) {
//         nextNumber = lastNumber + 1;
//       }
//     }
//     return `RESP-${year}-${String(nextNumber).padStart(6, "0")}`;
//   };

// // ============================================================
// // POPULATE AUDIT
// // ============================================================

// const populateAudit = (query) => {
//   return query.populate(
//       "restaurant",
//       [
//         "restaurantNumber",
//         "name",
//         "restaurantName",
//         "legalName",
//         "email",
//         "phone",
//         "alternatePhone",
//         "ownerName",
//         "restaurantType",
//         "cuisine",
//         "cuisineType",
//         "foodCategory",
//         "restaurantAddress",
//         "address",
//         "status",
//         "auditStatus",
//         "assignedAuditor",
//         "assignedAuditorName",
//         "assignedAuditorEmail",
//         "assignedAuditorId",
//       ].join(" ")
//     )
//     .populate("category", "name slug code type passingPercentage price")
//     .populate("createdBy", "name fullName firstName lastName email role")
//     .populate("auditor",
//       [
//         "name",
//         "fullName",
//         "firstName",
//         "lastName",
//         "email",
//         "phone",
//         "auditorId",
//         "designation",
//         "specialization",
//         "certification",
//         "experience",
//         "location",
//         "role",
//         "status",
//       ].join(" ")
//     )
//     .populate("invoice", "invoiceNumber totalAmount amountPaid amountDue paymentStatus status")
//     .populate("reviewedBy", "name fullName firstName lastName email role");
// };

// // ============================================================
// // NOTIFICATION
// // ============================================================

// const createNotification =
//   async ({
//     recipient,
//     type,
//     category = "audit",
//     priority = "normal",
//     title,
//     message,
//     actionUrl,
//     actionLabel,
//     relatedType = "Audit",
//     relatedId,
//     relatedName,
//     createdBy,
//   }) => {
//     try {
//       if (!recipient) {
//         return null;
//       }
//       const recipientUser = await User.findById(recipient).select("name fullName firstName lastName email role");
//       if (!recipientUser) {
//         return null;
//       }

//       const createdByUser = createdBy ? await User.findById(
//               createdBy
//             ).select(
//               "name fullName firstName lastName email role"
//             )
//           : null;
//       return await Notification.create(
//         {
//           notificationNumber: `NOT-${Date.now()}-${Math.floor(
//             Math.random() * 10000
//           )}`,
//           recipient: recipientUser._id,
//           recipientName: getUserName(recipientUser),
//           recipientRole: getUserRole(recipientUser),
//           type,
//           category,
//           priority,
//           title,
//           message,
//           actionUrl,
//           actionLabel,
//           relatedType,
//           relatedId,
//           relatedName,
//           isRead: false,
//           createdBy,
//           createdByName: getUserName(createdByUser),
//         }
//       );
//     } catch (error) {
//       console.error("Notification error:", error.message);
//       return null;
//     }
//   };

// // ============================================================
// // ACTIVITY LOG
// // ============================================================

// const createActivityLog =
//   async ({
//     req,
//     action,
//     description,
//     targetType = "Audit",
//     targetId,
//     targetName,
//     oldValues,
//     newValues,
//     status = "success",
//   }) => {
//     try {
//       const user = getAuthUser(req);
//       if (!user) {
//         return;
//       }
//       const userId = user._id || user.id || user.userId;
//       if (!userId) {
//         return;
//       }
//       await ActivityLog.create({
//         user: userId,
//         userName: getUserName(user),
//         userEmail: user.email || "",
//         userRole: getUserRole(user),
//         action,
//         category: "audit",
//         description,
//         targetType,
//         targetId,
//         targetName,
//         oldValues,
//         newValues,
//         ipAddress: req.ip || req.headers?.["x-forwarded-for"] || "",
//         userAgent: req.headers?.["user-agent"] || "",
//         method: req.method,
//         endpoint: req.originalUrl,
//         status,
//       });
//     } catch (error) {
//       console.error("Activity log error:", error.message);
//     }
//   };

// // ============================================================
// // CREATE QUESTION SNAPSHOT
// // ============================================================

// const createQuestionSnapshot =
//   async (audit, categoryId = null) => {
//     const filter = {
//       isActive: true,
//     };
//     if (categoryId) {
//       filter.category = categoryId;
//     }
//     const questions = await AuditQuestion.find(filter).sort({order: 1, createdAt: 1,}).populate("category", "name");
//     audit.questions = questions.map(
//         (question) => ({
//           questionId: question._id,
//           question: question.question,
//           category: question.categoryName || question.category?.name || "",
//           section: question.section || "",
//           type: question.type,
//           required: Boolean(question.required),
//           answer: null,
//           comment: "",
//           score: 0,
//           maxScore: Number(question.maxScore || 0),
//           status: "pending",
//         })
//       );
//     audit.totalQuestions = audit.questions.length;
//     audit.answeredQuestions = 0;
//     audit.passedQuestions = 0;
//     audit.failedQuestions = 0;
//     audit.notApplicableQuestions = 0;
//     audit.totalScore = 0;
//     audit.maximumScore = audit.questions.reduce((total, question) => total + Number(question.maxScore || 0), 0);
//     audit.percentage = 0;
//     return audit;
//   };

// // ============================================================
// // RECALCULATE AUDIT
// // ============================================================

// const recalculateAudit = async (audit) => {
//     if (!audit.questions) {
//       audit.questions = [];
//     }
//     let answered = 0;
//     let passed = 0;
//     let failed = 0;
//     let notApplicable = 0;
//     let totalScore = 0;
//     let maximumScore = 0;
//     for (const question of audit.questions) {
//       maximumScore += Number(question.maxScore || 0);
//       if (question.status && question.status !== "pending") {
//         answered++;
//       }
//       if (question.status === "passed") {
//         passed++;
//       }
//       if (question.status === "failed") {
//         failed++;
//       }
//       if (question.status === "not_applicable") {
//         notApplicable++;
//       }
//       totalScore += Number(question.score || 0);
//     }
//     audit.totalQuestions = audit.questions.length;
//     audit.answeredQuestions = answered;
//     audit.passedQuestions = passed;
//     audit.failedQuestions = failed;
//     audit.notApplicableQuestions = notApplicable;
//     audit.totalScore = totalScore;
//     audit.maximumScore = maximumScore;
//     audit.percentage = maximumScore > 0 ? Number(((totalScore / maximumScore) * 100).toFixed(2)) : 0;
//     if (["completed", "approved",].includes(audit.status)) {
//       audit.result = audit.percentage >= 70 ? "pass" : "fail";
//     }
//     return audit;
//   };

// // ============================================================
// // CREATE AUDIT
// // ============================================================

// export const createAudit = async (req, res) => {
//     try {
//       const user = getAuthUser(req);
//       const userId = getAuthUserId(req);
//       const role = getUserRole(user);
//       // --------------------------------------------------------
//       // AUTHORIZATION
//       // --------------------------------------------------------
//       if (!userId || !isAdminRole(role)) {
//         return res.status(403).json(
//           {
//             success: false,
//             message: "Only admin or superadmin can create audits.",
//           }
//         );
//       }
//       // --------------------------------------------------------
//       // REQUEST DATA
//       // --------------------------------------------------------
//       const {
//         restaurantId,
//         auditorId,
//         categoryId,
//         title,
//         auditType,
//         description,
//         scheduledDate,
//         startDate,
//         dueDate,
//         durationDays,
//         notes,
//         createQuestions = true,
//       } = req.body;

//       // --------------------------------------------------------
//       // RESTAURANT
//       // --------------------------------------------------------

//       if (!restaurantId) {
//         return res.status(400).json(
//           {
//             success: false,
//             message: "Restaurant is required.",
//           }
//         );
//       }

//       if (!validObjectId(restaurantId)) {
//         return res.status(400).json(
//           {
//             success: false,
//             message: "Invalid restaurant ID.",
//           }
//         );
//       }
//       // --------------------------------------------------------
//       // DATES
//       // Auditor and dates are OPTIONAL.
//       // --------------------------------------------------------
//       const requestedStart = startDate || scheduledDate || null;
//       let parsedStartDate = null;
//       if (requestedStart) {
//         parsedStartDate = parseOptionalDate(requestedStart);
//         if (!parsedStartDate) {
//           return res.status(400).json(
//             {
//               success: false,
//               message: "Invalid start date.",
//             }
//           );
//         }
//       }
//       // --------------------------------------------------------
//       // DURATION
//       // --------------------------------------------------------
//       let parsedDurationDays =
//         Number(
//           durationDays
//         );

//       if (
//         !Number.isFinite(
//           parsedDurationDays
//         ) ||
//         parsedDurationDays <= 0
//       ) {
//         parsedDurationDays = 7;
//       }

//       // --------------------------------------------------------
//       // DUE DATE
//       // --------------------------------------------------------

//       let calculatedDueDate =
//         null;

//       if (dueDate) {
//         calculatedDueDate =
//           parseOptionalDate(
//             dueDate
//           );

//         if (!calculatedDueDate) {
//           return res.status(400).json(
//             {
//               success: false,
//               message:
//                 "Invalid due date.",
//             }
//           );
//         }
//       } else if (
//         parsedStartDate
//       ) {
//         calculatedDueDate =
//           calculateDueDate(
//             parsedStartDate,
//             parsedDurationDays
//           );
//       }

//       if (
//         parsedStartDate &&
//         calculatedDueDate &&
//         calculatedDueDate <=
//           parsedStartDate
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               "Due date must be after the start date.",
//           }
//         );
//       }

//       // --------------------------------------------------------
//       // LOAD RESTAURANT
//       // --------------------------------------------------------

//       const restaurant =
//         await Restaurant.findById(
//           restaurantId
//         );

//       if (!restaurant) {
//         return res.status(404).json(
//           {
//             success: false,
//             message:
//               "Restaurant not found.",
//           }
//         );
//       }

//       if (
//         restaurant.isDeleted
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               "Cannot create an audit for a deleted restaurant.",
//           }
//         );
//       }

//       // --------------------------------------------------------
//       // LOAD OPTIONAL AUDITOR
//       // --------------------------------------------------------

//       let auditor = null;

//       if (auditorId) {
//         if (
//           !validObjectId(
//             auditorId
//           )
//         ) {
//           return res.status(400).json(
//             {
//               success: false,
//               message:
//                 "Invalid auditor ID.",
//             }
//           );
//         }

//         auditor =
//           await User.findOne({
//             _id: auditorId,

//             role: "auditor",

//             status: "active",

//             isDeleted: {
//               $ne: true,
//             },
//           });

//         if (!auditor) {
//           return res.status(404).json(
//             {
//               success: false,
//               message:
//                 "Active auditor not found.",
//             }
//           );
//         }
//       }

//       // --------------------------------------------------------
//       // CATEGORY
//       // --------------------------------------------------------

//       let category = null;

//       if (categoryId) {
//         if (
//           !validObjectId(
//             categoryId
//           )
//         ) {
//           return res.status(400).json(
//             {
//               success: false,
//               message:
//                 "Invalid category ID.",
//             }
//           );
//         }

//         category =
//           await AuditCategory.findById(
//             categoryId
//           );

//         if (!category) {
//           return res.status(404).json(
//             {
//               success: false,
//               message:
//                 "Audit category not found.",
//             }
//           );
//         }
//       }

//       // --------------------------------------------------------
//       // NUMBER
//       // --------------------------------------------------------

//       const auditNumber =
//         await generateAuditNumber();

//       // --------------------------------------------------------
//       // USER DETAILS
//       // --------------------------------------------------------

//       const auditorName =
//         auditor
//           ? getUserName(
//               auditor
//             )
//           : "";

//       const auditorEmail =
//         auditor?.email || "";

//       const restaurantName =
//         restaurant.name ||
//         restaurant.restaurantName ||
//         "";

//       const createdByName =
//         getUserName(user);

//       // --------------------------------------------------------
//       // PRICING
//       // IMPORTANT:
//       // Do NOT use `pricing: pricing || {}`.
//       // Audit.js stores these individually.
//       // --------------------------------------------------------

//       const pricing =
//         normalizePricing(
//           req.body
//         );

//       // --------------------------------------------------------
//       // STATUS
//       // --------------------------------------------------------

//       const initialStatus =
//         auditor
//           ? "assigned"
//           : "draft";

//       // --------------------------------------------------------
//       // CREATE AUDIT
//       // --------------------------------------------------------

//       const audit =
//         new Audit({
//           auditNumber,

//           title:
//             title || "",

//           restaurant:
//             restaurant._id,

//           restaurantName,

//           category:
//             category?._id ||
//             null,

//           categoryName:
//             category?.name ||
//             "",

//           auditType:
//             auditType ||
//             "Restaurant Audit",

//           description:
//             description || "",

//           notes:
//             notes || "",

//           createdBy:
//             userId,

//           createdByName,

//           createdByRole:
//             role,

//           auditor:
//             auditor?._id ||
//             null,

//           auditorName,

//           auditorEmail,

//           assignedAt:
//             auditor
//               ? new Date()
//               : null,

//           assignedBy:
//             auditor
//               ? userId
//               : null,

//           assignmentStartDate:
//             parsedStartDate,

//           assignmentDueDate:
//             calculatedDueDate,

//           scheduledDate:
//             parsedStartDate,

//           startDate:
//             parsedStartDate,

//           dueDate:
//             calculatedDueDate,

//           durationDays:
//             parsedDurationDays,

//           status:
//             initialStatus,

//           paymentStatus:
//             "pending",

//           basePrice:
//             pricing.basePrice,

//           additionalCharges:
//             pricing.additionalCharges,

//           discount:
//             pricing.discount,

//           tax:
//             pricing.tax,

//           totalAmount:
//             pricing.totalAmount,

//           currency:
//             pricing.currency,

//           questions: [],
//         });

//       // --------------------------------------------------------
//       // QUESTION SNAPSHOT
//       // --------------------------------------------------------

//       if (createQuestions) {
//         await createQuestionSnapshot(
//           audit,
//           category?._id ||
//             null
//         );
//       }

//       // --------------------------------------------------------
//       // RECALCULATE
//       // --------------------------------------------------------

//       await recalculateAudit(
//         audit
//       );

//       // --------------------------------------------------------
//       // SAVE AUDIT
//       // --------------------------------------------------------

//       await audit.save();

//       // --------------------------------------------------------
//       // ASSIGNMENT
//       // Only create assignment if auditor exists.
//       // --------------------------------------------------------

//       let assignment =
//         null;

//       if (auditor) {
//         const assignmentNumber =
//           await generateAssignmentNumber();

//         assignment =
//           await AuditAssignment.findOneAndUpdate(
//             {
//               audit:
//                 audit._id,
//             },
//             {
//               $set: {
//                 audit:
//                   audit._id,

//                 auditNumber,

//                 restaurant:
//                   restaurant._id,

//                 restaurantName,

//                 auditor:
//                   auditor._id,

//                 auditorName,

//                 auditorEmail,

//                 assignedBy:
//                   userId,

//                 assignedByName:
//                   createdByName,

//                 assignedByRole:
//                   role,

//                 status:
//                   "assigned",

//                 assignedAt:
//                   new Date(),

//                 startDate:
//                   parsedStartDate,

//                 dueDate:
//                   calculatedDueDate,

//                 durationDays:
//                   parsedDurationDays,

//                 category:
//                   category?._id ||
//                   null,

//                 categoryName:
//                   category?.name ||
//                   "",

//                 completionPercentage:
//                   0,
//               },

//               $setOnInsert: {
//                 assignmentNumber,
//               },
//             },
//             {
//               upsert: true,
//               new: true,
//               setDefaultsOnInsert:
//                 true,
//               runValidators: true,
//             }
//           );
//       }

//       // --------------------------------------------------------
//       // UPDATE RESTAURANT
//       // --------------------------------------------------------

//       if (auditor) {
//         restaurant.assignedAuditor =
//           auditor._id;

//         restaurant.assignedAuditorName =
//           auditorName;

//         restaurant.assignedAuditorEmail =
//           auditorEmail;

//         restaurant.assignedAuditorId =
//           auditor.auditorId ||
//           "";

//         restaurant.assignedBy =
//           userId;

//         restaurant.assignedByName =
//           createdByName;

//         restaurant.assignedAt =
//           new Date();

//         restaurant.auditStatus =
//           "assigned";

//         if (
//           [
//             "prospect",
//             "active",
//           ].includes(
//             restaurant.status
//           )
//         ) {
//           restaurant.status =
//             "audit_pending";
//         }
//       } else {
//         restaurant.auditStatus =
//           "pending";
//       }

//       restaurant.lastAudit =
//         audit._id;

//       if (
//         parsedStartDate
//       ) {
//         restaurant.lastAuditDate =
//           parsedStartDate;
//       }

//       await restaurant.save();

//       // --------------------------------------------------------
//       // NOTIFICATION
//       // --------------------------------------------------------

//       if (auditor) {
//         await createNotification({
//           recipient:
//             auditor._id,

//           type:
//             "audit_assigned",

//           category:
//             "audit",

//           priority:
//             "high",

//           title:
//             "New Audit Assigned",

//           message:
//             `Audit ${audit.auditNumber} for ${restaurantName} has been assigned to you.`,

//           actionUrl:
//             `/auditor/audits/${audit._id}`,

//           actionLabel:
//             "View Audit",

//           relatedType:
//             "Audit",

//           relatedId:
//             audit._id,

//           relatedName:
//             audit.auditNumber,

//           createdBy:
//             userId,
//         });
//       }

//       // --------------------------------------------------------
//       // ACTIVITY
//       // --------------------------------------------------------

//       await createActivityLog({
//         req,

//         action:
//           auditor
//             ? "create_audit"
//             : "create_audit_draft",

//         description:
//           auditor
//             ? `Audit ${audit.auditNumber} created and assigned to ${auditorName}.`
//             : `Audit ${audit.auditNumber} created as a draft.`,

//         targetId:
//           audit._id,

//         targetName:
//           audit.auditNumber,

//         newValues: {
//           auditNumber,

//           restaurantId:
//             restaurant._id,

//           restaurantName,

//           auditorId:
//             auditor?._id ||
//             null,

//           auditorName,

//           categoryId:
//             category?._id ||
//             null,

//           auditType:
//             audit.auditType,

//           status:
//             audit.status,

//           startDate:
//             parsedStartDate,

//           dueDate:
//             calculatedDueDate,

//           durationDays:
//             parsedDurationDays,

//           basePrice:
//             audit.basePrice,

//           additionalCharges:
//             audit.additionalCharges,

//           discount:
//             audit.discount,

//           tax:
//             audit.tax,

//           totalAmount:
//             audit.totalAmount,

//           currency:
//             audit.currency,
//         },
//       });

//       // --------------------------------------------------------
//       // RESULT
//       // --------------------------------------------------------

//       const populated =
//         await populateAudit(
//           Audit.findById(
//             audit._id
//           )
//         );

//       return res.status(201).json(
//         {
//           success: true,

//           message:
//             auditor
//               ? "Audit created and assigned successfully."
//               : "Audit created successfully.",

//           audit:
//             populated,

//           assignment,

//           data:
//             populated,
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Create audit error:",
//         error
//       );

//       if (
//         error?.name ===
//         "ValidationError"
//       ) {
//         const errors =
//           Object.values(
//             error.errors || {}
//           ).map(
//             (item) => ({
//               field:
//                 item.path,

//               message:
//                 item.message,

//               value:
//                 item.value,
//             })
//           );

//         console.error(
//           "Audit validation details:",
//           errors
//         );

//         return res.status(400).json(
//           {
//             success: false,

//             message:
//               "Audit validation failed.",

//             errors,
//           }
//         );
//       }

//       if (
//         error?.code ===
//         11000
//       ) {
//         return res.status(400).json(
//           {
//             success: false,

//             message:
//               "Duplicate audit number or related unique value.",

//             duplicateFields:
//               error.keyValue ||
//               {},
//           }
//         );
//       }

//       return res.status(500).json(
//         {
//           success: false,

//           message:
//             "Failed to create audit.",

//           error:
//             process.env.NODE_ENV ===
//             "development"
//               ? error.message
//               : undefined,
//         }
//       );
//     }
//   };

// // ============================================================
// // GET ALL AUDITS
// // ============================================================

// export const getAudits =
//   async (req, res) => {
//     try {
//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       const role =
//         getUserRole(user);

//       if (!userId) {
//         return res.status(401).json(
//           {
//             success: false,
//             message:
//               "Authentication required.",
//           }
//         );
//       }

//       const {
//         page = 1,
//         limit = 20,
//         status,
//         result,
//         restaurantId,
//         categoryId,
//         auditorId,
//         paymentStatus,
//         search,
//         fromDate,
//         toDate,
//       } = req.query;

//       const pageNumber =
//         Math.max(
//           1,
//           parseInt(
//             page,
//             10
//           ) || 1
//         );

//       const limitNumber =
//         Math.min(
//           100,
//           Math.max(
//             1,
//             parseInt(
//               limit,
//               10
//             ) || 20
//           )
//         );

//       const filter = {};

//       if (
//         role === "auditor"
//       ) {
//         filter.auditor =
//           userId;
//       } else if (
//         !isAdminRole(role)
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "Unauthorized.",
//           }
//         );
//       }

//       if (
//         status &&
//         VALID_STATUSES.includes(
//           status
//         )
//       ) {
//         filter.status =
//           status;
//       }

//       if (result) {
//         filter.result =
//           result;
//       }

//       if (
//         restaurantId &&
//         validObjectId(
//           restaurantId
//         )
//       ) {
//         filter.restaurant =
//           restaurantId;
//       }

//       if (
//         categoryId &&
//         validObjectId(
//           categoryId
//         )
//       ) {
//         filter.category =
//           categoryId;
//       }

//       if (
//         auditorId &&
//         validObjectId(
//           auditorId
//         )
//       ) {
//         filter.auditor =
//           auditorId;
//       }

//       if (paymentStatus) {
//         filter.paymentStatus =
//           paymentStatus;
//       }

//       if (
//         search?.trim()
//       ) {
//         const regex =
//           {
//             $regex:
//               search.trim(),

//             $options:
//               "i",
//           };

//         filter.$or = [
//           {
//             auditNumber:
//               regex,
//           },
//           {
//             title:
//               regex,
//           },
//           {
//             restaurantName:
//               regex,
//           },
//           {
//             auditorName:
//               regex,
//           },
//           {
//             categoryName:
//               regex,
//           },
//           {
//             auditType:
//               regex,
//           },
//         ];
//       }

//       if (
//         fromDate ||
//         toDate
//       ) {
//         filter.createdAt =
//           {};

//         if (fromDate) {
//           const date =
//             new Date(
//               fromDate
//             );

//           if (
//             !Number.isNaN(
//               date.getTime()
//             )
//           ) {
//             date.setHours(
//               0,
//               0,
//               0,
//               0
//             );

//             filter.createdAt.$gte =
//               date;
//           }
//         }

//         if (toDate) {
//           const date =
//             new Date(
//               toDate
//             );

//           if (
//             !Number.isNaN(
//               date.getTime()
//             )
//           ) {
//             date.setHours(
//               23,
//               59,
//               59,
//               999
//             );

//             filter.createdAt.$lte =
//               date;
//           }
//         }

//         if (
//           !Object.keys(
//             filter.createdAt
//           ).length
//         ) {
//           delete filter.createdAt;
//         }
//       }

//       const skip =
//         (pageNumber - 1) *
//         limitNumber;

//       const [
//         audits,
//         total,
//       ] = await Promise.all([
//         populateAudit(
//           Audit.find(filter)
//             .sort({
//               createdAt: -1,
//             })
//             .skip(skip)
//             .limit(
//               limitNumber
//             )
//         ),

//         Audit.countDocuments(
//           filter
//         ),
//       ]);

//       const auditIds =
//         audits.map(
//           (audit) =>
//             audit._id
//         );

//       const assignments =
//         auditIds.length
//           ? await AuditAssignment.find(
//               {
//                 audit: {
//                   $in:
//                     auditIds,
//                 },
//               }
//             )
//               .select(
//                 "audit assignmentNumber auditor restaurant status assignedBy assignedAt startDate dueDate durationDays completionPercentage instructions priority"
//               )
//               .lean()
//           : [];

//       const assignmentMap =
//         new Map(
//           assignments.map(
//             (item) => [
//               item.audit.toString(),
//               item,
//             ]
//           )
//         );

//       const data =
//         audits.map(
//           (audit) => {
//             const item =
//               audit.toObject();

//             const assignment =
//               assignmentMap.get(
//                 audit._id.toString()
//               );

//             return {
//               ...item,

//               assignment:
//                 assignment ||
//                 null,

//               startDate:
//                 assignment?.startDate ||
//                 item.assignmentStartDate ||
//                 item.scheduledDate ||
//                 null,

//               dueDate:
//                 assignment?.dueDate ||
//                 item.assignmentDueDate ||
//                 null,

//               durationDays:
//                 assignment?.durationDays ||
//                 item.durationDays ||
//                 0,

//               completionPercentage:
//                 assignment?.completionPercentage ??
//                 item.completionPercentage ??
//                 0,
//             };
//           }
//         );

//       return res.status(200).json(
//         {
//           success: true,

//           audits:
//             data,

//           data,

//           pagination: {
//             page:
//               pageNumber,

//             limit:
//               limitNumber,

//             total,

//             totalPages:
//               Math.ceil(
//                 total /
//                   limitNumber
//               ),
//           },
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Get audits error:",
//         error
//       );

//       return res.status(500).json(
//         {
//           success: false,
//           message:
//             "Failed to fetch audits.",
//           error:
//             error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // GET MY AUDITS
// // ============================================================

// export const getMyAudits =
//   async (req, res) => {
//     try {
//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       if (
//         !userId ||
//         getUserRole(user) !==
//           "auditor"
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "Only auditors can access their audits.",
//           }
//         );
//       }

//       const {
//         page = 1,
//         limit = 20,
//         status,
//         search,
//       } = req.query;

//       const pageNumber =
//         Math.max(
//           1,
//           parseInt(
//             page,
//             10
//           ) || 1
//         );

//       const limitNumber =
//         Math.min(
//           100,
//           Math.max(
//             1,
//             parseInt(
//               limit,
//               10
//             ) || 20
//           )
//         );

//       const filter = {
//         auditor:
//           userId,
//       };

//       if (
//         status &&
//         VALID_STATUSES.includes(
//           status
//         )
//       ) {
//         filter.status =
//           status;
//       }

//       if (
//         search?.trim()
//       ) {
//         filter.$or = [
//           {
//             auditNumber: {
//               $regex:
//                 search.trim(),
//               $options:
//                 "i",
//             },
//           },
//           {
//             title: {
//               $regex:
//                 search.trim(),
//               $options:
//                 "i",
//             },
//           },
//           {
//             restaurantName: {
//               $regex:
//                 search.trim(),
//               $options:
//                 "i",
//             },
//           },
//         ];
//       }

//       const skip =
//         (pageNumber - 1) *
//         limitNumber;

//       const [
//         audits,
//         total,
//       ] = await Promise.all([
//         populateAudit(
//           Audit.find(filter)
//             .sort({
//               scheduledDate:
//                 1,
//               createdAt:
//                 -1,
//             })
//             .skip(skip)
//             .limit(
//               limitNumber
//             )
//         ),

//         Audit.countDocuments(
//           filter
//         ),
//       ]);

//       return res.status(200).json(
//         {
//           success: true,

//           audits,

//           data:
//             audits,

//           pagination: {
//             page:
//               pageNumber,

//             limit:
//               limitNumber,

//             total,

//             totalPages:
//               Math.ceil(
//                 total /
//                   limitNumber
//               ),
//           },
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Get my audits error:",
//         error
//       );

//       return res.status(500).json(
//         {
//           success: false,
//           message:
//             "Failed to fetch your audits.",
//           error:
//             error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // GET AUDIT BY ID
// // ============================================================

// export const getAuditById =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               "Invalid audit ID.",
//           }
//         );
//       }

//       const audit =
//         await populateAudit(
//           Audit.findById(id)
//         );

//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message:
//               "Audit not found.",
//           }
//         );
//       }

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       const role =
//         getUserRole(user);

//       if (
//         role === "auditor" &&
//         audit.auditor?._id?.toString() !==
//           userId?.toString()
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "You are not authorized to view this audit.",
//           }
//         );
//       }

//       const assignment =
//         await AuditAssignment.findOne(
//           {
//             audit:
//               audit._id,
//           }
//         )
//           .populate(
//             "auditor",
//             "name fullName firstName lastName email phone auditorId"
//           )
//           .lean();

//       return res.status(200).json(
//         {
//           success: true,

//           audit,

//           assignment:
//             assignment ||
//             null,

//           data: {
//             ...audit.toObject(),

//             assignment:
//               assignment ||
//               null,
//           },
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Get audit error:",
//         error
//       );

//       return res.status(500).json(
//         {
//           success: false,
//           message:
//             "Failed to fetch audit.",
//           error:
//             error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // UPDATE AUDIT
// // ============================================================

// export const updateAudit =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       const role =
//         getUserRole(user);

//       if (
//         !userId ||
//         !isAdminRole(role)
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "Only admin or superadmin can update audits.",
//           }
//         );
//       }

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               "Invalid audit ID.",
//           }
//         );
//       }

//       const audit =
//         await Audit.findById(id);

//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message:
//               "Audit not found.",
//           }
//         );
//       }

//       const oldValues =
//         audit.toObject();

//       const {
//         title,
//         description,
//         scheduledDate,
//         startDate,
//         dueDate,
//         durationDays,
//         notes,
//         categoryId,
//         auditorId,
//         status,
//         resultNotes,
//         reviewNotes,
//         cancellationReason,
//       } = req.body;

//       if (
//         title !== undefined
//       ) {
//         audit.title =
//           title || "";
//       }

//       if (
//         description !==
//         undefined
//       ) {
//         audit.description =
//           description || "";
//       }

//       if (
//         notes !== undefined
//       ) {
//         audit.notes =
//           notes || "";
//       }

//       // --------------------------------------------------------
//       // CATEGORY
//       // --------------------------------------------------------

//       if (
//         categoryId !==
//         undefined
//       ) {
//         if (
//           !categoryId
//         ) {
//           audit.category =
//             null;

//           audit.categoryName =
//             "";
//         } else {
//           if (
//             !validObjectId(
//               categoryId
//             )
//           ) {
//             return res.status(400).json(
//               {
//                 success: false,
//                 message:
//                   "Invalid category ID.",
//               }
//             );
//           }

//           const category =
//             await AuditCategory.findById(
//               categoryId
//             );

//           if (!category) {
//             return res.status(404).json(
//               {
//                 success: false,
//                 message:
//                   "Audit category not found.",
//               }
//             );
//           }

//           audit.category =
//             category._id;

//           audit.categoryName =
//             category.name ||
//             "";
//         }
//       }

//       // --------------------------------------------------------
//       // AUDIT TYPE
//       // --------------------------------------------------------

//       if (
//         req.body.auditType !==
//         undefined
//       ) {
//         audit.auditType =
//           req.body.auditType ||
//           "Restaurant Audit";
//       }

//       // --------------------------------------------------------
//       // DATES
//       // --------------------------------------------------------

//       const requestedStart =
//         startDate !==
//         undefined
//           ? startDate
//           : scheduledDate !==
//             undefined
//           ? scheduledDate
//           : undefined;

//       if (
//         requestedStart !==
//         undefined
//       ) {
//         if (
//           requestedStart ===
//           null ||
//           requestedStart ===
//           ""
//         ) {
//           audit.scheduledDate =
//             null;

//           audit.startDate =
//             null;

//           audit.assignmentStartDate =
//             null;
//         } else {
//           const parsedStart =
//             parseOptionalDate(
//               requestedStart
//             );

//           if (!parsedStart) {
//             return res.status(400).json(
//               {
//                 success: false,
//                 message:
//                   "Invalid start date.",
//               }
//             );
//           }

//           audit.scheduledDate =
//             parsedStart;

//           audit.startDate =
//             parsedStart;

//           audit.assignmentStartDate =
//             parsedStart;
//         }
//       }

//       // --------------------------------------------------------
//       // DURATION
//       // --------------------------------------------------------

//       if (
//         durationDays !==
//         undefined
//       ) {
//         const parsed =
//           Number(
//             durationDays
//           );

//         if (
//           !Number.isFinite(
//             parsed
//           ) ||
//           parsed <= 0
//         ) {
//           return res.status(400).json(
//             {
//               success: false,
//               message:
//                 "Duration must be greater than 0 days.",
//             }
//           );
//         }

//         audit.durationDays =
//           parsed;
//       }

//       // --------------------------------------------------------
//       // DUE DATE
//       // --------------------------------------------------------

//       if (
//         dueDate !==
//         undefined
//       ) {
//         if (
//           dueDate ===
//             null ||
//           dueDate ===
//             ""
//         ) {
//           audit.dueDate =
//             null;

//           audit.assignmentDueDate =
//             null;
//         } else {
//           const parsedDue =
//             parseOptionalDate(
//               dueDate
//             );

//           if (!parsedDue) {
//             return res.status(400).json(
//               {
//                 success: false,
//                 message:
//                   "Invalid due date.",
//               }
//             );
//           }

//           audit.dueDate =
//             parsedDue;

//           audit.assignmentDueDate =
//             parsedDue;
//         }
//       } else if (
//         audit.assignmentStartDate &&
//         audit.durationDays
//       ) {
//         const calculated =
//           calculateDueDate(
//             audit.assignmentStartDate,
//             audit.durationDays
//           );

//         if (calculated) {
//           audit.dueDate =
//             calculated;

//           audit.assignmentDueDate =
//             calculated;
//         }
//       }

//       if (
//         audit.assignmentStartDate &&
//         audit.assignmentDueDate &&
//         audit.assignmentDueDate <=
//           audit.assignmentStartDate
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               "Due date must be after the start date.",
//           }
//         );
//       }

//       // --------------------------------------------------------
//       // PRICING
//       // --------------------------------------------------------

//       if (
//         req.body.basePrice !==
//           undefined ||
//         req.body.additionalCharges !==
//           undefined ||
//         req.body.discount !==
//           undefined ||
//         req.body.tax !==
//           undefined ||
//         req.body.currency !==
//           undefined ||
//         req.body.pricing !==
//           undefined
//       ) {
//         const pricing =
//           normalizePricing(
//             req.body
//           );

//         audit.basePrice =
//           pricing.basePrice;

//         audit.additionalCharges =
//           pricing.additionalCharges;

//         audit.discount =
//           pricing.discount;

//         audit.tax =
//           pricing.tax;

//         audit.totalAmount =
//           pricing.totalAmount;

//         audit.currency =
//           pricing.currency;
//       }

//       // --------------------------------------------------------
//       // RESULT / REVIEW / CANCEL
//       // --------------------------------------------------------

//       if (
//         resultNotes !==
//         undefined
//       ) {
//         audit.resultNotes =
//           resultNotes || "";
//       }

//       if (
//         reviewNotes !==
//         undefined
//       ) {
//         audit.reviewNotes =
//           reviewNotes || "";
//       }

//       if (
//         cancellationReason !==
//         undefined
//       ) {
//         audit.cancellationReason =
//           cancellationReason ||
//           "";
//       }

//       // --------------------------------------------------------
//       // AUDITOR
//       // --------------------------------------------------------

//       let auditorChanged =
//         false;

//       if (
//         auditorId !==
//         undefined
//       ) {
//         if (
//           auditorId ===
//             null ||
//           auditorId ===
//             ""
//         ) {
//           auditorChanged =
//             Boolean(
//               audit.auditor
//             );

//           audit.auditor =
//             null;

//           audit.auditorName =
//             "";

//           audit.auditorEmail =
//             "";

//           audit.assignedAt =
//             null;

//           audit.assignedBy =
//             null;

//           if (
//             [
//               "assigned",
//               "accepted",
//             ].includes(
//               audit.status
//             )
//           ) {
//             audit.status =
//               "draft";
//           }
//         } else {
//           if (
//             !validObjectId(
//               auditorId
//             )
//           ) {
//             return res.status(400).json(
//               {
//                 success: false,
//                 message:
//                   "Invalid auditor ID.",
//               }
//             );
//           }

//           const auditor =
//             await User.findOne({
//               _id: auditorId,

//               role: "auditor",

//               status: "active",

//               isDeleted: {
//                 $ne: true,
//               },
//             });

//           if (!auditor) {
//             return res.status(404).json(
//               {
//                 success: false,
//                 message:
//                   "Active auditor not found.",
//               }
//             );
//           }

//           auditorChanged =
//             !audit.auditor ||
//             audit.auditor.toString() !==
//               auditor._id.toString();

//           audit.auditor =
//             auditor._id;

//           audit.auditorName =
//             getUserName(
//               auditor
//             );

//           audit.auditorEmail =
//             auditor.email ||
//             "";

//           audit.assignedAt =
//             new Date();

//           audit.assignedBy =
//             userId;

//           if (
//             [
//               "draft",
//               "pending",
//             ].includes(
//               audit.status
//             )
//           ) {
//             audit.status =
//               "assigned";
//           }

//           const restaurant =
//             await Restaurant.findById(
//               audit.restaurant
//             );

//           if (restaurant) {
//             restaurant.assignedAuditor =
//               auditor._id;

//             restaurant.assignedAuditorName =
//               getUserName(
//                 auditor
//               );

//             restaurant.assignedAuditorEmail =
//               auditor.email ||
//               "";

//             restaurant.assignedAuditorId =
//               auditor.auditorId ||
//               "";

//             restaurant.assignedBy =
//               userId;

//             restaurant.assignedByName =
//               getUserName(
//                 user
//               );

//             restaurant.assignedAt =
//               new Date();

//             restaurant.auditStatus =
//               "assigned";

//             if (
//               [
//                 "prospect",
//                 "active",
//               ].includes(
//                 restaurant.status
//               )
//             ) {
//               restaurant.status =
//                 "audit_pending";
//             }

//             await restaurant.save();
//           }
//         }
//       }

//       // --------------------------------------------------------
//       // STATUS
//       // --------------------------------------------------------

//       if (
//         status !== undefined
//       ) {
//         if (
//           !VALID_STATUSES.includes(
//             status
//           )
//         ) {
//           return res.status(400).json(
//             {
//               success: false,
//               message:
//                 `Invalid audit status. Allowed statuses: ${VALID_STATUSES.join(
//                   ", "
//                 )}.`,
//             }
//           );
//         }

//         audit.status =
//           status;
//       }

//       // --------------------------------------------------------
//       // RECALCULATE + SAVE
//       // --------------------------------------------------------

//       await recalculateAudit(
//         audit
//       );

//       await audit.save();

//       // --------------------------------------------------------
//       // ASSIGNMENT SYNC
//       // --------------------------------------------------------

//       let assignment =
//         await AuditAssignment.findOne(
//           {
//             audit:
//               audit._id,
//           }
//         );

//       if (audit.auditor) {
//         if (!assignment) {
//           assignment =
//             await AuditAssignment.create(
//               {
//                 assignmentNumber:
//                   await generateAssignmentNumber(),

//                 audit:
//                   audit._id,

//                 auditNumber:
//                   audit.auditNumber,

//                 restaurant:
//                   audit.restaurant,

//                 restaurantName:
//                   audit.restaurantName ||
//                   "",

//                 auditor:
//                   audit.auditor,

//                 auditorName:
//                   audit.auditorName ||
//                   "",

//                 auditorEmail:
//                   audit.auditorEmail ||
//                   "",

//                 assignedBy:
//                   audit.assignedBy ||
//                   userId,

//                 assignedByName:
//                   getUserName(
//                     user
//                   ),

//                 assignedByRole:
//                   role,

//                 assignedAt:
//                   audit.assignedAt ||
//                   new Date(),

//                 startDate:
//                   audit.assignmentStartDate ||
//                   null,

//                 dueDate:
//                   audit.assignmentDueDate ||
//                   null,

//                 durationDays:
//                   audit.durationDays ||
//                   7,

//                 category:
//                   audit.category ||
//                   null,

//                 categoryName:
//                   audit.categoryName ||
//                   "",

//                 status:
//                   audit.status,

//                 completionPercentage:
//                   audit.completionPercentage ||
//                   0,
//               }
//             );
//         } else {
//           assignment.auditor =
//             audit.auditor;

//           assignment.auditorName =
//             audit.auditorName;

//           assignment.auditorEmail =
//             audit.auditorEmail;

//           assignment.startDate =
//             audit.assignmentStartDate ||
//             null;

//           assignment.dueDate =
//             audit.assignmentDueDate ||
//             null;

//           assignment.durationDays =
//             audit.durationDays ||
//             7;

//           assignment.category =
//             audit.category ||
//             null;

//           assignment.categoryName =
//             audit.categoryName ||
//             "";

//           if (
//             auditorChanged
//           ) {
//             assignment.status =
//               "assigned";

//             assignment.assignedBy =
//               userId;

//             assignment.assignedByName =
//               getUserName(
//                 user
//               );

//             assignment.assignedByRole =
//               role;

//             assignment.assignedAt =
//               new Date();
//           } else if (
//             status
//           ) {
//             assignment.status =
//               status;
//           }

//           await assignment.save();
//         }
//       } else if (
//         assignment
//       ) {
//         await AuditAssignment.findByIdAndDelete(
//           assignment._id
//         );

//         assignment =
//           null;
//       }

//       // --------------------------------------------------------
//       // NOTIFICATION
//       // --------------------------------------------------------

//       if (
//         auditorChanged &&
//         audit.auditor
//       ) {
//         await createNotification({
//           recipient:
//             audit.auditor,

//           type:
//             "audit_assigned",

//           category:
//             "audit",

//           priority:
//             "high",

//           title:
//             "Audit Assigned",

//           message:
//             `Audit ${audit.auditNumber} has been assigned to you.`,

//           actionUrl:
//             `/auditor/audits/${audit._id}`,

//           actionLabel:
//             "View Audit",

//           relatedType:
//             "Audit",

//           relatedId:
//             audit._id,

//           relatedName:
//             audit.auditNumber,

//           createdBy:
//             userId,
//         });
//       }

//       // --------------------------------------------------------
//       // ACTIVITY
//       // --------------------------------------------------------

//       await createActivityLog({
//         req,

//         action:
//           auditorChanged
//             ? "assign_audit"
//             : "update_audit",

//         description:
//           auditorChanged
//             ? `Audit ${audit.auditNumber} assigned to ${audit.auditorName}.`
//             : `Audit ${audit.auditNumber} updated.`,

//         targetId:
//           audit._id,

//         targetName:
//           audit.auditNumber,

//         oldValues,

//         newValues: {
//           ...audit.toObject(),

//           assignment:
//             assignment?.toObject?.() ||
//             assignment ||
//             null,
//         },
//       });

//       const populated =
//         await populateAudit(
//           Audit.findById(id)
//         );

//       return res.status(200).json(
//         {
//           success: true,

//           message:
//             auditorChanged
//               ? "Audit assigned successfully."
//               : "Audit updated successfully.",

//           audit:
//             populated,

//           assignment,

//           data:
//             populated,
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Update audit error:",
//         error
//       );

//       if (
//         error?.name ===
//         "ValidationError"
//       ) {
//         return res.status(400).json(
//           {
//             success: false,

//             message:
//               "Audit validation failed.",

//             errors:
//               Object.values(
//                 error.errors ||
//                   {}
//               ).map(
//                 (item) => ({
//                   field:
//                     item.path,

//                   message:
//                     item.message,
//                 })
//               ),
//           }
//         );
//       }

//       return res.status(500).json(
//         {
//           success: false,

//           message:
//             "Failed to update audit.",

//           error:
//             error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // ACCEPT AUDIT
// // ============================================================

// export const acceptAudit =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       if (
//         !userId ||
//         getUserRole(user) !==
//           "auditor"
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "Only auditors can accept audits.",
//           }
//         );
//       }

//       const audit =
//         await Audit.findById(id);

//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message:
//               "Audit not found.",
//           }
//         );
//       }

//       if (
//         !audit.auditor ||
//         audit.auditor.toString() !==
//           userId.toString()
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "This audit is not assigned to you.",
//           }
//         );
//       }

//       if (
//         audit.status !==
//         "assigned"
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               `Audit cannot be accepted from "${audit.status}" status.`,
//           }
//         );
//       }

//       audit.status =
//         "accepted";

//       audit.acceptedAt =
//         new Date();

//       await audit.save();

//       await AuditAssignment.findOneAndUpdate(
//         {
//           audit:
//             audit._id,

//           auditor:
//             userId,
//         },
//         {
//           status:
//             "accepted",

//           acceptedAt:
//             new Date(),
//         }
//       );

//       await createNotification({
//         recipient:
//           audit.createdBy,

//         type:
//           "audit_accepted",

//         category:
//           "audit",

//         title:
//           "Audit Accepted",

//         message:
//           `Audit ${audit.auditNumber} has been accepted by ${getUserName(
//             user
//           )}.`,

//         actionUrl:
//           `/admin/audits/${audit._id}`,

//         actionLabel:
//           "View Audit",

//         relatedType:
//           "Audit",

//         relatedId:
//           audit._id,

//         relatedName:
//           audit.auditNumber,

//         createdBy:
//           userId,
//       });

//       await createActivityLog({
//         req,

//         action:
//           "accept_audit",

//         description:
//           `Audit ${audit.auditNumber} accepted.`,

//         targetId:
//           audit._id,

//         targetName:
//           audit.auditNumber,
//       });

//       const populated =
//         await populateAudit(
//           Audit.findById(
//             audit._id
//           )
//         );

//       return res.status(200).json(
//         {
//           success: true,

//           message:
//             "Audit accepted successfully.",

//           audit:
//             populated,

//           data:
//             populated,
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Accept audit error:",
//         error
//       );

//       return res.status(500).json(
//         {
//           success: false,

//           message:
//             "Failed to accept audit.",

//           error:
//             error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // START AUDIT
// // ============================================================

// export const startAudit =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       if (
//         !userId ||
//         getUserRole(user) !==
//           "auditor"
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "Only auditors can start audits.",
//           }
//         );
//       }

//       const audit =
//         await Audit.findById(id);

//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message:
//               "Audit not found.",
//           }
//         );
//       }

//       if (
//         !audit.auditor ||
//         audit.auditor.toString() !==
//           userId.toString()
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "This audit is not assigned to you.",
//           }
//         );
//       }

//       if (
//         ![
//           "assigned",
//           "accepted",
//         ].includes(
//           audit.status
//         )
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               `Audit cannot be started from "${audit.status}" status.`,
//           }
//         );
//       }

//       audit.status =
//         "in_progress";

//       audit.startedAt =
//         new Date();

//       await audit.save();

//       await AuditAssignment.findOneAndUpdate(
//         {
//           audit:
//             audit._id,

//           auditor:
//             userId,
//         },
//         {
//           status:
//             "in_progress",

//           startedAt:
//             new Date(),

//           completionPercentage:
//             0,
//         }
//       );

//       const restaurant =
//         await Restaurant.findById(
//           audit.restaurant
//         );

//       if (restaurant) {
//         restaurant.auditStatus =
//           "in_progress";

//         restaurant.status =
//           "audit_in_progress";

//         await restaurant.save();
//       }

//       await createNotification({
//         recipient:
//           audit.createdBy,

//         type:
//           "audit_started",

//         category:
//           "audit",

//         title:
//           "Audit Started",

//         message:
//           `Audit ${audit.auditNumber} has been started.`,

//         actionUrl:
//           `/admin/audits/${audit._id}`,

//         actionLabel:
//           "View Audit",

//         relatedType:
//           "Audit",

//         relatedId:
//           audit._id,

//         relatedName:
//           audit.auditNumber,

//         createdBy:
//           userId,
//       });

//       await createActivityLog({
//         req,

//         action:
//           "start_audit",

//         description:
//           `Audit ${audit.auditNumber} started.`,

//         targetId:
//           audit._id,

//         targetName:
//           audit.auditNumber,
//       });

//       const populated =
//         await populateAudit(
//           Audit.findById(
//             audit._id
//           )
//         );

//       return res.status(200).json(
//         {
//           success: true,

//           message:
//             "Audit started successfully.",

//           audit:
//             populated,

//           data:
//             populated,
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Start audit error:",
//         error
//       );

//       return res.status(500).json(
//         {
//           success: false,

//           message:
//             "Failed to start audit.",

//           error:
//             error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // GET AUDIT QUESTIONS
// // ============================================================

// // ============================================================
// // GET AUDIT QUESTIONS
// // ============================================================

// export const getAuditQuestions =
//   async (req, res) => {
//     try {
//       const { id } = req.params;

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       // --------------------------------------------------------
//       // VALIDATE AUDIT ID
//       // --------------------------------------------------------

//       if (!validObjectId(id)) {
//         return res.status(400).json({
//           success: false,
//           message: "Invalid audit ID.",
//         });
//       }

//       // --------------------------------------------------------
//       // AUTHENTICATION
//       // --------------------------------------------------------

//       if (!userId) {
//         return res.status(401).json({
//           success: false,
//           message: "Authentication required.",
//         });
//       }

//       // --------------------------------------------------------
//       // LOAD AUDIT
//       // --------------------------------------------------------

//       const audit =
//         await Audit.findById(id).select(
//           "auditor status questions category categoryName auditType"
//         );

//       if (!audit) {
//         return res.status(404).json({
//           success: false,
//           message: "Audit not found.",
//         });
//       }

//       // --------------------------------------------------------
//       // AUDITOR AUTHORIZATION
//       // --------------------------------------------------------

//       if (
//         getUserRole(user) === "auditor" &&
//         audit.auditor?.toString() !==
//           userId.toString()
//       ) {
//         return res.status(403).json({
//           success: false,
//           message:
//             "You are not authorized to view these questions.",
//         });
//       }

//       // --------------------------------------------------------
//       // IMPORTANT
//       // --------------------------------------------------------
//       //
//       // Audit.questions is only a snapshot.
//       //
//       // It may contain an old/partial list.
//       //
//       // AuditQuestion is the master collection.
//       //
//       // Therefore ALWAYS load the active master questions
//       // instead of returning the snapshot immediately.
//       //
//       // --------------------------------------------------------

//       const questionFilter = {
//         isActive: true,
//       };

//       // --------------------------------------------------------
//       // CATEGORY FILTER
//       // --------------------------------------------------------
//       //
//       // If this audit has a category, return all active
//       // questions belonging to that category.
//       //
//       // If the audit has no category, return all active
//       // questions.
//       //
//       // --------------------------------------------------------

//       if (audit.category) {
//         questionFilter.category =
//           audit.category;
//       }

//       // --------------------------------------------------------
//       // LOAD ALL MASTER QUESTIONS
//       // --------------------------------------------------------

//       let questions =
//         await AuditQuestion.find(
//           questionFilter
//         )
//           .sort({
//             order: 1,
//             createdAt: 1,
//           })
//           .populate(
//             "category",
//             "name slug code type"
//           )
//           .lean();

//       // --------------------------------------------------------
//       // FALLBACK
//       // --------------------------------------------------------
//       //
//       // If the audit has a category but there are no active
//       // questions in that category, do NOT silently return
//       // the old partial snapshot.
//       //
//       // Instead, return the snapshot only when it is actually
//       // the only available source.
//       //
//       // --------------------------------------------------------

//       if (
//         questions.length === 0 &&
//         Array.isArray(audit.questions) &&
//         audit.questions.length > 0
//       ) {
//         questions =
//           audit.questions.map(
//             (question) => {
//               const item =
//                 typeof question.toObject ===
//                 "function"
//                   ? question.toObject()
//                   : {
//                       ...question,
//                     };

//               return {
//                 ...item,

//                 _id:
//                   item.questionId ||
//                   item._id,

//                 id:
//                   item.questionId ||
//                   item._id,

//                 questionId:
//                   item.questionId ||
//                   item._id,

//                 question:
//                   item.question ||
//                   item.questionText ||
//                   "",

//                 questionNumber:
//                   item.questionNumber ||
//                   "",

//                 category:
//                   item.category ||
//                   "",

//                 section:
//                   item.section ||
//                   "",

//                 type:
//                   item.type ||
//                   "yes_no",

//                 required:
//                   Boolean(
//                     item.required
//                   ),

//                 answer:
//                   item.answer ??
//                   null,

//                 comment:
//                   item.comment ||
//                   "",

//                 score:
//                   Number(
//                     item.score || 0
//                   ),

//                 maxScore:
//                   Number(
//                     item.maxScore || 0
//                   ),

//                 status:
//                   item.status ||
//                   "pending",
//               };
//             }
//           );
//       }

//       // --------------------------------------------------------
//       // PRESERVE EXISTING ANSWERS
//       // --------------------------------------------------------
//       //
//       // The master questions contain the question definition.
//       // The audit snapshot contains auditor progress.
//       //
//       // Merge the two so that going back to Perform Audit does
//       // NOT lose already submitted answers.
//       //
//       // --------------------------------------------------------

//       const snapshotMap =
//         new Map();

//       if (
//         Array.isArray(
//           audit.questions
//         )
//       ) {
//         audit.questions.forEach(
//           (snapshot) => {
//             const questionId =
//               snapshot.questionId?.toString();

//             if (questionId) {
//               snapshotMap.set(
//                 questionId,
//                 snapshot
//               );
//             }
//           }
//         );
//       }

//       const mergedQuestions =
//         questions.map(
//           (question) => {
//             const questionId =
//               (
//                 question._id ||
//                 question.questionId
//               )?.toString();

//             const snapshot =
//               questionId
//                 ? snapshotMap.get(
//                     questionId
//                   )
//                 : null;

//             return {
//               ...question,

//               _id:
//                 question._id ||
//                 question.questionId,

//               id:
//                 question._id ||
//                 question.questionId,

//               questionId:
//                 question._id ||
//                 question.questionId,

//               question:
//                 question.question ||
//                 question.questionText ||
//                 "",

//               questionNumber:
//                 question.questionNumber ||
//                 snapshot?.questionNumber ||
//                 "",

//               category:
//                 question.categoryName ||
//                 question.category?.name ||
//                 snapshot?.category ||
//                 "",

//               categoryName:
//                 question.categoryName ||
//                 question.category?.name ||
//                 snapshot?.category ||
//                 "",

//               section:
//                 question.section ||
//                 snapshot?.section ||
//                 "",

//               type:
//                 question.type ||
//                 snapshot?.type ||
//                 "yes_no",

//               required:
//                 Boolean(
//                   question.required ??
//                     snapshot?.required
//                 ),

//               // ------------------------------------------------
//               // PRESERVE AUDITOR ANSWER
//               // ------------------------------------------------

//               answer:
//                 snapshot?.answer ??
//                 null,

//               comment:
//                 snapshot?.comment ||
//                 "",

//               score:
//                 Number(
//                   snapshot?.score || 0
//                 ),

//               status:
//                 snapshot?.status ||
//                 "pending",

//               answeredAt:
//                 snapshot?.answeredAt ||
//                 null,

//               evidenceRequired:
//                 Boolean(
//                   question.evidenceRequired ??
//                     snapshot?.evidenceRequired
//                 ),

//               evidenceCount:
//                 Number(
//                   snapshot?.evidenceCount ||
//                     0
//                 ),

//               evidence:
//                 snapshot?.evidence ||
//                 [],

//               correctiveActionRequired:
//                 Boolean(
//                   question.correctiveActionRequired ??
//                     snapshot?.correctiveActionRequired
//                 ),

//               maxScore:
//                 Number(
//                   question.maxScore ??
//                     snapshot?.maxScore ??
//                     0
//                 ),

//               weight:
//                 Number(
//                   question.weight ??
//                     snapshot?.weight ??
//                     1
//                 ),
//             };
//           }
//         );

//       // --------------------------------------------------------
//       // SYNCHRONIZE AUDIT SNAPSHOT
//       // --------------------------------------------------------
//       //
//       // This is important.
//       //
//       // If the audit previously had only 1 question in its
//       // snapshot, update it to contain ALL current active
//       // questions.
//       //
//       // Existing answers are preserved.
//       //
//       // --------------------------------------------------------

//       const synchronizedSnapshot =
//         mergedQuestions.map(
//           (question) => ({
//             questionId:
//               question._id ||
//               question.questionId,

//             question:
//               question.question ||
//               "",

//             questionNumber:
//               question.questionNumber ||
//               "",

//             category:
//               question.categoryName ||
//               question.category?.name ||
//               "",

//             section:
//               question.section ||
//               "",

//             type:
//               question.type ||
//               "yes_no",

//             required:
//               Boolean(
//                 question.required
//               ),

//             answer:
//               question.answer ??
//               null,

//             comment:
//               question.comment ||
//               "",

//             score:
//               Number(
//                 question.score || 0
//               ),

//             maxScore:
//               Number(
//                 question.maxScore || 0
//               ),

//             weight:
//               Number(
//                 question.weight || 1
//               ),

//             status:
//               question.status ||
//               "pending",

//             answeredAt:
//               question.answeredAt ||
//               null,

//             evidenceRequired:
//               Boolean(
//                 question.evidenceRequired
//               ),

//             evidenceCount:
//               Number(
//                 question.evidenceCount ||
//                   0
//               ),

//             evidence:
//               question.evidence ||
//               [],

//             correctiveActionRequired:
//               Boolean(
//                 question.correctiveActionRequired
//               ),
//           })
//         );

//       // --------------------------------------------------------
//       // UPDATE AUDIT SNAPSHOT ONLY WHEN NEEDED
//       // --------------------------------------------------------

//       const currentQuestionIds =
//         Array.isArray(
//           audit.questions
//         )
//           ? audit.questions.map(
//               (item) =>
//                 item.questionId?.toString()
//             )
//           : [];

//       const newQuestionIds =
//         synchronizedSnapshot.map(
//           (item) =>
//             item.questionId?.toString()
//         );

//       const snapshotChanged =
//         JSON.stringify(
//           currentQuestionIds
//         ) !==
//         JSON.stringify(
//           newQuestionIds
//         );

//       if (snapshotChanged) {
//         audit.questions =
//           synchronizedSnapshot;

//         // ------------------------------------------------------
//         // RECALCULATE TOTALS
//         // ------------------------------------------------------

//         await recalculateAudit(
//           audit
//         );

//         await audit.save();
//       }

//       // --------------------------------------------------------
//       // RESPONSE
//       // --------------------------------------------------------

//       return res.status(200).json({
//         success: true,

//         count:
//           mergedQuestions.length,

//         totalQuestions:
//           mergedQuestions.length,

//         questions:
//           mergedQuestions,

//         data:
//           mergedQuestions,
//       });
//     } catch (error) {
//       console.error(
//         "Get audit questions error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,

//         message:
//           "Failed to fetch audit questions.",

//         error:
//           process.env.NODE_ENV ===
//           "development"
//             ? error.message
//             : undefined,
//       });
//     }
//   };

// // ============================================================
// // SUBMIT RESPONSE
// // ============================================================

// // ============================================================
// // SUBMIT RESPONSE
// // ============================================================

// export const submitResponse =
//   async (req, res) => {
//     try {
//       /*
//       |--------------------------------------------------------------------------
//       | REQUEST DATA
//       |--------------------------------------------------------------------------
//       */

//       const {
//         auditId,
//         questionId,
//         answer,
//         normalizedAnswer,
//         comment,
//         score,
//         result,
//         evidenceRequired,
//         evidenceCount = 0,
//         evidence = [],
//         correctiveActionRequired,
//       } = req.body;

//       /*
//       |--------------------------------------------------------------------------
//       | AUTHENTICATION
//       |--------------------------------------------------------------------------
//       */

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       const userRole =
//         getUserRole(user);

//       /*
//       |--------------------------------------------------------------------------
//       | ONLY AUDITOR CAN SUBMIT RESPONSE
//       |--------------------------------------------------------------------------
//       */

//       if (
//         !userId ||
//         userRole !== "auditor"
//       ) {
//         return res.status(403).json({
//           success: false,
//           message:
//             "Only auditors can submit audit responses.",
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | VALIDATE USER ROLE
//       |--------------------------------------------------------------------------
//       |
//       | AuditResponse.answeredByRole is required.
//       |
//       */

//       const answeredByRole =
//         String(
//           userRole || ""
//         )
//           .trim()
//           .toLowerCase();

//       if (
//         ![
//           "superadmin",
//           "admin",
//           "auditor",
//         ].includes(
//           answeredByRole
//         )
//       ) {
//         return res.status(401).json({
//           success: false,
//           message:
//             "Authenticated user role is missing or invalid.",
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | VALIDATE IDS
//       |--------------------------------------------------------------------------
//       */

//       if (
//         !auditId ||
//         !questionId ||
//         !validObjectId(
//           auditId
//         ) ||
//         !validObjectId(
//           questionId
//         )
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Valid audit ID and question ID are required.",
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | LOAD AUDIT
//       |--------------------------------------------------------------------------
//       */

//       const audit =
//         await Audit.findById(
//           auditId
//         );

//       if (!audit) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Audit not found.",
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | VERIFY AUDITOR ASSIGNMENT
//       |--------------------------------------------------------------------------
//       */

//       if (
//         !audit.auditor ||
//         audit.auditor.toString() !==
//           userId.toString()
//       ) {
//         return res.status(403).json({
//           success: false,
//           message:
//             "This audit is not assigned to you.",
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | AUDIT STATUS
//       |--------------------------------------------------------------------------
//       |
//       | Responses are allowed only after the auditor has:
//       |
//       | assigned -> accepted -> in_progress
//       |
//       */

//       if (
//         ![
//           "accepted",
//           "in_progress",
//         ].includes(
//           audit.status
//         )
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             `Audit is not open for responses. Current status: ${audit.status}.`,
//           status:
//             audit.status,
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | LOAD QUESTION
//       |--------------------------------------------------------------------------
//       */

//       const question =
//         await AuditQuestion.findById(
//           questionId
//         ).populate(
//           "category",
//           "name"
//         );

//       if (!question) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Question not found.",
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | VERIFY QUESTION BELONGS TO AUDIT
//       |--------------------------------------------------------------------------
//       |
//       | If the audit contains a question snapshot, make sure the
//       | submitted question actually belongs to this audit.
//       |
//       */

//       if (
//         Array.isArray(
//           audit.questions
//         ) &&
//         audit.questions.length > 0
//       ) {
//         const questionExists =
//           audit.questions.some(
//             (item) =>
//               item.questionId?.toString() ===
//               questionId.toString()
//           );

//         if (
//           !questionExists
//         ) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "This question does not belong to the selected audit.",
//           });
//         }
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | EVIDENCE REQUIREMENT
//       |--------------------------------------------------------------------------
//       */

//       const requiresEvidence =
//         Boolean(
//           evidenceRequired
//         ) ||
//         Boolean(
//           question.evidenceRequired
//         );

//       /*
//       |--------------------------------------------------------------------------
//       | NORMALIZE RESULT
//       |--------------------------------------------------------------------------
//       */

//       const normalizedResult =
//         [
//           "pass",
//           "fail",
//           "not_applicable",
//         ].includes(
//           result
//         )
//           ? result
//           : "pending";

//       /*
//       |--------------------------------------------------------------------------
//       | FAILED RESPONSE
//       |--------------------------------------------------------------------------
//       */

//       const isFail =
//         normalizedResult ===
//         "fail";

//       /*
//       |--------------------------------------------------------------------------
//       | SAFE EVIDENCE COUNT
//       |--------------------------------------------------------------------------
//       */

//       const safeEvidenceCount =
//         Math.max(
//           0,
//           Number(
//             evidenceCount || 0
//           )
//         );

//       /*
//       |--------------------------------------------------------------------------
//       | SAFE EVIDENCE ARRAY
//       |--------------------------------------------------------------------------
//       */

//       const safeEvidence =
//         Array.isArray(
//           evidence
//         )
//           ? evidence.filter(
//               Boolean
//             )
//           : [];

//       /*
//       |--------------------------------------------------------------------------
//       | ACTUAL EVIDENCE COUNT
//       |--------------------------------------------------------------------------
//       */

//       const actualEvidenceCount =
//         Math.max(
//           safeEvidenceCount,
//           safeEvidence.length
//         );

//       /*
//       |--------------------------------------------------------------------------
//       | MINIMUM REQUIRED EVIDENCE
//       |--------------------------------------------------------------------------
//       */

//       const minimumEvidence =
//         Math.max(
//           1,
//           Number(
//             question.minimumEvidence ||
//               1
//           )
//         );

//       /*
//       |--------------------------------------------------------------------------
//       | VALIDATE REQUIRED EVIDENCE
//       |--------------------------------------------------------------------------
//       */

//       if (
//         requiresEvidence &&
//         isFail &&
//         actualEvidenceCount <
//           minimumEvidence
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Evidence is required for this failed question.",
//           evidenceRequired:
//             true,
//           evidenceCount:
//             actualEvidenceCount,
//           minimumEvidence,
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | NORMALIZED ANSWER
//       |--------------------------------------------------------------------------
//       |
//       | The frontend may send normalizedAnswer.
//       | If not, calculate it here.
//       |
//       */

//       let safeNormalizedAnswer =
//         "";

//       if (
//         normalizedAnswer !==
//           undefined &&
//         normalizedAnswer !==
//           null &&
//         normalizedAnswer !== ""
//       ) {
//         safeNormalizedAnswer =
//           String(
//             normalizedAnswer
//           )
//             .trim()
//             .toLowerCase();
//       } else if (
//         answer !== undefined &&
//         answer !== null &&
//         answer !== ""
//       ) {
//         if (
//           typeof answer ===
//           "string"
//         ) {
//           safeNormalizedAnswer =
//             answer
//               .trim()
//               .toLowerCase();
//         } else {
//           safeNormalizedAnswer =
//             String(
//               answer
//             )
//               .trim()
//               .toLowerCase();
//         }
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | SAFE SCORE
//       |--------------------------------------------------------------------------
//       */

//       const maxScore =
//         Number(
//           question.maxScore || 0
//         );

//       let safeScore =
//         Number(score);

//       if (
//         !Number.isFinite(
//           safeScore
//         )
//       ) {
//         safeScore = 0;
//       }

//       safeScore =
//         Math.max(
//           0,
//           Math.min(
//             safeScore,
//             maxScore
//           )
//         );

//       /*
//       |--------------------------------------------------------------------------
//       | CORRECTIVE ACTION
//       |--------------------------------------------------------------------------
//       */

//       const requiresCorrectiveAction =
//         Boolean(
//           correctiveActionRequired
//         ) ||
//         Boolean(
//           question.correctiveActionRequired
//         );

//       /*
//       |--------------------------------------------------------------------------
//       | USER NAME
//       |--------------------------------------------------------------------------
//       */

//       const answeredByName =
//         getUserName(user);

//       /*
//       |--------------------------------------------------------------------------
//       | FIND EXISTING RESPONSE
//       |--------------------------------------------------------------------------
//       */

//       let response =
//         await AuditResponse.findOne({
//           audit:
//             audit._id,

//           question:
//             question._id,
//         });

//       /*
//       |--------------------------------------------------------------------------
//       | CREATE NEW RESPONSE
//       |--------------------------------------------------------------------------
//       */

//       if (!response) {
//         response =
//           new AuditResponse({
//             /*
//             |--------------------------------------------------------------------------
//             | RESPONSE NUMBER
//             |--------------------------------------------------------------------------
//             */

//             responseNumber:
//               await generateResponseNumber(),

//             /*
//             |--------------------------------------------------------------------------
//             | AUDIT
//             |--------------------------------------------------------------------------
//             */

//             audit:
//               audit._id,

//             auditNumber:
//               audit.auditNumber,

//             /*
//             |--------------------------------------------------------------------------
//             | RESTAURANT
//             |--------------------------------------------------------------------------
//             */

//             restaurant:
//               audit.restaurant,

//             restaurantName:
//               audit.restaurantName ||
//               "",

//             /*
//             |--------------------------------------------------------------------------
//             | QUESTION
//             |--------------------------------------------------------------------------
//             */

//             question:
//               question._id,

//             questionNumber:
//               question.questionNumber ||
//               "",

//             questionText:
//               question.question ||
//               "",

//             /*
//             |--------------------------------------------------------------------------
//             | CATEGORY
//             |--------------------------------------------------------------------------
//             */

//             category:
//               question.category?._id ||
//               question.category ||
//               null,

//             categoryName:
//               question.categoryName ||
//               question.category?.name ||
//               "",

//             section:
//               question.section ||
//               "",

//             /*
//             |--------------------------------------------------------------------------
//             | ANSWER TYPE
//             |--------------------------------------------------------------------------
//             */

//             answerType:
//               question.type ||
//               "yes_no",

//             /*
//             |--------------------------------------------------------------------------
//             | ANSWER
//             |--------------------------------------------------------------------------
//             */

//             answer,

//             normalizedAnswer:
//               safeNormalizedAnswer,

//             /*
//             |--------------------------------------------------------------------------
//             | COMMENT
//             |--------------------------------------------------------------------------
//             */

//             comment:
//               comment || "",

//             /*
//             |--------------------------------------------------------------------------
//             | SCORE
//             |--------------------------------------------------------------------------
//             */

//             score:
//               safeScore,

//             maxScore,

//             weight:
//               Number(
//                 question.weight || 1
//               ),

//             /*
//             |--------------------------------------------------------------------------
//             | RESULT
//             |--------------------------------------------------------------------------
//             */

//             result:
//               normalizedResult,

//             /*
//             |--------------------------------------------------------------------------
//             | STATUS
//             |--------------------------------------------------------------------------
//             */

//             status:
//               "answered",

//             /*
//             |--------------------------------------------------------------------------
//             | EVIDENCE
//             |--------------------------------------------------------------------------
//             */

//             evidenceRequired:
//               requiresEvidence,

//             evidenceCount:
//               actualEvidenceCount,

//             evidence:
//               safeEvidence,

//             /*
//             |--------------------------------------------------------------------------
//             | CORRECTIVE ACTION
//             |--------------------------------------------------------------------------
//             */

//             correctiveActionRequired:
//               requiresCorrectiveAction,

//             /*
//             |--------------------------------------------------------------------------
//             | ANSWERED BY
//             |--------------------------------------------------------------------------
//             |
//             | THIS FIXES:
//             |
//             | answeredByRole:
//             | Path `answeredByRole` is required
//             |
//             */

//             answeredBy:
//               userId,

//             answeredByName:
//               answeredByName,

//             answeredByRole:
//               answeredByRole,

//             /*
//             |--------------------------------------------------------------------------
//             | QUESTION SNAPSHOT
//             |--------------------------------------------------------------------------
//             */

//             questionSnapshot:
//               question.toObject(),

//             /*
//             |--------------------------------------------------------------------------
//             | METADATA
//             |--------------------------------------------------------------------------
//             */

//             metadata: {
//               source:
//                 "audit_response",

//               submittedFrom:
//                 "auditor_panel",
//             },
//           });
//       } else {
//         /*
//         |--------------------------------------------------------------------------
//         | UPDATE EXISTING RESPONSE
//         |--------------------------------------------------------------------------
//         */

//         response.answer =
//           answer;

//         response.normalizedAnswer =
//           safeNormalizedAnswer;

//         response.comment =
//           comment || "";

//         response.score =
//           safeScore;

//         response.maxScore =
//           maxScore;

//         response.weight =
//           Number(
//             question.weight || 1
//           );

//         response.result =
//           normalizedResult;

//         response.status =
//           "answered";

//         /*
//         |--------------------------------------------------------------------------
//         | EVIDENCE
//         |--------------------------------------------------------------------------
//         */

//         response.evidenceRequired =
//           requiresEvidence;

//         response.evidenceCount =
//           actualEvidenceCount;

//         response.evidence =
//           safeEvidence;

//         /*
//         |--------------------------------------------------------------------------
//         | CORRECTIVE ACTION
//         |--------------------------------------------------------------------------
//         */

//         response.correctiveActionRequired =
//           requiresCorrectiveAction;

//         /*
//         |--------------------------------------------------------------------------
//         | ANSWERED BY
//         |--------------------------------------------------------------------------
//         |
//         | IMPORTANT:
//         | Set all three fields even when
//         | updating an existing response.
//         |
//         */

//         response.answeredBy =
//           userId;

//         response.answeredByName =
//           answeredByName;

//         response.answeredByRole =
//           answeredByRole;

//         /*
//         |--------------------------------------------------------------------------
//         | QUESTION SNAPSHOT
//         |--------------------------------------------------------------------------
//         */

//         response.questionSnapshot =
//           question.toObject();

//         /*
//         |--------------------------------------------------------------------------
//         | METADATA
//         |--------------------------------------------------------------------------
//         */

//         response.metadata = {
//           ...(response.metadata &&
//           typeof response.metadata ===
//             "object"
//             ? response.metadata
//             : {}),

//           source:
//             "audit_response",

//           submittedFrom:
//             "auditor_panel",
//         };
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | SAVE RESPONSE
//       |--------------------------------------------------------------------------
//       */

//       await response.save();

//       /*
//       |--------------------------------------------------------------------------
//       | UPDATE AUDIT QUESTION SNAPSHOT
//       |--------------------------------------------------------------------------
//       */

//       if (
//         !Array.isArray(
//           audit.questions
//         )
//       ) {
//         audit.questions =
//           [];
//       }

//       const snapshotIndex =
//         audit.questions.findIndex(
//           (item) =>
//             item.questionId?.toString() ===
//             questionId.toString()
//         );

//       /*
//       |--------------------------------------------------------------------------
//       | QUESTION STATUS
//       |--------------------------------------------------------------------------
//       */

//       const questionStatus =
//         normalizedResult ===
//         "pass"
//           ? "passed"
//           : normalizedResult ===
//             "fail"
//           ? "failed"
//           : normalizedResult ===
//             "not_applicable"
//           ? "not_applicable"
//           : "pending";

//       /*
//       |--------------------------------------------------------------------------
//       | UPDATE EXISTING QUESTION SNAPSHOT
//       |--------------------------------------------------------------------------
//       */

//       if (
//         snapshotIndex >=
//         0
//       ) {
//         const snapshot =
//           audit.questions[
//             snapshotIndex
//           ];

//         snapshot.answer =
//           answer;

//         snapshot.comment =
//           comment || "";

//         snapshot.score =
//           safeScore;

//         snapshot.status =
//           questionStatus;

//         snapshot.answeredAt =
//           new Date();

//         /*
//         |--------------------------------------------------------------------------
//         | EVIDENCE INFORMATION
//         |--------------------------------------------------------------------------
//         */

//         snapshot.evidenceRequired =
//           requiresEvidence;

//         snapshot.evidenceCount =
//           actualEvidenceCount;

//         snapshot.evidence =
//           safeEvidence;

//         /*
//         |--------------------------------------------------------------------------
//         | CORRECTIVE ACTION
//         |--------------------------------------------------------------------------
//         */

//         snapshot.correctiveActionRequired =
//           requiresCorrectiveAction;
//       } else {
//         /*
//         |--------------------------------------------------------------------------
//         | ADD NEW QUESTION SNAPSHOT
//         |--------------------------------------------------------------------------
//         */

//         audit.questions.push({
//           questionId:
//             question._id,

//           question:
//             question.question,

//           questionNumber:
//             question.questionNumber ||
//             "",

//           category:
//             question.categoryName ||
//             question.category?.name ||
//             "",

//           section:
//             question.section ||
//             "",

//           type:
//             question.type ||
//             "yes_no",

//           required:
//             Boolean(
//               question.required
//             ),

//           answer,

//           comment:
//             comment || "",

//           score:
//             safeScore,

//           maxScore,

//           status:
//             questionStatus,

//           evidenceRequired:
//             requiresEvidence,

//           evidenceCount:
//             actualEvidenceCount,

//           evidence:
//             safeEvidence,

//           correctiveActionRequired:
//             requiresCorrectiveAction,

//           answeredAt:
//             new Date(),
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | RECALCULATE AUDIT
//       |--------------------------------------------------------------------------
//       */

//       await recalculateAudit(
//         audit
//       );

//       /*
//       |--------------------------------------------------------------------------
//       | AUDIT IS NOW IN PROGRESS
//       |--------------------------------------------------------------------------
//       */

//       audit.status =
//         "in_progress";

//       /*
//       |--------------------------------------------------------------------------
//       | SAVE AUDIT
//       |--------------------------------------------------------------------------
//       */

//       await audit.save();

//       /*
//       |--------------------------------------------------------------------------
//       | COMPLETION PERCENTAGE
//       |--------------------------------------------------------------------------
//       */

//       const totalQuestions =
//         Number(
//           audit.totalQuestions ||
//             0
//         );

//       const answeredQuestions =
//         Number(
//           audit.answeredQuestions ||
//             0
//         );

//       const completionPercentage =
//         totalQuestions > 0
//           ? Math.round(
//               (answeredQuestions /
//                 totalQuestions) *
//                 100
//             )
//           : 0;

//       /*
//       |--------------------------------------------------------------------------
//       | UPDATE ASSIGNMENT
//       |--------------------------------------------------------------------------
//       */

//       await AuditAssignment.findOneAndUpdate(
//         {
//           audit:
//             audit._id,

//           auditor:
//             userId,
//         },
//         {
//           $set: {
//             status:
//               "in_progress",

//             completionPercentage,
//           },
//         }
//       );

//       /*
//       |--------------------------------------------------------------------------
//       | ACTIVITY LOG
//       |--------------------------------------------------------------------------
//       */

//       await createActivityLog({
//         req,

//         action:
//           "submit_audit_response",

//         description:
//           `Response submitted for question ${
//             question.questionNumber ||
//             question._id
//           } in audit ${
//             audit.auditNumber
//           }.`,

//         targetType:
//           "AuditResponse",

//         targetId:
//           response._id,

//         targetName:
//           response.responseNumber,

//         newValues: {
//           auditId:
//             audit._id,

//           questionId:
//             question._id,

//           answer,

//           normalizedAnswer:
//             safeNormalizedAnswer,

//           result:
//             normalizedResult,

//           score:
//             safeScore,

//           evidenceRequired:
//             requiresEvidence,

//           evidenceCount:
//             actualEvidenceCount,

//           answeredBy:
//             userId,

//           answeredByRole:
//             answeredByRole,
//         },
//       });

//       /*
//       |--------------------------------------------------------------------------
//       | RESPONSE
//       |--------------------------------------------------------------------------
//       */

//       return res.status(200).json({
//         success: true,

//         message:
//           "Audit response saved successfully.",

//         response,

//         audit: {
//           id:
//             audit._id,

//           status:
//             audit.status,

//           answeredQuestions:
//             audit.answeredQuestions,

//           totalQuestions:
//             audit.totalQuestions,

//           completionPercentage,

//           passedQuestions:
//             audit.passedQuestions,

//           failedQuestions:
//             audit.failedQuestions,

//           notApplicableQuestions:
//             audit.notApplicableQuestions,

//           totalScore:
//             audit.totalScore,

//           maximumScore:
//             audit.maximumScore,

//           percentage:
//             audit.percentage,
//         },
//       });
//     } catch (error) {
//       /*
//       |--------------------------------------------------------------------------
//       | ERROR HANDLING
//       |--------------------------------------------------------------------------
//       */

//       console.error(
//         "Submit response error:",
//         error
//       );

//       /*
//       |--------------------------------------------------------------------------
//       | MONGOOSE VALIDATION ERROR
//       |--------------------------------------------------------------------------
//       */

//       if (
//         error?.name ===
//         "ValidationError"
//       ) {
//         const errors =
//           Object.values(
//             error.errors || {}
//           ).map(
//             (item) => ({
//               field:
//                 item.path,

//               message:
//                 item.message,

//               value:
//                 item.value,
//             })
//           );

//         console.error(
//           "AuditResponse validation details:",
//           errors
//         );

//         return res.status(400).json({
//           success: false,

//           message:
//             "Audit response validation failed.",

//           errors,
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | DUPLICATE RESPONSE NUMBER
//       |--------------------------------------------------------------------------
//       */

//       if (
//         error?.code ===
//         11000
//       ) {
//         return res.status(400).json({
//           success: false,

//           message:
//             "Duplicate audit response number.",

//           duplicateFields:
//             error.keyValue ||
//             {},
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | SERVER ERROR
//       |--------------------------------------------------------------------------
//       */

//       return res.status(500).json({
//         success: false,

//         message:
//           "Failed to save audit response.",

//         error:
//           process.env.NODE_ENV ===
//           "development"
//             ? error.message
//             : undefined,
//       });
//     }
//   };

// // ============================================================
// // GET RESPONSES
// // ============================================================

// export const getAuditResponses =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       if (!userId) {
//         return res.status(401).json(
//           {
//             success: false,
//             message:
//               "Authentication required.",
//           }
//         );
//       }

//       const audit =
//         await Audit.findById(
//           id
//         ).select(
//           "auditor createdBy"
//         );

//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message:
//               "Audit not found.",
//           }
//         );
//       }

//       if (
//         getUserRole(user) ===
//           "auditor" &&
//         audit.auditor?.toString() !==
//           userId.toString()
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "You are not authorized to view these responses.",
//           }
//         );
//       }

//       const responses =
//         await AuditResponse.find(
//           {
//             audit:
//               audit._id,
//           }
//         )
//           .populate(
//             "question",
//             "questionNumber question type options"
//           )
//           .populate(
//             "category",
//             "name"
//           )
//           .populate(
//             "evidence",
//             "evidenceNumber title type fileUrl status"
//           )
//           .sort({
//             createdAt: 1,
//           });

//       return res.status(200).json(
//         {
//           success: true,

//           responses,

//           data:
//             responses,
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Get responses error:",
//         error
//       );

//       return res.status(500).json(
//         {
//           success: false,
//           message:
//             "Failed to fetch audit responses.",
//           error:
//             error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // SUBMIT AUDIT
// // ============================================================

// export const submitAudit = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const user = getAuthUser(req);
//     const userId = getAuthUserId(req);

//     if (!userId || getUserRole(user) !== "auditor") {
//       return res.status(403).json({
//         success: false,
//         message: "Only auditors can submit audits.",
//       });
//     }

//     if (!mongoose.Types.ObjectId.isValid(id)) {
//       return res.status(400).json({ success: false, message: "Invalid audit ID." });
//     }

//     const audit = await Audit.findById(id);
//     if (!audit) {
//       return res.status(404).json({ success: false, message: "Audit not found." });
//     }

//     if (String(audit.auditor || "") !== String(userId)) {
//       return res.status(403).json({
//         success: false,
//         message: "This audit is not assigned to you.",
//       });
//     }

//     if (audit.status !== "in_progress") {
//       return res.status(400).json({
//         success: false,
//         message: "Only an in-progress audit can be submitted.",
//         currentStatus: audit.status,
//       });
//     }

//     const snapshotQuestions = Array.isArray(audit.questions) ? audit.questions : [];
//     if (!snapshotQuestions.length) {
//       return res.status(400).json({
//         success: false,
//         message: "This audit has no checklist questions and cannot be submitted.",
//       });
//     }

//     // Fetch persisted responses. Submission never trusts client-supplied score/result values.
//     const responses = await AuditResponse.find({ audit: audit._id });
//     const responseByQuestionId = new Map();
//     for (const response of responses) {
//       const qid = response.question ? String(response.question) : "";
//       if (qid) responseByQuestionId.set(qid, response);
//     }

//     const unanswered = [];
//     const evidenceIssues = [];
//     const responseUpdates = [];
//     let passed = 0;
//     let failed = 0;
//     let notApplicable = 0;
//     let totalScore = 0;
//     let maximumScore = 0;
//     let answeredCount = 0;

//     const isAnswered = (answer) => {
//       if (answer === undefined || answer === null) return false;
//       if (typeof answer === "string") return answer.trim().length > 0;
//       if (Array.isArray(answer)) return answer.length > 0;
//       if (typeof answer === "object") return Object.keys(answer).length > 0;
//       return true; // Includes numeric zero and boolean false as valid answers.
//     };

//     for (const snapshotQuestion of snapshotQuestions) {
//       const questionId = snapshotQuestion.questionId
//         ? String(snapshotQuestion.questionId)
//         : "";
//       const response = questionId ? responseByQuestionId.get(questionId) : null;
//       const answer = response?.answer;
//       const answerExists = Boolean(response && isAnswered(answer));

//       // BizzCheck submission requires every checklist item to have a recorded answer.
//       if (!answerExists) {
//         unanswered.push({
//           questionId: questionId || null,
//           question: snapshotQuestion.question || snapshotQuestion.questionText || "Untitled question",
//           required: Boolean(snapshotQuestion.required),
//         });
//         continue;
//       }
//       answeredCount += 1;

//       let masterQuestion = null;
//       if (questionId && mongoose.Types.ObjectId.isValid(questionId)) {
//         masterQuestion = await AuditQuestion.findById(questionId).lean();
//       }

//       const answerText = Array.isArray(answer)
//         ? answer.map((item) => String(item)).join(", ")
//         : typeof answer === "object"
//           ? JSON.stringify(answer)
//           : String(answer).trim();
//       const normalized = answerText.toLowerCase().trim();
//       const notApplicableAnswer = ["n/a", "na", "not applicable", "not_applicable"].includes(normalized);

//       // Derive pass/fail from the question configuration when possible.
//       let result = notApplicableAnswer ? "not_applicable" : "pending";
//       let score = 0;
//       const scoringEnabled = masterQuestion?.scoringEnabled !== false;
//       const maxScore = Math.max(0, Number(masterQuestion?.maxScore ?? response.maxScore ?? snapshotQuestion.maxScore ?? 0));
//       const options = Array.isArray(masterQuestion?.options) ? masterQuestion.options : [];
//       const matchedOption = options.find((option) => {
//         const value = String(option.value ?? option.label ?? "").trim().toLowerCase();
//         return value && (Array.isArray(answer)
//           ? answer.some((item) => String(item).trim().toLowerCase() === value)
//           : normalized === value);
//       });

//       if (result !== "not_applicable") {
//         const passingAnswer = masterQuestion?.passingAnswer;
//         const failingAnswer = masterQuestion?.failingAnswer;
//         const passing = passingAnswer !== undefined && passingAnswer !== null && String(passingAnswer).trim() !== ""
//           ? normalized === String(passingAnswer).trim().toLowerCase()
//           : matchedOption?.isPassing === true;
//         const failing = failingAnswer !== undefined && failingAnswer !== null && String(failingAnswer).trim() !== ""
//           ? normalized === String(failingAnswer).trim().toLowerCase()
//           : matchedOption?.isPassing === false;

//         if (passing) result = "pass";
//         else if (failing) result = "fail";
//         else if (matchedOption) result = matchedOption.isPassing === false ? "fail" : "pass";
//         else if (["yes", "pass", "passed", "compliant", "true"].includes(normalized)) result = "pass";
//         else if (["no", "fail", "failed", "non-compliant", "non_compliant", "false"].includes(normalized)) result = "fail";
//         else if (response.result === "pass" || response.result === "fail") result = response.result;
//         else result = "pass"; // Non-binary responses are answered; the saved response is retained for review.

//         if (scoringEnabled) {
//           if (matchedOption && Number.isFinite(Number(matchedOption.score))) {
//             score = Math.max(0, Math.min(maxScore, Number(matchedOption.score)));
//           } else if (result === "pass") {
//             score = maxScore;
//           }
//           maximumScore += maxScore;
//           totalScore += score;
//         }
//       }

//       if (result === "pass") passed += 1;
//       if (result === "fail") failed += 1;
//       if (result === "not_applicable") notApplicable += 1;

//       // Validate evidence against database records belonging to this audit, restaurant and question.
//       const evidenceRequiredOn = masterQuestion?.evidenceRequiredOn || "no";
//       const requiresEvidence = masterQuestion?.evidenceRequired === true || evidenceRequiredOn === "always" ||
//         (evidenceRequiredOn === "fail" && result === "fail") ||
//         (evidenceRequiredOn === "pass" && result === "pass");
//       if (requiresEvidence) {
//         const evidenceRecords = await AuditEvidence.find({
//           audit: audit._id,
//           question: questionId,
//           status: { $nin: ["deleted", "rejected"] },
//         }).select("_id").lean();
//         const minimumEvidence = Math.max(1, Number(masterQuestion?.minimumEvidence || 1));
//         if (evidenceRecords.length < minimumEvidence) {
//           evidenceIssues.push({
//             questionId,
//             question: snapshotQuestion.question || response.questionText || "Untitled question",
//             evidenceCount: evidenceRecords.length,
//             minimumEvidence,
//           });
//         }
//       }

//       // Save server-calculated result and score to response. Do not overwrite auditor comments/answer.
//       response.result = result;
//       response.score = score;
//       response.maxScore = maxScore;
//       if (response.status === "pending") response.status = "answered";
//       responseUpdates.push(response.save());

//       // Keep the audit's embedded snapshot consistent with persisted responses.
//       snapshotQuestion.answer = answer;
//       snapshotQuestion.score = score;
//       snapshotQuestion.maxScore = maxScore;
//       snapshotQuestion.status = result === "pass" ? "passed" : result === "fail" ? "failed" : result === "not_applicable" ? "not_applicable" : "pending";
//       snapshotQuestion.answeredAt = response.answeredAt || new Date();
//     }

//     if (unanswered.length) {
//       return res.status(400).json({
//         success: false,
//         message: "Please answer every audit checklist question before submitting.",
//         unansweredQuestions: unanswered,
//       });
//     }

//     if (evidenceIssues.length) {
//       return res.status(400).json({
//         success: false,
//         message: "Required evidence is missing for one or more audit questions.",
//         evidenceIssues,
//       });
//     }

//     await Promise.all(responseUpdates);

//     const submittedActions = Array.isArray(req.body?.correctiveActions)
//       ? req.body.correctiveActions
//       : [];
//     audit.correctiveActions = submittedActions
//       .filter((action) => action && String(action.description || "").trim())
//       .map((action, index) => ({
//         title: `Action ${index + 1}`,
//         description: String(action.description || "").trim(),
//         priority: "medium",
//         assignedToName: String(action.responsiblePerson || "").trim(),
//         dueDate: action.deadline ? new Date(action.deadline) : null,
//         status: action.completedDate ? "resolved" : "open",
//         resolution: action.completedDate ? "Completed" : "",
//         resolvedAt: action.completedDate ? new Date(action.completedDate) : null,
//       }));

//     audit.status = "submitted";
//     audit.submittedAt = new Date();
//     audit.totalQuestions = snapshotQuestions.length;
//     audit.answeredQuestions = answeredCount;
//     audit.passedQuestions = passed;
//     audit.failedQuestions = failed;
//     audit.notApplicableQuestions = notApplicable;
//     audit.totalScore = totalScore;
//     audit.maximumScore = maximumScore;
//     audit.percentage = maximumScore > 0 ? Number(((totalScore / maximumScore) * 100).toFixed(2)) : 0;
//     audit.progress = 100;
//     await audit.save();

//     const assignment = await AuditAssignment.findOne({ audit: audit._id, auditor: userId });
//     if (assignment) {
//       assignment.status = "submitted";
//       assignment.submittedAt = new Date();
//       assignment.completionPercentage = 100;
//       await assignment.save();
//     }

//     await createNotification({
//       recipient: audit.createdBy,
//       type: "audit_submitted",
//       category: "audit",
//       priority: "high",
//       title: "Audit Submitted for Review",
//       message: `Audit ${audit.auditNumber} has been submitted by ${getUserName(user)}.`,
//       actionUrl: `/admin/audits/${audit._id}`,
//       actionLabel: "Review Audit",
//       relatedType: "Audit",
//       relatedId: audit._id,
//       relatedName: audit.auditNumber,
//       createdBy: userId,
//     });

//     await createActivityLog({
//       req,
//       action: "submit_audit",
//       description: `Audit ${audit.auditNumber} submitted for review.`,
//       targetId: audit._id,
//       targetName: audit.auditNumber,
//     });

//     const populated = await populateAudit(Audit.findById(audit._id));
//     return res.status(200).json({
//       success: true,
//       message: "Audit submitted for review successfully.",
//       audit: populated,
//       data: populated,
//       report: { status: "not_generated", message: "Generate the PDF using the configured report service/endpoint." },
//       email: { status: "not_sent", message: "Email delivery is not triggered by this controller unless an email service is configured." },
//     });
//   } catch (error) {
//     console.error("Submit audit error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Failed to submit audit.",
//       error: process.env.NODE_ENV === "production" ? undefined : error.message,
//     });
//   }
// };

// // ============================================================
// // REVIEW AUDIT
// // ============================================================

// export const reviewAudit =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       const {
//         decision,
//         reviewNotes,
//       } = req.body;

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       const role =
//         getUserRole(user);

//       if (
//         !userId ||
//         !isAdminRole(role)
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "Only admin or superadmin can review audits.",
//           }
//         );
//       }

//       if (
//         ![
//           "approved",
//           "rejected",
//         ].includes(
//           decision
//         )
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               "Decision must be approved or rejected.",
//           }
//         );
//       }

//       const audit =
//         await Audit.findById(id);

//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message:
//               "Audit not found.",
//           }
//         );
//       }

//       if (
//         ![
//           "submitted",
//           "under_review",
//         ].includes(
//           audit.status
//         )
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               "Only submitted audits can be reviewed.",
//           }
//         );
//       }

//       audit.status =
//         decision;

//       audit.reviewNotes =
//         reviewNotes || "";

//       audit.reviewedBy =
//         userId;

//       audit.reviewedAt =
//         new Date();

//       if (
//         decision ===
//         "rejected"
//       ) {
//         audit.rejectionReason =
//           reviewNotes ||
//           "Audit rejected during review.";
//       }

//       await recalculateAudit(
//         audit
//       );

//       await audit.save();

//       await AuditAssignment.findOneAndUpdate(
//         {
//           audit:
//             audit._id,
//         },
//         {
//           status:
//             decision ===
//             "approved"
//               ? "completed"
//               : "submitted",

//           ...(decision ===
//           "approved"
//             ? {
//                 completedAt:
//                   new Date(),

//                 completionPercentage:
//                   100,
//               }
//             : {}),
//         }
//       );

//       const restaurant =
//         await Restaurant.findById(
//           audit.restaurant
//         );

//       if (restaurant) {
//         if (
//           decision ===
//           "approved"
//         ) {
//           restaurant.auditStatus =
//             "completed";

//           restaurant.status =
//             "certified";

//           restaurant.completedAudits =
//             Number(
//               restaurant.completedAudits ||
//                 0
//             ) + 1;
//         } else {
//           restaurant.auditStatus =
//             "pending";
//         }

//         await restaurant.save();
//       }

//       if (
//         audit.auditor
//       ) {
//         await createNotification({
//           recipient:
//             audit.auditor,

//           type:
//             decision ===
//             "approved"
//               ? "audit_approved"
//               : "audit_rejected",

//           category:
//             "audit",

//           priority:
//             decision ===
//             "approved"
//               ? "normal"
//               : "high",

//           title:
//             decision ===
//             "approved"
//               ? "Audit Approved"
//               : "Audit Requires Revision",

//           message:
//             decision ===
//             "approved"
//               ? `Audit ${audit.auditNumber} has been approved.`
//               : `Audit ${audit.auditNumber} was rejected during review.`,

//           actionUrl:
//             `/auditor/audits/${audit._id}`,

//           actionLabel:
//             "View Audit",

//           relatedType:
//             "Audit",

//           relatedId:
//             audit._id,

//           relatedName:
//             audit.auditNumber,

//           createdBy:
//             userId,
//         });
//       }

//       await createActivityLog({
//         req,

//         action:
//           "review_audit",

//         description:
//           `Audit ${audit.auditNumber} was ${decision}.`,

//         targetId:
//           audit._id,

//         targetName:
//           audit.auditNumber,

//         newValues: {
//           decision,

//           reviewNotes,
//         },
//       });

//       const populated =
//         await populateAudit(
//           Audit.findById(
//             audit._id
//           )
//         );

//       return res.status(200).json(
//         {
//           success: true,

//           message:
//             `Audit ${decision} successfully.`,

//           audit:
//             populated,

//           data:
//             populated,
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Review audit error:",
//         error
//       );

//       return res.status(500).json(
//         {
//           success: false,

//           message:
//             "Failed to review audit.",

//           error:
//             error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // APPROVE AUDIT
// // ============================================================

// export const approveAudit =
//   async (req, res) => {
//     req.body.decision =
//       "approved";

//     return reviewAudit(
//       req,
//       res
//     );
//   };

// // ============================================================
// // REJECT AUDIT
// // ============================================================

// export const rejectAudit =
//   async (req, res) => {
//     req.body.decision =
//       "rejected";

//     return reviewAudit(
//       req,
//       res
//     );
//   };

// // ============================================================
// // GENERATE REPORT
// // ============================================================

// export const generateAuditReport =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       const role =
//         getUserRole(user);

//       if (
//         !userId ||
//         !isAdminRole(role)
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "Only admin or superadmin can generate reports.",
//           }
//         );
//       }

//       const audit =
//         await Audit.findById(id);

//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message:
//               "Audit not found.",
//           }
//         );
//       }

//       await recalculateAudit(
//         audit
//       );

//       const restaurant =
//         await Restaurant.findById(
//           audit.restaurant
//         );

//       const responses =
//         await AuditResponse.find(
//           {
//             audit:
//               audit._id,
//           }
//         );

//       const findings =
//         responses
//           .filter(
//             (response) =>
//               response.result ===
//               "fail"
//           )
//           .map(
//             (
//               response,
//               index
//             ) => ({
//               findingNumber:
//                 index + 1,

//               question:
//                 response.question,

//               questionNumber:
//                 response.questionNumber,

//               category:
//                 response.category,

//               categoryName:
//                 response.categoryName,

//               title:
//                 response.questionText,

//               description:
//                 response.comment ||
//                 "",

//               type:
//                 "non_conformity",

//               severity:
//                 "medium",

//               status:
//                 "open",

//               evidence:
//                 response.evidence ||
//                 [],

//               correctiveAction:
//                 response.correctiveAction ||
//                 "",
//             })
//           );

//       const correctiveActions =
//         await CorrectiveAction.find(
//           {
//             audit:
//               audit._id,
//           }
//         ).sort({
//           createdAt: 1,
//         });

//       const evidence =
//         await AuditEvidence.find(
//           {
//             audit:
//               audit._id,
//           }
//         ).select(
//           "_id evidenceNumber title type fileUrl status"
//         );

//       const reportNumber =
//         `RPT-${new Date().getFullYear()}-${Date.now()}`;

//       const report =
//         await Report.create({
//           reportNumber,

//           reportTitle:
//             "Restaurant Audit Report",

//           reportType:
//             "audit",

//           version:
//             1,

//           isLatestVersion:
//             true,

//           audit:
//             audit._id,

//           auditNumber:
//             audit.auditNumber,

//           auditType:
//             audit.auditType,

//           restaurant:
//             audit.restaurant,

//           restaurantName:
//             audit.restaurantName,

//           restaurantAddress:
//             restaurant?.address
//               ?.fullAddress ||
//             "",

//           restaurantPhone:
//             restaurant?.phone ||
//             "",

//           restaurantEmail:
//             restaurant?.email ||
//             "",

//           category:
//             audit.category,

//           categoryName:
//             audit.categoryName,

//           auditor:
//             audit.auditor,

//           auditorName:
//             audit.auditorName,

//           auditorEmail:
//             audit.auditorEmail,

//           createdBy:
//             userId,

//           createdByName:
//             getUserName(user),

//           createdByRole:
//             role,

//           scheduledDate:
//             audit.scheduledDate,

//           auditStartDate:
//             audit.startedAt,

//           auditEndDate:
//             audit.completedAt ||
//             audit.submittedAt,

//           reportGeneratedAt:
//             new Date(),

//           status:
//             "generated",

//           result:
//             audit.result,

//           resultSummary:
//             audit.resultNotes ||
//             "",

//           scoring: {
//             totalQuestions:
//               audit.totalQuestions,

//             answeredQuestions:
//               audit.answeredQuestions,

//             passedQuestions:
//               audit.passedQuestions,

//             failedQuestions:
//               audit.failedQuestions,

//             notApplicableQuestions:
//               audit.notApplicableQuestions,

//             totalScore:
//               audit.totalScore,

//             maximumScore:
//               audit.maximumScore,

//             percentage:
//               audit.percentage,

//             passingPercentage:
//               70,
//           },

//           findings,

//           correctiveActions:
//             correctiveActions.map(
//               (action) => ({
//                 action:
//                   action._id,

//                 actionNumber:
//                   action.actionNumber,

//                 title:
//                   action.title,

//                 priority:
//                   action.priority,

//                 status:
//                   action.status,

//                 dueDate:
//                   action.dueDate,

//                 assignedTo:
//                   action.assignedTo,

//                 assignedToName:
//                   action.assignedToName,
//               })
//             ),

//           evidenceSummary: {
//             totalEvidence:
//               evidence.length,

//             images:
//               evidence.filter(
//                 (item) =>
//                   item.type ===
//                   "image"
//               ).length,

//             videos:
//               evidence.filter(
//                 (item) =>
//                   item.type ===
//                   "video"
//               ).length,

//             documents:
//               evidence.filter(
//                 (item) =>
//                   [
//                     "document",
//                     "pdf",
//                   ].includes(
//                     item.type
//                   )
//               ).length,

//             other:
//               evidence.filter(
//                 (item) =>
//                   ![
//                     "image",
//                     "video",
//                     "document",
//                     "pdf",
//                   ].includes(
//                     item.type
//                   )
//               ).length,

//             verified:
//               evidence.filter(
//                 (item) =>
//                   item.status ===
//                   "verified"
//               ).length,

//             rejected:
//               evidence.filter(
//                 (item) =>
//                   item.status ===
//                   "rejected"
//               ).length,
//           },

//           evidence:
//             evidence.map(
//               (item) =>
//                 item._id
//             ),

//           executiveSummary:
//             audit.resultNotes ||
//             `Audit completed with a score of ${audit.percentage}%.`,

//           keyIssues:
//             findings.map(
//               (finding) =>
//                 finding.title
//             ),

//           keyRecommendations:
//             correctiveActions.map(
//               (action) =>
//                 action.proposedSolution ||
//                 action.actionRequired ||
//                 ""
//             ),

//           published:
//             false,

//           clientVisible:
//             false,
//         });

//       audit.report = {
//         generated:
//           true,

//         generatedAt:
//           new Date(),

//         fileUrl:
//           report.pdf?.fileUrl ||
//           "",

//         publicId:
//           report.pdf?.publicId ||
//           "",
//       };

//       await audit.save();

//       await createActivityLog({
//         req,

//         action:
//           "generate_audit_report",

//         description:
//           `Report ${report.reportNumber} generated for audit ${audit.auditNumber}.`,

//         targetType:
//           "Report",

//         targetId:
//           report._id,

//         targetName:
//           report.reportNumber,
//       });

//       return res.status(201).json(
//         {
//           success: true,

//           message:
//             "Audit report generated successfully.",

//           report,

//           data:
//             report,
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Generate report error:",
//         error
//       );

//       return res.status(500).json(
//         {
//           success: false,

//           message:
//             "Failed to generate audit report.",

//           error:
//             error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // GENERATE CERTIFICATE
// // ============================================================

// export const generateCertificate =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       const role =
//         getUserRole(user);

//       if (
//         !userId ||
//         !isAdminRole(role)
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "Only admin or superadmin can generate certificates.",
//           }
//         );
//       }

//       const audit =
//         await Audit.findById(id);

//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message:
//               "Audit not found.",
//           }
//         );
//       }

//       if (
//         ![
//           "approved",
//           "completed",
//         ].includes(
//           audit.status
//         )
//       ) {
//         return res.status(400).json(
//           {
//             success: false,

//             message:
//               "Audit must be approved or completed before certificate generation.",
//           }
//         );
//       }

//       await recalculateAudit(
//         audit
//       );

//       const restaurant =
//         await Restaurant.findById(
//           audit.restaurant
//         );

//       const certificateNumber =
//         `CERT-${new Date().getFullYear()}-${Date.now()}`;

//       const verificationCode =
//         `BC-${Math.random()
//           .toString(36)
//           .substring(
//             2,
//             10
//           )
//           .toUpperCase()}`;

//       const validFrom =
//         new Date();

//       const validUntil =
//         new Date(
//           validFrom
//         );

//       validUntil.setMonth(
//         validUntil.getMonth() +
//           12
//       );

//       const certificate =
//         await Certificate.create(
//           {
//             certificateNumber,

//             audit:
//               audit._id,

//             auditNumber:
//               audit.auditNumber,

//             restaurant:
//               audit.restaurant,

//             restaurantName:
//               audit.restaurantName,

//             restaurantAddress:
//               restaurant?.address
//                 ?.fullAddress ||
//               "",

//             category:
//               audit.category,

//             categoryName:
//               audit.categoryName,

//             title:
//               "Restaurant Audit Certificate",

//             subtitle:
//               "Audit. Assure. Grow.",

//             statement:
//               "This certificate confirms that the restaurant has completed a BizzCheck restaurant audit.",

//             result:
//               audit.result,

//             score:
//               audit.totalScore,

//             maxScore:
//               audit.maximumScore,

//             percentage:
//               audit.percentage,

//             issuedAt:
//               new Date(),

//             validFrom,

//             validUntil,

//             validityPeriodMonths:
//               12,

//             status:
//               "generated",

//             verificationCode,

//             generatedBy:
//               userId,

//             generatedByName:
//               getUserName(user),

//             signatures: {
//               auditor: {
//                 name:
//                   audit.auditorName ||
//                   "",

//                 user:
//                   audit.auditor ||
//                   null,
//               },

//               organization: {
//                 name:
//                   "BizzCheck",
//               },
//             },
//           }
//         );

//       audit.certificate = {
//         generated:
//           true,

//         certificateNumber,

//         generatedAt:
//           new Date(),

//         issuedAt:
//           new Date(),

//         validUntil,

//         fileUrl:
//           "",

//         publicId:
//           "",
//       };

//       await audit.save();

//       if (restaurant) {
//         restaurant.certification = {
//           status:
//             "active",

//           certificate:
//             certificate._id,

//           certificateNumber,

//           issuedAt:
//             new Date(),

//           validUntil,
//         };

//         restaurant.status =
//           "certified";

//         restaurant.auditStatus =
//           "completed";

//         restaurant.lastAuditDate =
//           new Date();

//         await restaurant.save();
//       }

//       if (
//         audit.auditor
//       ) {
//         await createNotification({
//           recipient:
//             audit.auditor,

//           type:
//             "certificate_generated",

//           category:
//             "certificate",

//           title:
//             "Certificate Generated",

//           message:
//             `Certificate ${certificateNumber} has been generated for audit ${audit.auditNumber}.`,

//           actionUrl:
//             `/auditor/audits/${audit._id}`,

//           actionLabel:
//             "View Certificate",

//           relatedType:
//             "Certificate",

//           relatedId:
//             certificate._id,

//           relatedName:
//             certificateNumber,

//           createdBy:
//             userId,
//         });
//       }

//       await createActivityLog({
//         req,

//         action:
//           "generate_certificate",

//         description:
//           `Certificate ${certificateNumber} generated for audit ${audit.auditNumber}.`,

//         targetType:
//           "Certificate",

//         targetId:
//           certificate._id,

//         targetName:
//           certificateNumber,
//       });

//       return res.status(201).json(
//         {
//           success: true,

//           message:
//             "Certificate generated successfully.",

//           certificate,

//           data:
//             certificate,
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Generate certificate error:",
//         error
//       );

//       return res.status(500).json(
//         {
//           success: false,

//           message:
//             "Failed to generate certificate.",

//           error:
//             error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // CANCEL AUDIT
// // ============================================================

// export const cancelAudit =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       const {
//         cancellationReason,
//       } = req.body;

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       const role =
//         getUserRole(user);

//       if (
//         !userId ||
//         !isAdminRole(role)
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "Only admin or superadmin can cancel audits.",
//           }
//         );
//       }

//       if (
//         !cancellationReason?.trim()
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               "Cancellation reason is required.",
//           }
//         );
//       }

//       const audit =
//         await Audit.findById(id);

//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message:
//               "Audit not found.",
//           }
//         );
//       }

//       if (
//         [
//           "completed",
//           "cancelled",
//         ].includes(
//           audit.status
//         )
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               "This audit cannot be cancelled.",
//           }
//         );
//       }

//       audit.status =
//         "cancelled";

//       audit.cancellationReason =
//         cancellationReason.trim();

//       await audit.save();

//       await AuditAssignment.updateMany(
//         {
//           audit:
//             audit._id,

//           status: {
//             $nin: [
//               "completed",
//               "cancelled",
//             ],
//           },
//         },
//         {
//           status:
//             "cancelled",

//           cancelledAt:
//             new Date(),

//           cancellationReason:
//             cancellationReason.trim(),
//         }
//       );

//       const restaurant =
//         await Restaurant.findById(
//           audit.restaurant
//         );

//       if (restaurant) {
//         restaurant.auditStatus =
//           "pending";

//         if (
//           [
//             "audit_pending",
//             "audit_in_progress",
//           ].includes(
//             restaurant.status
//           )
//         ) {
//           restaurant.status =
//             "active";
//         }

//         await restaurant.save();
//       }

//       if (
//         audit.auditor
//       ) {
//         await createNotification({
//           recipient:
//             audit.auditor,

//           type:
//             "system",

//           category:
//             "audit",

//           priority:
//             "high",

//           title:
//             "Audit Cancelled",

//           message:
//             `Audit ${audit.auditNumber} has been cancelled.`,

//           actionUrl:
//             `/auditor/audits`,

//           actionLabel:
//             "View Audits",

//           relatedType:
//             "Audit",

//           relatedId:
//             audit._id,

//           relatedName:
//             audit.auditNumber,

//           createdBy:
//             userId,
//         });
//       }

//       await createActivityLog({
//         req,

//         action:
//           "cancel_audit",

//         description:
//           `Audit ${audit.auditNumber} cancelled.`,

//         targetId:
//           audit._id,

//         targetName:
//           audit.auditNumber,

//         newValues: {
//           cancellationReason:
//             cancellationReason.trim(),
//         },
//       });

//       const populated =
//         await populateAudit(
//           Audit.findById(
//             audit._id
//           )
//         );

//       return res.status(200).json(
//         {
//           success: true,

//           message:
//             "Audit cancelled successfully.",

//           audit:
//             populated,

//           data:
//             populated,
//         }
//       );
//     } catch (error) {
//       console.error(
//         "Cancel audit error:",
//         error
//       );

//       return res.status(500).json(
//         {
//           success: false,

//           message:
//             "Failed to cancel audit.",

//           error:
//             error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // DELETE AUDIT
// // ============================================================

// export const deleteAudit =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       const role =
//         getUserRole(user);

//       if (
//         !userId ||
//         !isSuperadmin(role)
//       ) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "Only superadmin can delete audits.",
//           }
//         );
//       }

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message:
//               "Invalid audit ID.",
//           }
//         );
//       }

//       const audit =
//         await Audit.findById(id);

//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message:
//               "Audit not found.",
//           }
//         );
//       }

//       if (
//         [
//           "in_progress",
//           "submitted",
//           "under_review",
//           "approved",
//           "completed",
//         ].includes(
//           audit.status
//         )
//       ) {
//         return res.status(400).json(
//           {
//             success: false,
//             message: "This audit should be cancelled instead of deleted.",
//           }
//         );
//       }
//       await AuditAssignment.deleteMany(
//         {
//           audit: audit._id,
//         }
//       );
//       await AuditResponse.deleteMany(
//         {
//           audit: audit._id,
//         }
//       );
//       await AuditEvidence.deleteMany(
//         {
//           audit: audit._id,
//         }
//       );
//       await CorrectiveAction.deleteMany(
//         {
//           audit: audit._id,
//         }
//       );
//       await Audit.findByIdAndDelete(id);
//       const restaurant = await Restaurant.findById(audit.restaurant);
//       if (restaurant && restaurant.lastAudit?.toString() === audit._id.toString()) {
//         restaurant.lastAudit = null;
//         restaurant.auditStatus = "pending";
//         if (
//           [
//             "audit_pending",
//             "audit_in_progress",
//           ].includes(restaurant.status)
//         ) {
//           restaurant.status = "active";
//         }
//         await restaurant.save();
//       }

//       await createActivityLog({
//         req,
//         action: "delete_audit",
//         description: `Audit ${audit.auditNumber} deleted.`,
//         targetId: audit._id,
//         targetName: audit.auditNumber,
//         oldValues: audit.toObject(),
//       });

//       return res.status(200).json(
//         {
//           success: true,
//           message: "Audit deleted successfully.",
//         }
//       );
//     } catch (error) {
//       console.error("Delete audit error:", error);
//       return res.status(500).json(
//         {
//           success: false,
//           message: "Failed to delete audit.",
//           error: error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // AUDIT STATISTICS
// // ============================================================

// export const getAuditStats =
//   async (req, res) => {
//     try {
//       const user = getAuthUser(req);
//       const userId = getAuthUserId(req);
//       const role = getUserRole(user);
//       if (!userId) {
//         return res.status(401).json(
//           {
//             success: false,
//             message: "Authentication required.",
//           }
//         );
//       }
//       const filter = {};
//       if (role === "auditor") {
//         filter.auditor = userId;
//       } else if (!isAdminRole(role)) {
//         return res.status(403).json(
//           {
//             success: false,
//             message:
//               "Unauthorized.",
//           }
//         );
//       }

//       const [
//         total,
//         draft,
//         pending,
//         assigned,
//         accepted,
//         inProgress,
//         submitted,
//         underReview,
//         approved,
//         rejected,
//         completed,
//         cancelled,
//         passed,
//         failed,
//       ] =
//         await Promise.all([
//           Audit.countDocuments(
//             filter
//           ),
//           Audit.countDocuments({
//             ...filter,
//             status: "draft",
//           }),
//           Audit.countDocuments({
//             ...filter,
//             status: "pending",
//           }),
//           Audit.countDocuments({
//             ...filter,
//             status: "assigned",
//           }),
//           Audit.countDocuments({
//             ...filter,
//             status: "accepted",
//           }),

//           Audit.countDocuments({
//             ...filter,
//             status: "in_progress",
//           }),
//           Audit.countDocuments({
//             ...filter,
//             status: "submitted",
//           }),
//           Audit.countDocuments({
//             ...filter,
//             status: "under_review",
//           }),
//           Audit.countDocuments({
//             ...filter,
//             status: "approved",
//           }),
//           Audit.countDocuments({
//             ...filter,
//             status: "rejected",
//           }),
//           Audit.countDocuments({
//             ...filter,
//             status: "completed",
//           }),
//           Audit.countDocuments({
//             ...filter,
//             status: "cancelled",
//           }),
//           Audit.countDocuments({
//             ...filter,
//             result: "pass",
//           }),
//           Audit.countDocuments({
//             ...filter,
//             result: "fail",
//           }),
//         ]);

//       const auditIds =
//         await Audit.find(
//           filter
//         )
//           .select(
//             "_id status"
//           )
//           .lean();

//       const activeAuditIds =
//         auditIds
//           .filter(
//             (audit) =>
//               !TERMINAL_STATUSES.includes(
//                 audit.status
//               )
//           )
//           .map(
//             (audit) =>
//               audit._id
//           );

//       const overdue = activeAuditIds.length ? await AuditAssignment.countDocuments(
//               {
//                 audit: {
//                   $in: activeAuditIds,
//                 },
//                 dueDate: {
//                   $lt: new Date(),
//                 },
//                 status: {
//                   $nin: [
//                     "completed",
//                     "cancelled",
//                     "approved",
//                   ],
//                 },
//               }
//             ) : 0;

//       const scoreResult = await Audit.aggregate([
//           {
//             $match: filter,
//           },
//           {
//             $match: {
//               maximumScore: {
//                 $gt: 0,
//               },
//             },
//           },
//           {
//             $group: {
//               _id: null,
//               averagePercentage:
//                 {
//                   $avg: "$percentage",
//                 },
//               averageScore:
//                 {
//                   $avg: "$totalScore",
//                 },
//             },
//           },
//         ]);

//       const stats = {
//         total,
//         draft,
//         pending,
//         assigned,
//         accepted,
//         inProgress,
//         submitted,
//         underReview,
//         approved,
//         rejected,
//         completed,
//         cancelled,
//         passed,
//         failed,
//         overdue,
//         submittedOrReview: submitted + underReview,
//         averagePercentage:
//           Number(
//             (
//               scoreResult[0]
//                 ?.averagePercentage ||
//               0
//             ).toFixed(2)
//           ),

//         averageScore:
//           Number(
//             (scoreResult[0] ?.averageScore || 0).toFixed(2)
//           ),
//       };
//       return res.status(200).json(
//         {
//           success: true,
//           stats,
//           data: stats,
//         }
//       );
//     } catch (error) {
//       console.error("Audit stats error:", error);
//       return res.status(500).json(
//         {
//           success: false,
//           message: "Failed to fetch audit statistics.",
//           error: error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // AUDIT HISTORY
// // ============================================================

// export const getAuditHistory =
//   async (req, res) => {
//     try {
//       const { id } = req.params;
//       const user = getAuthUser(req);
//       const userId = getAuthUserId(req);
//       if (!userId) {
//         return res.status(401).json(
//           {
//             success: false,
//             message: "Authentication required.",
//           }
//         );
//       }
//       const audit = await Audit.findById(id).select("auditor createdBy auditNumber");
//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message: "Audit not found.",
//           }
//         );
//       }

//       if (getUserRole(user) === "auditor" && audit.auditor?.toString() !== userId.toString()) {
//         return res.status(403).json(
//           {
//             success: false,
//             message: "You are not authorized to view audit history.",
//           }
//         );
//       }
//       const logs = await ActivityLog.find(
//           {
//             targetType: "Audit",
//             targetId: audit._id,
//           }
//         ).sort({createdAt: -1,}).limit(100).populate("user", "name email role");
//       return res.status(200).json(
//         {
//           success: true,
//           history: logs,
//           data: logs,
//         }
//       );
//     } catch (error) {
//       console.error("Audit history error:", error);
//       return res.status(500).json(
//         {
//           success: false,
//           message: "Failed to fetch audit history.",
//           error: error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // UPDATE AUDIT PROGRESS
// // ============================================================
// export const updateAuditProgress =
//   async (req, res) => {
//     try {
//       const { id } = req.params;
//       const user = getAuthUser(req);
//       const userId = getAuthUserId(req);
//       if (!userId || getUserRole(user) !== "auditor") {
//         return res.status(403).json(
//           {
//             success: false,
//             message: "Only auditors can update audit progress.",
//           }
//         );
//       }
//       const audit = await Audit.findById(id);
//       if (!audit) {
//         return res.status(404).json(
//           {
//             success: false,
//             message: "Audit not found.",
//           }
//         );
//       }

//       if (audit.auditor?.toString() !== userId.toString()) {
//         return res.status(403).json(
//           {
//             success: false,
//             message: "This audit is not assigned to you.",
//           }
//         );
//       }
//       await recalculateAudit(audit);
//       await audit.save();
//       const total = audit.totalQuestions || 0;
//       const answered = audit.answeredQuestions || 0;
//       const completionPercentage = total > 0 ? Math.round((answered / total) * 100) : 0;
//       await AuditAssignment.findOneAndUpdate(
//         {
//           audit: audit._id,
//           auditor: userId,
//         },
//         {
//           completionPercentage,
//         }
//       );
//       return res.status(200).json(
//         {
//           success: true,
//           progress: {
//             totalQuestions: total,
//             answeredQuestions: answered,
//             completionPercentage,
//             passedQuestions: audit.passedQuestions,
//             failedQuestions: audit.failedQuestions,
//             notApplicableQuestions: audit.notApplicableQuestions,
//             score: audit.totalScore,
//             maximumScore: audit.maximumScore,
//             percentage: audit.percentage,
//           },
//         }
//       );
//     } catch (error) {
//       console.error("Update audit progress error:", error);
//       return res.status(500).json(
//         {
//           success: false,
//           message: "Failed to update audit progress.",
//           error: error.message,
//         }
//       );
//     }
//   };

// // ============================================================
// // DEFAULT EXPORT
// // ============================================================

// export default {
//   createAudit,
//   getAudits,
//   getMyAudits,
//   getAuditById,
//   updateAudit,
//   acceptAudit,
//   startAudit,
//   getAuditQuestions,
//   submitResponse,
//   getAuditResponses,
//   submitAudit,
//   reviewAudit,
//   approveAudit,
//   rejectAudit,
//   generateAuditReport,
//   generateCertificate,
//   cancelAudit,
//   deleteAudit,
//   getAuditStats,
//   getAuditHistory,
//   updateAuditProgress,
// };
