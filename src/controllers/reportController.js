/**
 * ============================================================
 * BizzCheck - Report Controller
 * ============================================================
 */

import mongoose from "mongoose";

import Report from "../models/Report.js";
import Audit from "../models/Audit.js";
import AuditResponse from "../models/AuditResponse.js";
import AuditEvidence from "../models/AuditEvidence.js";
import CorrectiveAction from "../models/CorrectiveAction.js";
import Restaurant from "../models/Restaurant.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import ActivityLog from "../models/ActivityLog.js";

/* ============================================================
   HELPERS
============================================================ */

/**
 * Get authenticated user.
 *
 * Supports:
 *   req.user
 *   req.admin
 */
const getAuthUser = (req) => {
  return req.user || req.admin || null;
};

/**
 * Get authenticated user ID.
 */
const getAuthUserId = (req) => {
  const user = getAuthUser(req);

  return (
    user?._id ||
    user?.id ||
    user?.userId ||
    null
  );
};

/**
 * Get authenticated user role.
 */
const getUserRole = (req) => {
  const user = getAuthUser(req);

  return (
    user?.role ||
    user?.userRole ||
    ""
  ).toString().toLowerCase();
};

/**
 * Get user display name.
 */
const getUserName = (user) => {
  if (!user) {
    return "System";
  }

  return (
    user.name ||
    user.fullName ||
    `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
    user.email ||
    "User"
  );
};

/**
 * Check valid ObjectId.
 */
const validObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

/**
 * Admin role.
 */
const isAdminRole = (role) => {
  return (
    role === "admin" ||
    role === "superadmin"
  );
};

/**
 * Superadmin role.
 */
const isSuperadmin = (role) => {
  // Admins have the same operational powers as SuperAdmin (except user management).
  return role === "superadmin" || role === "admin";
};

/**
 * Generate report number.
 *
 * Example:
 * REP-2026-00001
 */
const generateReportNumber = async () => {
  const year = new Date().getFullYear();

  const prefix = `REP-${year}-`;

  const latest = await Report.findOne({
    reportNumber: {
      $regex: `^${prefix}`,
    },
  })
    .sort({
      createdAt: -1,
    })
    .select("reportNumber")
    .lean();

  let nextNumber = 1;

  if (latest?.reportNumber) {
    const match =
      latest.reportNumber.match(
        /(\d+)$/
      );

    if (match) {
      nextNumber =
        Number(match[1]) + 1;
    }
  }

  return (
    prefix +
    String(nextNumber).padStart(5, "0")
  );
};

/**
 * Get report title.
 */
const getReportTitle = (audit) => {
  if (audit?.categoryName) {
    return `${audit.categoryName} Audit Report`;
  }

  if (audit?.auditType) {
    return `${audit.auditType} Report`;
  }

  return "Restaurant Audit Report";
};

/**
 * Create notification.
 */
const createNotification = async ({
  recipient,
  type,
  category = "report",
  priority = "normal",
  title,
  message,
  actionUrl = "",
  actionLabel = "",
  relatedType = "Report",
  relatedId = null,
  relatedName = "",
  createdBy = null,
}) => {
  try {
    if (!recipient) {
      return null;
    }

    const recipientUser =
      await User.findById(recipient)
        .select("name email role")
        .lean();

    if (!recipientUser) {
      return null;
    }

    const notificationNumber =
      `NOT-${Date.now()}-${Math.floor(
        Math.random() * 1000
      )}`;

    const notification =
      await Notification.create({
        notificationNumber,

        recipient:
          recipientUser._id,

        recipientName:
          getUserName(recipientUser),

        recipientRole:
          recipientUser.role,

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

        createdBy:
          createdBy || null,

        delivery: {
          inApp: true,
          email: false,
          emailSent: false,
        },
      });

    return notification;
  } catch (error) {
    console.error(
      "Report notification error:",
      error
    );

    return null;
  }
};

/**
 * Create activity log.
 */
const createActivityLog = async ({
  req,
  action,
  description,
  targetType = "Report",
  targetId = null,
  targetName = "",
  status = "success",
  metadata = {},
}) => {
  try {
    const user = getAuthUser(req);

    const role =
      getUserRole(req) || "admin";

    await ActivityLog.create({
      user:
        user?._id ||
        user?.id ||
        null,

      userName:
        getUserName(user),

      userEmail:
        user?.email || "",

      userRole:
        role,

      action,

      category:
        "report",

      description,

      targetType,

      targetId,

      targetName,

      metadata,

      ipAddress:
        req.ip ||
        req.headers?.["x-forwarded-for"] ||
        "",

      userAgent:
        req.headers?.["user-agent"] ||
        "",

      method:
        req.method || "OTHER",

      endpoint:
        req.originalUrl ||
        req.url ||
        "",

      status,
    });
  } catch (error) {
    console.error(
      "Report activity log error:",
      error
    );
  }
};

/**
 * Populate report.
 */
const populateReport = (query) => {
  return query
    .populate(
      "audit",
      "auditNumber auditType status result percentage totalScore maximumScore scheduledDate completedAt"
    )
    .populate(
      "restaurant",
      "name restaurantName email phone address status"
    )
    .populate(
      "category",
      "name slug code type"
    )
    .populate(
      "generatedBy",
      "name email role"
    )
    .populate(
      "reviewedBy",
      "name email role"
    );
};

/**
 * Build report snapshot from audit.
 */
const buildReportSnapshot = async (
  audit
) => {
  /* ----------------------------------------------------------
     RESPONSES
  ---------------------------------------------------------- */

  const responses =
    await AuditResponse.find({
      audit: audit._id,
    })
      .populate(
        "question",
        "questionNumber question section categoryName"
      )
      .populate(
        "category",
        "name type"
      )
      .populate(
        "answeredBy",
        "name email role"
      )
      .sort({
        createdAt: 1,
      })
      .lean();

  /* ----------------------------------------------------------
     EVIDENCE
  ---------------------------------------------------------- */

  const evidence =
    await AuditEvidence.find({
      audit: audit._id,
      status: {
        $ne: "deleted",
      },
    })
      .populate(
        "question",
        "questionNumber question"
      )
      .populate(
        "category",
        "name"
      )
      .populate(
        "uploadedBy",
        "name email role"
      )
      .sort({
        createdAt: 1,
      })
      .lean();

  /* ----------------------------------------------------------
     CORRECTIVE ACTIONS
  ---------------------------------------------------------- */

  const correctiveActions =
    await CorrectiveAction.find({
      audit: audit._id,
    })
      .populate(
        "question",
        "questionNumber question"
      )
      .populate(
        "category",
        "name"
      )
      .populate(
        "assignedTo",
        "name email role"
      )
      .sort({
        createdAt: 1,
      })
      .lean();

  /* ----------------------------------------------------------
     QUESTION SNAPSHOT
  ---------------------------------------------------------- */

  const questions =
    Array.isArray(audit.questions)
      ? audit.questions
      : [];

  /* ----------------------------------------------------------
     SCORE
  ---------------------------------------------------------- */

  const totalQuestions =
    Number(
      audit.totalQuestions ||
        questions.length ||
        0
    );

  const answeredQuestions =
    Number(
      audit.answeredQuestions ||
        responses.filter(
          (response) =>
            response.status ===
              "answered" ||
            response.status ===
              "approved"
        ).length ||
        0
    );

  const passedQuestions =
    Number(
      audit.passedQuestions ||
        responses.filter(
          (response) =>
            response.result ===
            "pass"
        ).length ||
        0
    );

  const failedQuestions =
    Number(
      audit.failedQuestions ||
        responses.filter(
          (response) =>
            response.result ===
            "fail"
        ).length ||
        0
    );

  const notApplicableQuestions =
    Number(
      audit.notApplicableQuestions ||
        responses.filter(
          (response) =>
            response.result ===
            "not_applicable"
        ).length ||
        0
    );

  const totalScore =
    Number(
      audit.totalScore || 0
    );

  const maximumScore =
    Number(
      audit.maximumScore || 0
    );

  let percentage =
    Number(
      audit.percentage || 0
    );

  if (
    maximumScore > 0 &&
    audit.percentage === undefined
  ) {
    percentage =
      Number(
        (
          (totalScore /
            maximumScore) *
          100
        ).toFixed(2)
      );
  }

  /* ----------------------------------------------------------
     FINDINGS
  ---------------------------------------------------------- */

  const findings =
    [];

  for (
    const response of responses
  ) {
    if (
      response.result ===
      "fail"
    ) {
      findings.push({
        questionId:
          response.question?._id ||
          response.question,

        questionNumber:
          response.questionNumber ||
          response.question
            ?.questionNumber ||
          "",

        question:
          response.questionText ||
          response.question
            ?.question ||
          "",

        category:
          response.categoryName ||
          response.category
            ?.name ||
          "",

        section:
          response.section ||
          response.question
            ?.section ||
          "",

        answer:
          response.answer,

        normalizedAnswer:
          response.normalizedAnswer ||
          "",

        comment:
          response.comment ||
          "",

        score:
          Number(
            response.score || 0
          ),

        maxScore:
          Number(
            response.maxScore || 0
          ),

        evidenceRequired:
          response.evidenceRequired ===
          true,

        evidenceCount:
          Number(
            response.evidenceCount || 0
          ),
      });
    }
  }

  /* ----------------------------------------------------------
     PASSING POINTS
  ---------------------------------------------------------- */

  const passedItems =
    [];

  for (
    const response of responses
  ) {
    if (
      response.result ===
      "pass"
    ) {
      passedItems.push({
        questionId:
          response.question?._id ||
          response.question,

        questionNumber:
          response.questionNumber ||
          response.question
            ?.questionNumber ||
          "",

        question:
          response.questionText ||
          response.question
            ?.question ||
          "",

        category:
          response.categoryName ||
          response.category
            ?.name ||
          "",

        score:
          Number(
            response.score || 0
          ),

        maxScore:
          Number(
            response.maxScore || 0
          ),

        comment:
          response.comment ||
          "",
      });
    }
  }

  /* ----------------------------------------------------------
     RESULT
  ---------------------------------------------------------- */

  let result =
    audit.result ||
    "pending";

  if (
    (
      audit.status ===
        "completed" ||
      audit.status ===
        "approved"
    ) &&
    maximumScore > 0
  ) {
    result =
      percentage >= 70
        ? "pass"
        : "fail";
  }

  /* ----------------------------------------------------------
     SUMMARY
  ---------------------------------------------------------- */

  const summary = {
    totalQuestions,

    answeredQuestions,

    pendingQuestions:
      Math.max(
        totalQuestions -
          answeredQuestions,
        0
      ),

    passedQuestions,

    failedQuestions,

    notApplicableQuestions,

    totalScore,

    maximumScore,

    percentage,

    result,

    evidenceCount:
      evidence.length,

    correctiveActionCount:
      correctiveActions.length,

    openCorrectiveActions:
      correctiveActions.filter(
        (item) =>
          [
            "open",
            "assigned",
            "in_progress",
            "submitted",
            "under_review",
            "overdue",
          ].includes(
            item.status
          )
      ).length,

    resolvedCorrectiveActions:
      correctiveActions.filter(
        (item) =>
          [
            "resolved",
            "verified",
            "closed",
          ].includes(
            item.status
          )
      ).length,
  };

  /* ----------------------------------------------------------
     RETURN SNAPSHOT
  ---------------------------------------------------------- */

  return {
    summary,

    result,

    percentage,

    totalScore,

    maximumScore,

    questions,

    responses,

    evidence,

    findings,

    passedItems,

    correctiveActions,
  };
};

/* ============================================================
   CREATE / GENERATE REPORT
============================================================ */

export const createReport =
  async (req, res) => {
    try {
      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(req);

      /* --------------------------------------------------------
         PERMISSION
      -------------------------------------------------------- */

      if (
        !isAdminRole(role)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only administrators can generate reports.",
        });
      }

      const {
        auditId,
        title,
        notes,
      } = req.body;

      if (!auditId) {
        return res.status(400).json({
          success: false,
          message:
            "Audit ID is required.",
        });
      }

      if (
        !validObjectId(
          auditId
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit ID.",
        });
      }

      /* --------------------------------------------------------
         FIND AUDIT
      -------------------------------------------------------- */

      const audit =
        await Audit.findById(
          auditId
        )
          .populate(
            "restaurant",
            "name restaurantName email phone address status"
          )
          .populate(
            "category",
            "name slug code type"
          )
          .populate(
            "createdBy",
            "name email role"
          )
          .populate(
            "auditor",
            "name email role"
          );

      if (!audit) {
        return res.status(404).json({
          success: false,
          message:
            "Audit not found.",
        });
      }

      /* --------------------------------------------------------
         AUDITOR PERMISSION
         -------------------------------------------------------- */

      if (
        role === "auditor"
      ) {
        if (
          !audit.auditor ||
          String(
            audit.auditor._id
          ) !==
            String(userId)
        ) {
          return res.status(403).json({
            success: false,
            message:
              "You are not assigned to this audit.",
          });
        }
      }

      /* --------------------------------------------------------
         BUILD REPORT
      -------------------------------------------------------- */

      const snapshot =
        await buildReportSnapshot(
          audit
        );

      /* --------------------------------------------------------
         CHECK EXISTING REPORT
      -------------------------------------------------------- */

      let report =
        await Report.findOne({
          audit: audit._id,
        });

      /* --------------------------------------------------------
         CREATE OR UPDATE
      -------------------------------------------------------- */

      if (report) {
        report.title =
          title ||
          report.title ||
          getReportTitle(audit);

        report.summary =
          snapshot.summary;

        report.result =
          snapshot.result;

        report.score =
          snapshot.totalScore;

        report.maxScore =
          snapshot.maximumScore;

        report.percentage =
          snapshot.percentage;

        report.questions =
          snapshot.questions;

        report.responses =
          snapshot.responses;

        report.evidence =
          snapshot.evidence;

        report.findings =
          snapshot.findings;

        report.correctiveActions =
          snapshot.correctiveActions;

        report.passedItems =
          snapshot.passedItems;

        report.notes =
          notes !== undefined
            ? notes
            : report.notes;

        report.generated =
          true;

        report.generatedAt =
          new Date();

        report.generatedBy =
          userId;

        if (
          report.status ===
            "draft" ||
          report.status ===
            "failed"
        ) {
          report.status =
            "generated";
        }

        await report.save();
      } else {
        const reportNumber =
          await generateReportNumber();

        report =
          await Report.create({
            reportNumber,

            audit:
              audit._id,

            auditNumber:
              audit.auditNumber,

            restaurant:
              audit.restaurant?._id ||
              audit.restaurant,

            restaurantName:
              audit.restaurantName ||
              audit.restaurant
                ?.name ||
              audit.restaurant
                ?.restaurantName ||
              "",

            category:
              audit.category?._id ||
              audit.category,

            categoryName:
              audit.categoryName ||
              audit.category
                ?.name ||
              "",

            reportType:
              "audit",

            title:
              title ||
              getReportTitle(audit),

            summary:
              snapshot.summary,

            result:
              snapshot.result,

            score:
              snapshot.totalScore,

            maxScore:
              snapshot.maximumScore,

            percentage:
              snapshot.percentage,

            questions:
              snapshot.questions,

            responses:
              snapshot.responses,

            evidence:
              snapshot.evidence,

            findings:
              snapshot.findings,

            passedItems:
              snapshot.passedItems,

            correctiveActions:
              snapshot.correctiveActions,

            notes:
              notes || "",

            generated:
              true,

            generatedAt:
              new Date(),

            generatedBy:
              userId,

            status:
              "generated",
          });
      }

      /* --------------------------------------------------------
         UPDATE AUDIT REPORT STATE
      -------------------------------------------------------- */

      audit.report = {
        generated: true,

        generatedAt:
          new Date(),

        fileUrl:
          report.fileUrl ||
          "",

        publicId:
          report.publicId ||
          "",
      };

      await audit.save();

      /* --------------------------------------------------------
         NOTIFY RESTAURANT AUDITOR
      -------------------------------------------------------- */

      if (
        audit.auditor?._id
      ) {
        await createNotification({
          recipient:
            audit.auditor._id,

          type:
            "system",

          category:
            "report",

          priority:
            "normal",

          title:
            "Audit Report Generated",

          message:
            `The report for audit ${audit.auditNumber} has been generated.`,

          actionUrl:
            `/auditor/audits/${audit._id}`,

          actionLabel:
            "View Audit",

          relatedType:
            "Report",

          relatedId:
            report._id,

          relatedName:
            report.reportNumber,

          createdBy:
            userId,
        });
      }

      /* --------------------------------------------------------
         ACTIVITY
      -------------------------------------------------------- */

      await createActivityLog({
        req,

        action:
          report.isNew
            ? "report_created"
            : "report_generated",

        description:
          `Audit report ${report.reportNumber} was generated for audit ${audit.auditNumber}.`,

        targetType:
          "Report",

        targetId:
          report._id,

        targetName:
          report.reportNumber,

        metadata: {
          auditId:
            audit._id,

          auditNumber:
            audit.auditNumber,

          restaurantId:
            audit.restaurant?._id ||
            audit.restaurant,

          percentage:
            snapshot.percentage,

          result:
            snapshot.result,
        },
      });

      return res.status(
        report.isNew ? 201 : 200
      ).json({
        success: true,

        message:
          report.isNew
            ? "Audit report generated successfully."
            : "Audit report regenerated successfully.",

        data:
          report,
      });
    } catch (error) {
      console.error(
        "Create report error:",
        error
      );

      await createActivityLog({
        req,

        action:
          "report_generation_failed",

        description:
          "Failed to generate audit report.",

        status:
          "failed",

        metadata: {
          error:
            error.message,
        },
      });

      return res.status(500).json({
        success: false,
        message:
          "Unable to generate audit report.",
        error:
          process.env.NODE_ENV ===
          "development"
            ? error.message
            : undefined,
      });
    }
  };

/* ============================================================
   GET ALL REPORTS
============================================================ */

export const getReports =
  async (req, res) => {
    try {
      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      const {
        page = 1,
        limit = 20,
        search = "",
        status,
        result,
        restaurantId,
        auditId,
        categoryId,
        startDate,
        endDate,
        sortBy = "createdAt",
        sortOrder = "desc",
      } = req.query;

      const pageNumber =
        Math.max(
          Number(page) || 1,
          1
        );

      const limitNumber =
        Math.min(
          Math.max(
            Number(limit) || 20,
            1
          ),
          100
        );

      const skip =
        (pageNumber - 1) *
        limitNumber;

      const query = {};

      /* --------------------------------------------------------
         AUDITOR ONLY SEES OWN AUDITS
      -------------------------------------------------------- */

      if (
        role === "auditor"
      ) {
        query.$or = [
          {
            "audit.auditor":
              userId,
          },
          {
            auditor:
              userId,
          },
        ];
      }

      /* --------------------------------------------------------
         SEARCH
      -------------------------------------------------------- */

      if (
        search &&
        search.trim()
      ) {
        query.$and =
          query.$and || [];

        query.$and.push({
          $or: [
            {
              reportNumber: {
                $regex:
                  search.trim(),
                $options: "i",
              },
            },
            {
              auditNumber: {
                $regex:
                  search.trim(),
                $options: "i",
              },
            },
            {
              restaurantName: {
                $regex:
                  search.trim(),
                $options: "i",
              },
            },
            {
              title: {
                $regex:
                  search.trim(),
                $options: "i",
              },
            },
          ],
        });
      }

      /* --------------------------------------------------------
         FILTERS
      -------------------------------------------------------- */

      if (status) {
        query.status =
          status;
      }

      if (result) {
        query.result =
          result;
      }

      if (
        restaurantId &&
        validObjectId(
          restaurantId
        )
      ) {
        query.restaurant =
          restaurantId;
      }

      if (
        auditId &&
        validObjectId(auditId)
      ) {
        query.audit =
          auditId;
      }

      if (
        categoryId &&
        validObjectId(
          categoryId
        )
      ) {
        query.category =
          categoryId;
      }

      /* --------------------------------------------------------
         DATE FILTER
      -------------------------------------------------------- */

      if (
        startDate ||
        endDate
      ) {
        query.createdAt =
          {};

        if (startDate) {
          query.createdAt.$gte =
            new Date(startDate);
        }

        if (endDate) {
          const end =
            new Date(endDate);

          end.setHours(
            23,
            59,
            59,
            999
          );

          query.createdAt.$lte =
            end;
        }
      }

      const sort = {};

      sort[sortBy] =
        sortOrder === "asc"
          ? 1
          : -1;

      const [
        reports,
        total,
      ] = await Promise.all([
        populateReport(
          Report.find(query)
            .sort(sort)
            .skip(skip)
            .limit(limitNumber)
            .lean()
        ),

        Report.countDocuments(
          query
        ),
      ]);

      return res.json({
        success: true,

        data: reports,

        pagination: {
          page:
            pageNumber,

          limit:
            limitNumber,

          total,

          pages:
            Math.ceil(
              total /
                limitNumber
            ),

          hasNextPage:
            pageNumber <
            Math.ceil(
              total /
                limitNumber
            ),

          hasPrevPage:
            pageNumber > 1,
        },
      });
    } catch (error) {
      console.error(
        "Get reports error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch reports.",
      });
    }
  };

/* ============================================================
   GET MY REPORTS
============================================================ */

export const getMyReports =
  async (req, res) => {
    try {
      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message:
            "Authentication required.",
        });
      }

      let query = {};

      if (
        role === "auditor"
      ) {
        query = {
          $or: [
            {
              "audit.auditor":
                userId,
            },
            {
              auditor:
                userId,
            },
          ],
        };
      } else {
        query = {
          generatedBy:
            userId,
        };
      }

      const reports =
        await populateReport(
          Report.find(query)
            .sort({
              createdAt: -1,
            })
            .lean()
        );

      return res.json({
        success: true,
        data: reports,
      });
    } catch (error) {
      console.error(
        "Get my reports error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch your reports.",
      });
    }
  };

/* ============================================================
   GET REPORT BY ID
============================================================ */

export const getReportById =
  async (req, res) => {
    try {
      const {
        id,
      } = req.params;

      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(req);

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid report ID.",
        });
      }

      const report =
        await populateReport(
          Report.findById(id)
        );

      if (!report) {
        return res.status(404).json({
          success: false,
          message:
            "Report not found.",
        });
      }

      /* --------------------------------------------------------
         AUDITOR ACCESS
      -------------------------------------------------------- */

      if (
        role === "auditor"
      ) {
        const auditId =
          report.audit?._id ||
          report.audit;

        const audit =
          await Audit.findById(
            auditId
          )
            .select(
              "auditor"
            )
            .lean();

        if (
          !audit ||
          String(
            audit.auditor
          ) !==
            String(userId)
        ) {
          return res.status(403).json({
            success: false,
            message:
              "You are not authorized to view this report.",
          });
        }
      }

      return res.json({
        success: true,
        data: report,
      });
    } catch (error) {
      console.error(
        "Get report by ID error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch report.",
      });
    }
  };

/* ============================================================
   GET REPORT BY REPORT NUMBER
============================================================ */

export const getReportByNumber =
  async (req, res) => {
    try {
      const {
        reportNumber,
      } = req.params;

      if (
        !reportNumber
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Report number is required.",
        });
      }

      const report =
        await populateReport(
          Report.findOne({
            reportNumber,
          })
        );

      if (!report) {
        return res.status(404).json({
          success: false,
          message:
            "Report not found.",
        });
      }

      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      if (
        role === "auditor"
      ) {
        const audit =
          await Audit.findById(
            report.audit?._id ||
              report.audit
          )
            .select(
              "auditor"
            )
            .lean();

        if (
          !audit ||
          String(
            audit.auditor
          ) !==
            String(userId)
        ) {
          return res.status(403).json({
            success: false,
            message:
              "You are not authorized to view this report.",
          });
        }
      }

      return res.json({
        success: true,
        data: report,
      });
    } catch (error) {
      console.error(
        "Get report by number error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch report.",
      });
    }
  };

/* ============================================================
   GET REPORT BY AUDIT
============================================================ */

export const getReportByAudit =
  async (req, res) => {
    try {
      const {
        auditId,
      } = req.params;

      if (
        !validObjectId(
          auditId
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit ID.",
        });
      }

      const report =
        await populateReport(
          Report.findOne({
            audit:
              auditId,
          })
        );

      if (!report) {
        return res.status(404).json({
          success: false,
          message:
            "Report not found for this audit.",
        });
      }

      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      if (
        role === "auditor"
      ) {
        const audit =
          await Audit.findById(
            auditId
          )
            .select(
              "auditor"
            )
            .lean();

        if (
          !audit ||
          String(
            audit.auditor
          ) !==
            String(userId)
        ) {
          return res.status(403).json({
            success: false,
            message:
              "You are not authorized to view this report.",
          });
        }
      }

      return res.json({
        success: true,
        data: report,
      });
    } catch (error) {
      console.error(
        "Get report by audit error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch audit report.",
      });
    }
  };

/* ============================================================
   GET REPORTS BY RESTAURANT
============================================================ */

export const getReportsByRestaurant =
  async (req, res) => {
    try {
      const {
        restaurantId,
      } = req.params;

      if (
        !validObjectId(
          restaurantId
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid restaurant ID.",
        });
      }

      const reports =
        await populateReport(
          Report.find({
            restaurant:
              restaurantId,
          })
            .sort({
              createdAt: -1,
            })
            .lean()
        );

      return res.json({
        success: true,
        data: reports,
      });
    } catch (error) {
      console.error(
        "Get restaurant reports error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch restaurant reports.",
      });
    }
  };

/* ============================================================
   UPDATE REPORT
============================================================ */

export const updateReport =
  async (req, res) => {
    try {
      const {
        id,
      } = req.params;

      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      if (
        !isAdminRole(role)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only administrators can update reports.",
        });
      }

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid report ID.",
        });
      }

      const report =
        await Report.findById(id);

      if (!report) {
        return res.status(404).json({
          success: false,
          message:
            "Report not found.",
        });
      }

      const allowedFields = [
        "title",
        "notes",
        "summary",
        "findings",
        "recommendations",
        "correctiveActions",
        "status",
      ];

      for (
        const field of allowedFields
      ) {
        if (
          req.body[field] !==
          undefined
        ) {
          report[field] =
            req.body[field];
        }
      }

      report.updatedBy =
        userId;

      report.updatedAt =
        new Date();

      await report.save();

      await createActivityLog({
        req,

        action:
          "report_updated",

        description:
          `Report ${report.reportNumber} was updated.`,

        targetType:
          "Report",

        targetId:
          report._id,

        targetName:
          report.reportNumber,
      });

      return res.json({
        success: true,

        message:
          "Report updated successfully.",

        data:
          report,
      });
    } catch (error) {
      console.error(
        "Update report error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to update report.",
      });
    }
  };

/* ============================================================
   PUBLISH REPORT
============================================================ */

export const publishReport =
  async (req, res) => {
    try {
      const {
        id,
      } = req.params;

      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      if (
        !isAdminRole(role)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only administrators can publish reports.",
        });
      }

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid report ID.",
        });
      }

      const report =
        await Report.findById(id);

      if (!report) {
        return res.status(404).json({
          success: false,
          message:
            "Report not found.",
        });
      }

      report.status =
        "published";

      report.publishedAt =
        new Date();

      report.publishedBy =
        userId;

      await report.save();

      await createActivityLog({
        req,

        action:
          "report_published",

        description:
          `Report ${report.reportNumber} was published.`,

        targetType:
          "Report",

        targetId:
          report._id,

        targetName:
          report.reportNumber,
      });

      return res.json({
        success: true,

        message:
          "Report published successfully.",

        data:
          report,
      });
    } catch (error) {
      console.error(
        "Publish report error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to publish report.",
      });
    }
  };

/* ============================================================
   UNPUBLISH REPORT
============================================================ */

export const unpublishReport =
  async (req, res) => {
    try {
      const {
        id,
      } = req.params;

      const role =
        getUserRole(req);

      if (
        !isAdminRole(role)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only administrators can unpublish reports.",
        });
      }

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid report ID.",
        });
      }

      const report =
        await Report.findById(id);

      if (!report) {
        return res.status(404).json({
          success: false,
          message:
            "Report not found.",
        });
      }

      report.status =
        "draft";

      report.publishedAt =
        null;

      report.publishedBy =
        null;

      await report.save();

      await createActivityLog({
        req,

        action:
          "report_unpublished",

        description:
          `Report ${report.reportNumber} was unpublished.`,

        targetType:
          "Report",

        targetId:
          report._id,

        targetName:
          report.reportNumber,
      });

      return res.json({
        success: true,

        message:
          "Report unpublished successfully.",

        data:
          report,
      });
    } catch (error) {
      console.error(
        "Unpublish report error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to unpublish report.",
      });
    }
  };

/* ============================================================
   REGENERATE REPORT
============================================================ */

export const regenerateReport =
  async (req, res) => {
    try {
      const {
        id,
      } = req.params;

      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      if (
        !isAdminRole(role)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only administrators can regenerate reports.",
        });
      }

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid report ID.",
        });
      }

      const existingReport =
        await Report.findById(id);

      if (!existingReport) {
        return res.status(404).json({
          success: false,
          message:
            "Report not found.",
        });
      }

      const audit =
        await Audit.findById(
          existingReport.audit
        )
          .populate(
            "restaurant",
            "name restaurantName email phone address status"
          )
          .populate(
            "category",
            "name slug code type"
          )
          .populate(
            "auditor",
            "name email role"
          );

      if (!audit) {
        return res.status(404).json({
          success: false,
          message:
            "Audit associated with this report was not found.",
        });
      }

      const snapshot =
        await buildReportSnapshot(
          audit
        );

      existingReport.summary =
        snapshot.summary;

      existingReport.result =
        snapshot.result;

      existingReport.score =
        snapshot.totalScore;

      existingReport.maxScore =
        snapshot.maximumScore;

      existingReport.percentage =
        snapshot.percentage;

      existingReport.questions =
        snapshot.questions;

      existingReport.responses =
        snapshot.responses;

      existingReport.evidence =
        snapshot.evidence;

      existingReport.findings =
        snapshot.findings;

      existingReport.passedItems =
        snapshot.passedItems;

      existingReport.correctiveActions =
        snapshot.correctiveActions;

      existingReport.generated =
        true;

      existingReport.generatedAt =
        new Date();

      existingReport.generatedBy =
        userId;

      existingReport.status =
        "generated";

      await existingReport.save();

      /* --------------------------------------------------------
         UPDATE AUDIT
      -------------------------------------------------------- */

      audit.report = {
        generated:
          true,

        generatedAt:
          new Date(),

        fileUrl:
          existingReport.fileUrl ||
          "",

        publicId:
          existingReport.publicId ||
          "",
      };

      await audit.save();

      await createActivityLog({
        req,

        action:
          "report_regenerated",

        description:
          `Report ${existingReport.reportNumber} was regenerated.`,

        targetType:
          "Report",

        targetId:
          existingReport._id,

        targetName:
          existingReport.reportNumber,

        metadata: {
          auditId:
            audit._id,

          auditNumber:
            audit.auditNumber,

          percentage:
            snapshot.percentage,

          result:
            snapshot.result,
        },
      });

      return res.json({
        success: true,

        message:
          "Report regenerated successfully.",

        data:
          existingReport,
      });
    } catch (error) {
      console.error(
        "Regenerate report error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to regenerate report.",
      });
    }
  };

/* ============================================================
   DELETE REPORT
============================================================ */

export const deleteReport =
  async (req, res) => {
    try {
      const {
        id,
      } = req.params;

      const role =
        getUserRole(req);

      if (
        !isSuperadmin(role)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only superadmin can delete reports.",
        });
      }

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid report ID.",
        });
      }

      const report =
        await Report.findById(id);

      if (!report) {
        return res.status(404).json({
          success: false,
          message:
            "Report not found.",
        });
      }

      const reportNumber =
        report.reportNumber;

      const auditId =
        report.audit;

      await Report.findByIdAndDelete(
        id
      );

      /* --------------------------------------------------------
         REMOVE REPORT STATE FROM AUDIT
      -------------------------------------------------------- */

      if (
        auditId &&
        validObjectId(auditId)
      ) {
        await Audit.findByIdAndUpdate(
          auditId,
          {
            $set: {
              "report.generated":
                false,

              "report.generatedAt":
                null,

              "report.fileUrl":
                "",

              "report.publicId":
                "",
            },
          }
        );
      }

      await createActivityLog({
        req,

        action:
          "report_deleted",

        description:
          `Report ${reportNumber} was deleted.`,

        targetType:
          "Report",

        targetId:
          id,

        targetName:
          reportNumber,
      });

      return res.json({
        success: true,

        message:
          "Report deleted successfully.",
      });
    } catch (error) {
      console.error(
        "Delete report error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to delete report.",
      });
    }
  };

/* ============================================================
   REPORT STATISTICS
============================================================ */

export const getReportStats =
  async (req, res) => {
    try {
      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      const query = {};

      if (
        role === "auditor"
      ) {
        const audits =
          await Audit.find({
            auditor:
              userId,
          })
            .select("_id")
            .lean();

        const auditIds =
          audits.map(
            (audit) =>
              audit._id
          );

        query.audit = {
          $in:
            auditIds,
        };
      }

      const [
        total,
        generated,
        published,
        drafts,
        passed,
        failed,
        conditional,
      ] =
        await Promise.all([
          Report.countDocuments(
            query
          ),

          Report.countDocuments({
            ...query,
            status:
              "generated",
          }),

          Report.countDocuments({
            ...query,
            status:
              "published",
          }),

          Report.countDocuments({
            ...query,
            status:
              "draft",
          }),

          Report.countDocuments({
            ...query,
            result:
              "pass",
          }),

          Report.countDocuments({
            ...query,
            result:
              "fail",
          }),

          Report.countDocuments({
            ...query,
            result:
              "conditional",
          }),
        ]);

      const scoreResult =
        await Report.aggregate([
          {
            $match:
              query,
          },

          {
            $match: {
              percentage: {
                $gte: 0,
              },
            },
          },

          {
            $group: {
              _id: null,

              averagePercentage: {
                $avg:
                  "$percentage",
              },

              highestPercentage: {
                $max:
                  "$percentage",
              },

              lowestPercentage: {
                $min:
                  "$percentage",
              },
            },
          },
        ]);

      const score =
        scoreResult[0] || {
          averagePercentage: 0,
          highestPercentage: 0,
          lowestPercentage: 0,
        };

      return res.json({
        success: true,

        data: {
          total,

          generated,

          published,

          drafts,

          passed,

          failed,

          conditional,

          averagePercentage:
            Number(
              (
                score.averagePercentage ||
                0
              ).toFixed(2)
            ),

          highestPercentage:
            Number(
              (
                score.highestPercentage ||
                0
              ).toFixed(2)
            ),

          lowestPercentage:
            Number(
              (
                score.lowestPercentage ||
                0
              ).toFixed(2)
            ),
        },
      });
    } catch (error) {
      console.error(
        "Report stats error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch report statistics.",
      });
    }
  };

/* ============================================================
   RECENT REPORTS
============================================================ */

export const getRecentReports =
  async (req, res) => {
    try {
      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      const limit =
        Math.min(
          Math.max(
            Number(
              req.query.limit
            ) || 10,
            1
          ),
          50
        );

      let query = {};

      if (
        role === "auditor"
      ) {
        const audits =
          await Audit.find({
            auditor:
              userId,
          })
            .select("_id")
            .lean();

        query.audit = {
          $in:
            audits.map(
              (audit) =>
                audit._id
            ),
        };
      }

      const reports =
        await populateReport(
          Report.find(query)
            .sort({
              createdAt: -1,
            })
            .limit(limit)
            .lean()
        );

      return res.json({
        success: true,

        data:
          reports,
      });
    } catch (error) {
      console.error(
        "Recent reports error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch recent reports.",
      });
    }
  };

/* ============================================================
   EXPORTS
============================================================ */

export default {
  createReport,

  getReports,

  getMyReports,

  getReportById,

  getReportByNumber,

  getReportByAudit,

  getReportsByRestaurant,

  updateReport,

  publishReport,

  unpublishReport,

  regenerateReport,

  deleteReport,

  getReportStats,

  getRecentReports,
};