

// backend/controllers/auditorController.js

import mongoose from "mongoose";
import { syncRelatedRecords, applyAuditStatus } from "../services/auditLifecycleService.js";

import User from "../models/User.js";
import Audit from "../models/Audit.js";
import AuditAssignment from "../models/AuditAssignment.js";
import AuditQuestion from "../models/AuditQuestion.js";
import AuditResponse from "../models/AuditResponse.js";
import AuditEvidence from "../models/AuditEvidence.js";
import CorrectiveAction from "../models/CorrectiveAction.js";
import Notification from "../models/Notification.js";
import ActivityLog from "../models/ActivityLog.js";
import Restaurant from "../models/Restaurant.js";

/* =========================================================
   HELPERS
========================================================= */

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

const getUserRole = (req) => {
  const user = getAuthUser(req);

  return String(
    user?.role ||
      user?.userRole ||
      user?.type ||
      ""
  ).toLowerCase();
};

const getUserName = (user) => {
  if (!user) return "Auditor";

  if (user.name) return user.name;

  const fullName = `${user.firstName || ""} ${
    user.lastName || ""
  }`.trim();

  if (fullName) return fullName;

  return user.email || "Auditor";
};

const isAuditor = (req) => {
  return getUserRole(req) === "auditor";
};

const validObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

const escapeRegex = (value) =>
  String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getSnapshotQuestionId = (item) =>
  item?.questionId || item?.question?._id || item?.question || item?._id || null;

const auditContainsQuestion = (audit, question) => {
  const snapshots = Array.isArray(audit?.questions) ? audit.questions : [];
  if (snapshots.length > 0) {
    return snapshots.some(
      (item) => String(getSnapshotQuestionId(item)) === String(question?._id)
    );
  }
  return Boolean(
    audit?.category &&
    question?.category &&
    String(audit.category) === String(question.category)
  );
};

const sendError = (res, status, message) => {
  return res.status(status).json({
    success: false,
    message,
  });
};

const sendSuccess = (res, data = {}) => {
  return res.status(200).json({
    success: true,
    ...data,
  });
};

/* =========================================================
   ACTIVITY LOG
========================================================= */

const createActivityLog = async ({
  req,
  action,
  category = "audit",
  description,
  targetType = "Audit",
  targetId = null,
  targetName = "",
  oldValues = null,
  newValues = null,
  status = "success",
  errorMessage = "",
}) => {
  try {
    const user = getAuthUser(req);

    await ActivityLog.create({
      user: getAuthUserId(req),
      userName: getUserName(user),
      userEmail: user?.email || "",
      userRole: getUserRole(req) || "auditor",

      action,
      category,
      description,

      targetType,
      targetId,
      targetName,

      oldValues,
      newValues,

      ipAddress:
        req.ip ||
        req.headers?.["x-forwarded-for"] ||
        "",

      userAgent:
        req.headers?.["user-agent"] || "",

      method: req.method,
      endpoint: req.originalUrl,

      status,
      errorMessage,
    });
  } catch (error) {
    console.error(
      "Activity log error:",
      error.message
    );
  }
};

/* =========================================================
   NOTIFICATION
========================================================= */

const createNotification = async ({
  recipient,
  recipientName,
  recipientRole,
  type,
  category,
  title,
  message,
  actionUrl = "",
  actionLabel = "",
  priority = "normal",
  relatedType = null,
  relatedId = null,
  relatedName = "",
  createdBy = null,
  createdByName = "",
}) => {
  try {
    if (!recipient) return null;

    const notificationNumber = `NOT-${Date.now()}-${Math.floor(
      Math.random() * 1000
    )}`;

    return await Notification.create({
      notificationNumber,

      recipient,
      recipientName:
        recipientName || "User",

      recipientRole:
        recipientRole || "admin",

      type: type || "system",

      category:
        category || "system",

      priority,

      title,
      message,

      actionUrl,
      actionLabel,

      relatedType,
      relatedId,
      relatedName,

      createdBy,
      createdByName,
    });
  } catch (error) {
    console.error(
      "Notification error:",
      error.message
    );

    return null;
  }
};

/* =========================================================
   POPULATE AUDIT
========================================================= */

const populateAudit = (query) => {
  return query
    .populate({
      path: "restaurant",
      select:
        "restaurantName name email phone address city state country status auditStatus",
    })
    .populate({
      path: "category",
      select:
        "name slug code type passingPercentage price currency",
    })
    .populate({
      path: "auditor",
      select:
        "name firstName lastName email phone role",
    })
    .populate({
      path: "createdBy",
      select:
        "name firstName lastName email role",
    })
    .populate({
      path: "invoice",
      select:
        "invoiceNumber totalAmount amountPaid amountDue paymentStatus status",
    });
};

/* =========================================================
   GET AUDITOR PROFILE
========================================================= */

export const getAuditorProfile = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access this resource."
      );
    }

    const auditorId = getAuthUserId(req);

    if (!auditorId || !validObjectId(auditorId)) {
      return sendError(
        res,
        401,
        "Invalid auditor authentication."
      );
    }

    const auditor = await User.findById(
      auditorId
    ).select(
      "-password -resetPasswordToken -resetPasswordExpires"
    );

    if (!auditor) {
      return sendError(
        res,
        404,
        "Auditor not found."
      );
    }

    return sendSuccess(res, {
      auditor,
    });
  } catch (error) {
    console.error(
      "getAuditorProfile:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch auditor profile."
    );
  }
};

/* =========================================================
   UPDATE AUDITOR PROFILE
========================================================= */

export const updateAuditorProfile = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can update this profile."
      );
    }

    const auditorId = getAuthUserId(req);

    if (!auditorId || !validObjectId(auditorId)) {
      return sendError(
        res,
        401,
        "Invalid auditor authentication."
      );
    }

    const auditor = await User.findById(
      auditorId
    );

    if (!auditor) {
      return sendError(
        res,
        404,
        "Auditor not found."
      );
    }

    const allowedFields = [
      "name",
      "firstName",
      "lastName",
      "phone",
      "profileImage",
      "bio",
      "address",
      "city",
      "state",
      "country",
      "pincode",
    ];

    const oldValues = {};

    for (const field of allowedFields) {
      if (
        Object.prototype.hasOwnProperty.call(
          req.body,
          field
        )
      ) {
        oldValues[field] =
          auditor[field];

        auditor[field] = req.body[field];
      }
    }

    await auditor.save();

    await createActivityLog({
      req,
      action: "AUDITOR_PROFILE_UPDATED",
      category: "user",
      description:
        "Auditor updated their profile.",
      targetType: "User",
      targetId: auditor._id,
      targetName: getUserName(auditor),
      oldValues,
      newValues: req.body,
    });

    return sendSuccess(res, {
      message:
        "Profile updated successfully.",
      auditor,
    });
  } catch (error) {
    console.error(
      "updateAuditorProfile:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to update auditor profile."
    );
  }
};

/* =========================================================
   AUDITOR DASHBOARD
========================================================= */

export const getAuditorDashboard = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access the dashboard."
      );
    }

    const auditorId = getAuthUserId(req);

    if (!auditorId || !validObjectId(auditorId)) {
      return sendError(
        res,
        401,
        "Invalid auditor authentication."
      );
    }

    const [
      totalAssignments,
      pendingAssignments,
      activeAssignments,
      submittedAssignments,
      completedAssignments,
      rejectedAssignments,
      overdueAssignments,
      totalAudits,
      completedAudits,
      recentAssignments,
      recentAudits,
    ] = await Promise.all([
      AuditAssignment.countDocuments({
        auditor: auditorId,
      }),

      AuditAssignment.countDocuments({
        auditor: auditorId,
        status: {
          $in: ["assigned"],
        },
      }),

      AuditAssignment.countDocuments({
        auditor: auditorId,
        status: {
          $in: [
            "accepted",
            "in_progress",
          ],
        },
      }),

      AuditAssignment.countDocuments({
        auditor: auditorId,
        status: "submitted",
      }),

      AuditAssignment.countDocuments({
        auditor: auditorId,
        status: "completed",
      }),

      AuditAssignment.countDocuments({
        auditor: auditorId,
        status: "rejected",
      }),

      AuditAssignment.countDocuments({
        auditor: auditorId,
        dueDate: {
          $lt: new Date(),
        },
        status: {
          $nin: [
            "completed",
            "cancelled",
            "expired",
          ],
        },
      }),

      Audit.countDocuments({
        auditor: auditorId,
      }),

      Audit.countDocuments({
        auditor: auditorId,
        status: "completed",
      }),

      AuditAssignment.find({
        auditor: auditorId,
      })
        .sort({
          createdAt: -1,
        })
        .limit(10)
        .populate(
          "audit",
          "auditNumber status result percentage"
        )
        .populate(
          "restaurant",
          "restaurantName name city state"
        ),

      populateAudit(
        Audit.find({
          auditor: auditorId,
        })
          .sort({
            createdAt: -1,
          })
          .limit(10)
      ),
    ]);

    const completionRate =
      totalAssignments > 0
        ? Math.round(
            (completedAssignments /
              totalAssignments) *
              100
          )
        : 0;

    return sendSuccess(res, {
      stats: {
        totalAssignments,
        pendingAssignments,
        activeAssignments,
        submittedAssignments,
        completedAssignments,
        rejectedAssignments,
        overdueAssignments,
        totalAudits,
        completedAudits,
        completionRate,
      },

      recentAssignments,
      recentAudits,
    });
  } catch (error) {
    console.error(
      "getAuditorDashboard:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to load auditor dashboard."
    );
  }
};

/* =========================================================
   GET MY ASSIGNMENTS
========================================================= */

export const getMyAssignments = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access assignments."
      );
    }

    const auditorId = getAuthUserId(req);

    if (!auditorId || !validObjectId(auditorId)) {
      return sendError(
        res,
        401,
        "Invalid auditor authentication."
      );
    }

    const {
      page = 1,
      limit = 10,
      status,
      priority,
      search,
      fromDate,
      toDate,
    } = req.query;

    const filter = {
      auditor: auditorId,
    };

    if (status) {
      filter.status = status;
    }

    if (priority) {
      filter.priority = priority;
    }

    if (fromDate || toDate) {
      filter.createdAt = {};

      if (fromDate) {
        filter.createdAt.$gte =
          new Date(fromDate);
      }

      if (toDate) {
        const endDate =
          new Date(toDate);

        endDate.setHours(
          23,
          59,
          59,
          999
        );

        filter.createdAt.$lte =
          endDate;
      }
    }

    if (search) {
      filter.$or = [
        {
          assignmentNumber: {
            $regex: escapeRegex(search),
            $options: "i",
          },
        },
        {
          auditNumber: {
            $regex: escapeRegex(search),
            $options: "i",
          },
        },
        {
          restaurantName: {
            $regex: escapeRegex(search),
            $options: "i",
          },
        },
      ];
    }

    const pageNumber =
      Math.max(Number(page), 1);

    const limitNumber =
      Math.min(
        Math.max(Number(limit), 1),
        100
      );

    const skip =
      (pageNumber - 1) *
      limitNumber;

    const [
      assignments,
      total,
    ] = await Promise.all([
      AuditAssignment.find(filter)
        .sort({
          createdAt: -1,
        })
        .skip(skip)
        .limit(limitNumber)
        .populate({
          path: "audit",
          select:
            "auditNumber status result percentage categoryName scheduledDate paymentStatus",
        })
        .populate({
          path: "restaurant",
          select:
            "restaurantName name address city state phone email status",
        })
        .populate({
          path: "assignedBy",
          select:
            "name firstName lastName email role",
        }),

      AuditAssignment.countDocuments(
        filter
      ),
    ]);

    return sendSuccess(res, {
      assignments,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        pages: Math.ceil(
          total / limitNumber
        ),
      },
    });
  } catch (error) {
    console.error(
      "getMyAssignments:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch assignments."
    );
  }
};

/* =========================================================
   GET MY AUDITS
========================================================= */

export const getMyAudits = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access audits."
      );
    }

    const auditorId = getAuthUserId(req);

    if (!auditorId || !validObjectId(auditorId)) {
      return sendError(
        res,
        401,
        "Invalid auditor authentication."
      );
    }

    const {
      page = 1,
      limit = 10,
      status,
      result,
      search,
    } = req.query;

    const filter = {
      auditor: auditorId,
    };

    if (status) {
      filter.status = status;
    }

    if (result) {
      filter.result = result;
    }

    if (search) {
      filter.$or = [
        {
          auditNumber: {
            $regex: escapeRegex(search),
            $options: "i",
          },
        },
        {
          restaurantName: {
            $regex: escapeRegex(search),
            $options: "i",
          },
        },
      ];
    }

    const pageNumber =
      Math.max(Number(page), 1);

    const limitNumber =
      Math.min(
        Math.max(Number(limit), 1),
        100
      );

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
          .limit(limitNumber)
      ),

      Audit.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      audits,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        pages: Math.ceil(
          total / limitNumber
        ),
      },
    });
  } catch (error) {
    console.error(
      "getMyAudits:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch audits."
    );
  }
};

/* =========================================================
   GET ASSIGNMENT BY ID
========================================================= */

export const getAssignmentById = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access assignments."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    if (!validObjectId(id)) {
      return sendError(
        res,
        400,
        "Invalid assignment ID."
      );
    }

    const assignment =
      await AuditAssignment.findOne({
        _id: id,
        auditor: auditorId,
      })
        .populate({
          path: "audit",
        })
        .populate({
          path: "restaurant",
        })
        .populate({
          path: "auditor",
          select:
            "name firstName lastName email phone role",
        })
        .populate({
          path: "assignedBy",
          select:
            "name firstName lastName email role",
        });

    if (!assignment) {
      return sendError(
        res,
        404,
        "Assignment not found."
      );
    }

    return sendSuccess(res, {
      assignment,
    });
  } catch (error) {
    console.error(
      "getAssignmentById:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch assignment."
    );
  }
};

/* =========================================================
   GET AUDIT BY ID
========================================================= */

export const getMyAuditById = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access audits."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    if (!validObjectId(id)) {
      return sendError(
        res,
        400,
        "Invalid audit ID."
      );
    }

    const audit = await populateAudit(
      Audit.findOne({
        _id: id,
        auditor: auditorId,
      })
    );

    if (!audit) {
      return sendError(
        res,
        404,
        "Audit not found."
      );
    }

    const assignment =
      await AuditAssignment.findOne({
        audit: audit._id,
        auditor: auditorId,
      }).sort({
        createdAt: -1,
      });

    return sendSuccess(res, {
      audit,
      assignment,
    });
  } catch (error) {
    console.error(
      "getMyAuditById:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch audit."
    );
  }
};

/* =========================================================
   ACCEPT ASSIGNMENT
========================================================= */

export const acceptAssignment = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can accept assignments."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const assignment =
      await AuditAssignment.findOne({
        _id: id,
        auditor: auditorId,
      });

    if (!assignment) {
      return sendError(
        res,
        404,
        "Assignment not found."
      );
    }

    if (
      assignment.status !==
      "assigned"
    ) {
      return sendError(
        res,
        400,
        `Assignment cannot be accepted from "${assignment.status}" status.`
      );
    }

    assignment.status = "accepted";
    assignment.acceptedAt = new Date();

    await assignment.save();

    const audit = await Audit.findById(
      assignment.audit
    );

    if (audit) {
      audit.status = "accepted";

      await audit.save();
      await syncRelatedRecords(audit);
    }

    await createActivityLog({
      req,
      action: "AUDIT_ASSIGNMENT_ACCEPTED",
      category: "assignment",
      description: `Auditor accepted assignment ${assignment.assignmentNumber}.`,
      targetType: "Assignment",
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
    });

    if (assignment.assignedBy) {
      await createNotification({
        recipient:
          assignment.assignedBy,
        recipientName:
          assignment.assignedByName,
        recipientRole:
          assignment.assignedByRole ||
          "admin",
        type: "audit_accepted",
        category: "assignment",
        title: "Audit Assignment Accepted",
        message: `${assignment.auditorName} accepted assignment ${assignment.assignmentNumber}.`,
        actionUrl: `/admin/assignments/${assignment._id}`,
        actionLabel: "View Assignment",
        relatedType:
          "AuditAssignment",
        relatedId: assignment._id,
        relatedName:
          assignment.assignmentNumber,
        createdBy: auditorId,
        createdByName:
          assignment.auditorName,
      });
    }

    return sendSuccess(res, {
      message:
        "Assignment accepted successfully.",
      assignment,
      audit,
    });
  } catch (error) {
    console.error(
      "acceptAssignment:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to accept assignment."
    );
  }
};

/* =========================================================
   REJECT ASSIGNMENT
========================================================= */

export const rejectAssignment = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can reject assignments."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const {
      rejectionReason,
    } = req.body;

    if (!rejectionReason?.trim()) {
      return sendError(
        res,
        400,
        "Rejection reason is required."
      );
    }

    const assignment =
      await AuditAssignment.findOne({
        _id: id,
        auditor: auditorId,
      });

    if (!assignment) {
      return sendError(
        res,
        404,
        "Assignment not found."
      );
    }

    if (
      ![
        "assigned",
        "accepted",
      ].includes(
        assignment.status
      )
    ) {
      return sendError(
        res,
        400,
        "This assignment can no longer be rejected."
      );
    }

    assignment.status = "rejected";
    assignment.rejectionReason =
      rejectionReason.trim();
    assignment.rejectedAt =
      new Date();

    await assignment.save();

    const audit = await Audit.findById(
      assignment.audit
    );

    if (audit) {
      audit.status = "rejected";
      audit.rejectionReason =
        rejectionReason.trim();

      await audit.save();
    }

    await createActivityLog({
      req,
      action: "AUDIT_ASSIGNMENT_REJECTED",
      category: "assignment",
      description: `Auditor rejected assignment ${assignment.assignmentNumber}.`,
      targetType: "Assignment",
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
      newValues: {
        rejectionReason,
      },
    });

    if (assignment.assignedBy) {
      await createNotification({
        recipient:
          assignment.assignedBy,
        recipientName:
          assignment.assignedByName,
        recipientRole:
          assignment.assignedByRole ||
          "admin",
        type: "audit_rejected",
        category: "assignment",
        priority: "high",
        title: "Audit Assignment Rejected",
        message: `${assignment.auditorName} rejected assignment ${assignment.assignmentNumber}. Reason: ${rejectionReason}`,
        actionUrl: `/admin/assignments/${assignment._id}`,
        actionLabel: "View Assignment",
        relatedType:
          "AuditAssignment",
        relatedId: assignment._id,
        relatedName:
          assignment.assignmentNumber,
        createdBy: auditorId,
        createdByName:
          assignment.auditorName,
      });
    }

    return sendSuccess(res, {
      message:
        "Assignment rejected successfully.",
      assignment,
      audit,
    });
  } catch (error) {
    console.error(
      "rejectAssignment:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to reject assignment."
    );
  }
};

/* =========================================================
   START AUDIT
========================================================= */

export const startAudit = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can start audits."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const audit = await Audit.findOne({
      _id: id,
      auditor: auditorId,
    });

    if (!audit) {
      return sendError(
        res,
        404,
        "Audit not found."
      );
    }

    if (audit.status === "in_progress") {
      return sendSuccess(res, { message: "Audit is already in progress.", audit });
    }
    if ( !["assigned", "accepted", "rejected"].includes(audit.status)
    ) {
      return sendError(
        res,
        400,
        `Audit cannot be started from "${audit.status}" status.`
      );
    }

    audit.status = "in_progress";
    audit.startedAt = new Date();

    await audit.save();
    await syncRelatedRecords(audit);

    const assignment =
      await AuditAssignment.findOne({
        audit: audit._id,
        auditor: auditorId,
      }).sort({
        createdAt: -1,
      });

    if (assignment) {
      assignment.status =
        "in_progress";

      assignment.startedAt =
        new Date();

      await assignment.save();
    }

    if (audit.restaurant) {
      await Restaurant.findByIdAndUpdate(
        audit.restaurant,
        {
          $set: {
            auditStatus:
              "in_progress",
          },
        }
      );
    }

    await createActivityLog({
      req,
      action: "AUDIT_STARTED",
      category: "audit",
      description: `Auditor started audit ${audit.auditNumber}.`,
      targetType: "Audit",
      targetId: audit._id,
      targetName: audit.auditNumber,
    });

    return sendSuccess(res, {
      message:
        "Audit started successfully.",
      audit,
      assignment,
    });
  } catch (error) {
    console.error(
      "startAudit:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to start audit."
    );
  }
};

/* =========================================================
   GET AUDIT QUESTIONS
========================================================= */

export const getAuditQuestions = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access audit questions."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const audit = await Audit.findOne({
      _id: id,
      auditor: auditorId,
    }).select(
      "auditNumber category questions status"
    );

    if (!audit) {
      return sendError(
        res,
        404,
        "Audit not found."
      );
    }

    let questions = [];

    if (
      Array.isArray(audit.questions) &&
      audit.questions.length > 0
    ) {
      questions =
        audit.questions;
    } else {
      const filter = {
        isActive: true,
      };

      if (audit.category) {
        filter.category =
          audit.category;
      }

      questions =
        await AuditQuestion.find(
          filter
        ).sort({
          order: 1,
        });
    }

    return sendSuccess(res, {
      auditId: audit._id,
      auditNumber:
        audit.auditNumber,
      questions,
    });
  } catch (error) {
    console.error(
      "getAuditQuestions:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch audit questions."
    );
  }
};

/* =========================================================
   GET AUDIT RESPONSES
========================================================= */

export const getAuditResponses = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access responses."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const audit = await Audit.findOne({
      _id: id,
      auditor: auditorId,
    }).select("_id auditNumber");

    if (!audit) {
      return sendError(
        res,
        404,
        "Audit not found."
      );
    }

    const responses =
      await AuditResponse.find({
        audit: audit._id,
      })
        .sort({
          createdAt: 1,
        })
        .populate({
          path: "question",
          select:
            "questionNumber question categoryName section type options",
        })
        .populate({
          path: "category",
          select:
            "name code type",
        })
        .populate({
          path: "evidence",
          select:
            "evidenceNumber title type fileUrl thumbnailUrl status",
        })
        .populate({
          path: "correctiveAction",
          select:
            "actionNumber title status priority dueDate",
        });

    return sendSuccess(res, {
      audit,
      responses,
    });
  } catch (error) {
    console.error(
      "getAuditResponses:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch audit responses."
    );
  }
};

/* =========================================================
   SUBMIT / SAVE RESPONSE
========================================================= */

export const saveAuditResponse = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can submit responses."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const {
      questionId,
      answer,
      normalizedAnswer,
      comment = "",
      score = 0,
      result = "pending",
      status = "answered",
      evidenceRequired = false,
      evidenceIds = [],
      correctiveActionRequired = false,
    } = req.body;

    if (
      !questionId ||
      !validObjectId(questionId)
    ) {
      return sendError(
        res,
        400,
        "Valid questionId is required."
      );
    }

    const audit = await Audit.findOne({
      _id: id,
      auditor: auditorId,
    });

    if (!audit) {
      return sendError(
        res,
        404,
        "Audit not found."
      );
    }

    if (
      !["assigned", "accepted", "in_progress", "rejected"].includes(audit.status)
    ) {
      return sendError(
        res,
        400,
        `Responses cannot be submitted when audit status is "${audit.status}".`
      );
    }

    const question =
      await AuditQuestion.findById(
        questionId
      );

    if (!question) {
      return sendError(
        res,
        404,
        "Audit question not found."
      );
    }

    if (!auditContainsQuestion(audit, question)) {
      return sendError(res, 400, "This question does not belong to the assigned audit.");
    }

    if (!["pass", "fail", "not_applicable", "pending"].includes(String(result))) {
      return sendError(res, 400, "Invalid question result.");
    }

    if (!["answered", "pending"].includes(String(status))) {
      return sendError(res, 400, "Invalid response status.");
    }

    let finalEvidenceIds =
      Array.isArray(evidenceIds)
        ? evidenceIds.filter(
            validObjectId
          )
        : [];

    if (evidenceRequired && result === "fail" && finalEvidenceIds.length === 0) {
      const existingEvidence = await AuditEvidence.exists({
        audit: audit._id,
        question: question._id,
        status: { $ne: "deleted" },
      });

      if (!existingEvidence) {
        return sendError(
          res,
          400,
          "Evidence is required for this failed question."
        );
      }
    }

    if (
      finalEvidenceIds.length > 0
    ) {
      const evidenceCount =
        await AuditEvidence.countDocuments(
          {
            _id: {
              $in: finalEvidenceIds,
            },
            audit: audit._id,
          }
        );

      if (
        evidenceCount !==
        finalEvidenceIds.length
      ) {
        return sendError(
          res,
          400,
          "One or more evidence records are invalid."
        );
      }
    }

    const maxScore =
      Number(
        question.maxScore || 0
      );

    let finalScore = Number(score ?? 0);

    if (!Number.isFinite(finalScore) || finalScore < 0) {
      return sendError(res, 400, "Score must be a valid non-negative number.");
    }

    if (finalScore > maxScore) finalScore = maxScore;
    if (result === "not_applicable") finalScore = 0;

    const responseNumber = `RES-${Date.now()}-${Math.floor(
      Math.random() * 10000
    )}`;

    let response =
      await AuditResponse.findOne({
        audit: audit._id,
        question: question._id,
      });

    if (!response) {
      response =
        new AuditResponse({
          responseNumber,

          audit: audit._id,
          auditNumber:
            audit.auditNumber,

          restaurant:
            audit.restaurant,
          restaurantName:
            audit.restaurantName,

          question:
            question._id,
          questionNumber:
            question.questionNumber,
          questionText:
            question.question,

          category:
            question.category,
          categoryName:
            question.categoryName,
          section:
            question.section,

          answerType:
            question.type,

          answeredBy: auditorId,
          answeredByName:
            getUserName(
              getAuthUser(req)
            ),
          answeredByRole:
            "auditor",

          questionSnapshot:
            question.toObject(),
        });
    }

    response.answer = answer;

    response.normalizedAnswer =
      normalizedAnswer !==
      undefined
        ? String(
            normalizedAnswer
          )
        : answer !== undefined &&
          answer !== null
        ? String(answer)
        : "";

    response.comment =
      comment || "";

    response.score =
      finalScore;

    response.maxScore =
      maxScore;

    response.weight =
      Number(
        question.weight || 1
      );

    response.result =
      result;

    response.status =
      result === "pending" ? "pending" : "answered";

    response.evidenceRequired =
      Boolean(evidenceRequired);

    response.evidence =
      finalEvidenceIds;

    response.evidenceCount =
      finalEvidenceIds.length;

    response.correctiveActionRequired =
      Boolean(
        correctiveActionRequired
      );

    response.lastUpdatedAt =
      new Date();

    if (
      !response.answeredAt
    ) {
      response.answeredAt =
        new Date();
    }

    await response.save();

    /* -------------------------------------------------------
       UPDATE AUDIT QUESTION SNAPSHOT
    ------------------------------------------------------- */

    const questionSnapshot =
      audit.questions?.find(
        (item) =>
          String(getSnapshotQuestionId(item)) ===
          String(question._id)
      );

    if (questionSnapshot) {
      questionSnapshot.answer =
        answer;

      questionSnapshot.comment =
        comment || "";

      questionSnapshot.score =
        finalScore;

      questionSnapshot.status =
        result === "pass"
          ? "passed"
          : result === "fail"
          ? "failed"
          : result ===
            "not_applicable"
          ? "not_applicable"
          : "pending";

      questionSnapshot.answeredAt =
        new Date();
    }

    /* -------------------------------------------------------
       RECALCULATE AUDIT
    ------------------------------------------------------- */

    let answeredQuestions = 0;
    let passedQuestions = 0;
    let failedQuestions = 0;
    let notApplicableQuestions = 0;

    let totalScore = 0;
    let maximumScore = 0;

    const questionList =
      Array.isArray(
        audit.questions
      )
        ? audit.questions
        : [];

    for (const item of questionList) {
      const itemMaxScore =
        Number(
          item.maxScore || 0
        );

      if (item.status !== "not_applicable") {
        maximumScore += itemMaxScore;
      }

      if (
        item.answer !==
          undefined &&
        item.answer !== null &&
        item.answer !== ""
      ) {
        answeredQuestions++;
      }

      if (
        item.status === "passed"
      ) {
        passedQuestions++;
      }

      if (
        item.status === "failed"
      ) {
        failedQuestions++;
      }

      if (
        item.status ===
        "not_applicable"
      ) {
        notApplicableQuestions++;
      }

      if (
        item.status !==
        "not_applicable"
      ) {
        totalScore +=
          Number(
            item.score || 0
          );
      }
    }

    audit.totalQuestions =
      questionList.length;

    audit.answeredQuestions =
      answeredQuestions;

    audit.passedQuestions =
      passedQuestions;

    audit.failedQuestions =
      failedQuestions;

    audit.notApplicableQuestions =
      notApplicableQuestions;

    audit.totalScore =
      totalScore;

    audit.maximumScore =
      maximumScore;

    audit.percentage =
      maximumScore > 0
        ? Number(
            (
              (totalScore /
                maximumScore) *
              100
            ).toFixed(2)
          )
        : 0;

    if (["assigned", "accepted", "rejected"].includes(audit.status)) {
      applyAuditStatus(audit, "in_progress");
    }
    await audit.save();
    await syncRelatedRecords(audit);

    /* -------------------------------------------------------
       UPDATE ASSIGNMENT PROGRESS
    ------------------------------------------------------- */

    const assignment =
      await AuditAssignment.findOne(
        {
          audit: audit._id,
          auditor: auditorId,
        }
      ).sort({
        createdAt: -1,
      });

    if (assignment) {
      assignment.completionPercentage =
        audit.totalQuestions > 0
          ? Math.round(
              (answeredQuestions /
                audit.totalQuestions) *
                100
            )
          : 0;

      if (
        assignment.status ===
        "accepted"
      ) {
        assignment.status =
          "in_progress";

        assignment.startedAt =
          assignment.startedAt ||
          new Date();
      }

      await assignment.save();
    }

    await createActivityLog({
      req,
      action: "AUDIT_RESPONSE_SAVED",
      category: "audit",
      description: `Auditor saved response for question ${question.questionNumber} in audit ${audit.auditNumber}.`,
      targetType: "Audit",
      targetId: audit._id,
      targetName: audit.auditNumber,
      newValues: {
        questionId,
        result,
        score: finalScore,
        evidenceCount:
          finalEvidenceIds.length,
      },
    });

    return sendSuccess(res, {
      message:
        "Audit response saved successfully.",
      response,
      audit,
      assignment,
    });
  } catch (error) {
    console.error(
      "saveAuditResponse:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to save audit response."
    );
  }
};

/* =========================================================
   GET AUDIT EVIDENCE
========================================================= */

export const getAuditEvidence = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access evidence."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const audit = await Audit.findOne({
      _id: id,
      auditor: auditorId,
    }).select(
      "_id auditNumber restaurant"
    );

    if (!audit) {
      return sendError(
        res,
        404,
        "Audit not found."
      );
    }

    const evidence =
      await AuditEvidence.find({
        audit: audit._id,
        uploadedBy: auditorId,
        status: {
          $ne: "deleted",
        },
      })
        .sort({
          createdAt: -1,
        })
        .populate({
          path: "question",
          select:
            "questionNumber question",
        })
        .populate({
          path: "category",
          select:
            "name code",
        });

    return sendSuccess(res, {
      evidence,
    });
  } catch (error) {
    console.error(
      "getAuditEvidence:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch audit evidence."
    );
  }
};

/* =========================================================
   CREATE EVIDENCE RECORD
========================================================= */

export const createEvidence = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can upload evidence."
      );
    }

    const auditorId = getAuthUserId(req);
    const auditor =
      getAuthUser(req);

    const { id } = req.params;

    const {
      questionId,
      title,
      description = "",
      type = "image",
      fileUrl,
      fileName,
      originalFileName,
      mimeType,
      fileSize,
      fileExtension,
      thumbnailUrl,
      storageProvider = "local",
      storagePath,
      publicId,
      width,
      height,
      duration,
      capturedAt,
      location,
      device,
      notes = "",
    } = req.body;

    const audit = await Audit.findOne({
      _id: id,
      auditor: auditorId,
    });

    if (!audit) {
      return sendError(
        res,
        404,
        "Audit not found."
      );
    }

    if (
      !title?.trim()
    ) {
      return sendError(
        res,
        400,
        "Evidence title is required."
      );
    }

    if (!fileUrl) {
      return sendError(
        res,
        400,
        "fileUrl is required."
      );
    }

    let question = null;

    if (questionId) {
      if (!validObjectId(questionId)) {
        return sendError(
          res,
          400,
          "Invalid questionId."
        );
      }

      question =
        await AuditQuestion.findById(
          questionId
        );

      if (!question) {
        return sendError(
          res,
          404,
          "Question not found."
        );
      }

      if (!auditContainsQuestion(audit, question)) {
        return sendError(res, 400, "This question does not belong to the assigned audit.");
      }
    }

    const evidenceNumber = `EVD-${Date.now()}-${Math.floor(
      Math.random() * 10000
    )}`;

    const evidence =
      await AuditEvidence.create({
        evidenceNumber,

        audit: audit._id,
        auditNumber:
          audit.auditNumber,

        restaurant:
          audit.restaurant,
        restaurantName:
          audit.restaurantName,

        question:
          question?._id || null,

        questionText:
          question?.question || "",

        category:
          question?.category ||
          audit.category ||
          null,

        categoryName:
          question?.categoryName ||
          audit.categoryName ||
          "",

        type,

        title:
          title.trim(),

        description,

        originalFileName,
        fileName,
        mimeType,
        fileSize,
        fileExtension,

        storageProvider,

        fileUrl,
        publicId,
        storagePath,

        thumbnailUrl,

        width,
        height,
        duration,

        uploadedBy:
          auditorId,

        uploadedByName:
          getUserName(auditor),

        uploadedByRole:
          "auditor",

        uploadedAt:
          new Date(),

        capturedAt,

        location,

        device,

        userAgent:
          req.headers?.[
            "user-agent"
          ] || "",

        notes,

        status: "uploaded",
      });

    await createActivityLog({
      req,
      action: "AUDIT_EVIDENCE_UPLOADED",
      category: "audit",
      description: `Auditor uploaded evidence ${evidence.evidenceNumber} for audit ${audit.auditNumber}.`,
      targetType: "Audit",
      targetId: audit._id,
      targetName: audit.auditNumber,
      newValues: {
        evidenceId:
          evidence._id,
        evidenceNumber:
          evidence.evidenceNumber,
        type,
      },
    });

    return res.status(201).json({
      success: true,
      message:
        "Evidence uploaded successfully.",
      evidence,
    });
  } catch (error) {
    console.error(
      "createEvidence:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to create evidence."
    );
  }
};

/* =========================================================
   DELETE EVIDENCE
========================================================= */

export const deleteEvidence = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can delete evidence."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const evidence =
      await AuditEvidence.findOne({
        _id: id,
        uploadedBy: auditorId,
      });

    if (!evidence) {
      return sendError(
        res,
        404,
        "Evidence not found."
      );
    }

    if (
      evidence.status ===
      "verified"
    ) {
      return sendError(
        res,
        400,
        "Verified evidence cannot be deleted."
      );
    }

    evidence.status = "deleted";

    await evidence.save();

    await createActivityLog({
      req,
      action: "AUDIT_EVIDENCE_DELETED",
      category: "audit",
      description: `Auditor deleted evidence ${evidence.evidenceNumber}.`,
      targetType: "AuditEvidence",
      targetId: evidence._id,
      targetName:
        evidence.evidenceNumber,
    });

    return sendSuccess(res, {
      message:
        "Evidence deleted successfully.",
    });
  } catch (error) {
    console.error(
      "deleteEvidence:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to delete evidence."
    );
  }
};

/* =========================================================
   GET CORRECTIVE ACTIONS
========================================================= */

export const getCorrectiveActions = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access corrective actions."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const audit = await Audit.findOne({
      _id: id,
      auditor: auditorId,
    }).select(
      "_id auditNumber restaurant"
    );

    if (!audit) {
      return sendError(
        res,
        404,
        "Audit not found."
      );
    }

    const actions =
      await CorrectiveAction.find({
        audit: audit._id,
      })
        .sort({
          createdAt: -1,
        })
        .populate({
          path: "question",
          select:
            "questionNumber question",
        })
        .populate({
          path: "category",
          select:
            "name code",
        })
        .populate({
          path: "assignedTo",
          select:
            "name firstName lastName email role",
        });

    return sendSuccess(res, {
      actions,
    });
  } catch (error) {
    console.error(
      "getCorrectiveActions:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch corrective actions."
    );
  }
};

/* =========================================================
   CREATE CORRECTIVE ACTION
========================================================= */

export const createCorrectiveAction = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can create corrective actions."
      );
    }

    const auditorId = getAuthUserId(req);
    const auditor =
      getAuthUser(req);

    const { id } = req.params;

    const {
      questionId,
      title,
      description,
      finding,
      rootCause = "",
      actionRequired,
      proposedSolution = "",
      priority = "medium",
      dueDate,
      notes = "",
    } = req.body;

    const audit = await Audit.findOne({
      _id: id,
      auditor: auditorId,
    });

    if (!audit) {
      return sendError(
        res,
        404,
        "Audit not found."
      );
    }

    if (!title?.trim()) {
      return sendError(
        res,
        400,
        "Corrective action title is required."
      );
    }

    if (!actionRequired?.trim()) {
      return sendError(
        res,
        400,
        "Action required is required."
      );
    }

    let question = null;

    if (questionId) {
      if (!validObjectId(questionId)) {
        return sendError(
          res,
          400,
          "Invalid questionId."
        );
      }

      question =
        await AuditQuestion.findById(
          questionId
        );

      if (!question) {
        return sendError(
          res,
          404,
          "Question not found."
        );
      }

      if (!auditContainsQuestion(audit, question)) {
        return sendError(res, 400, "This question does not belong to the assigned audit.");
      }
    }

    const actionNumber = `CA-${Date.now()}-${Math.floor(
      Math.random() * 10000
    )}`;

    const correctiveAction =
      await CorrectiveAction.create({
        actionNumber,

        audit: audit._id,
        auditNumber:
          audit.auditNumber,

        restaurant:
          audit.restaurant,
        restaurantName:
          audit.restaurantName,

        question:
          question?._id || null,

        questionNumber:
          question?.questionNumber || "",

        questionText:
          question?.question || "",

        category:
          question?.category ||
          audit.category ||
          null,

        categoryName:
          question?.categoryName ||
          audit.categoryName ||
          "",

        title:
          title.trim(),

        description:
          description || "",

        finding:
          finding || "",

        rootCause,

        actionRequired:
          actionRequired.trim(),

        proposedSolution,

        priority,

        status: "open",

        assignedTo:
          auditorId,

        assignedToName:
          getUserName(auditor),

        assignedToEmail:
          auditor?.email || "",

        assignedBy:
          auditorId,

        assignedByName:
          getUserName(auditor),

        assignedAt:
          new Date(),

        createdAtAudit:
          new Date(),

        dueDate,

        internalNotes:
          notes,
      });

    await createActivityLog({
      req,
      action:
        "CORRECTIVE_ACTION_CREATED",
      category:
        "corrective_action",
      description: `Auditor created corrective action ${correctiveAction.actionNumber}.`,
      targetType:
        "CorrectiveAction",
      targetId:
        correctiveAction._id,
      targetName:
        correctiveAction.actionNumber,
    });

    return res.status(201).json({
      success: true,
      message:
        "Corrective action created successfully.",
      correctiveAction,
    });
  } catch (error) {
    console.error(
      "createCorrectiveAction:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to create corrective action."
    );
  }
};

/* =========================================================
   UPDATE CORRECTIVE ACTION
========================================================= */

export const updateCorrectiveAction = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can update corrective actions."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const action =
      await CorrectiveAction.findOne({
        _id: id,
        $or: [
          {
            assignedTo: auditorId,
          },
          {
            assignedBy: auditorId,
          },
        ],
      });

    if (!action) {
      return sendError(
        res,
        404,
        "Corrective action not found."
      );
    }

    const allowedFields = [
      "description",
      "rootCause",
      "proposedSolution",
      "dueDate",
      "resolution",
      "resolutionNotes",
      "completionPercentage",
      "internalNotes",
    ];

    // Status transitions are handled by submitCorrectiveAction.
    // The generic update endpoint must not allow an auditor to mark an
    // action submitted/resolved or bypass the dedicated submission checks.
    if (req.body.status !== undefined && req.body.status !== "in_progress") {
      return sendError(
        res,
        400,
        "Use the corrective-action submission workflow to change its status."
      );
    }

    if (req.body.completionPercentage !== undefined) {
      const percentage = Number(req.body.completionPercentage);
      if (!Number.isFinite(percentage) || percentage < 0 || percentage > 99) {
        return sendError(
          res,
          400,
          "Completion percentage must be between 0 and 99. Submit the action to mark it 100% complete."
        );
      }
    }

    if (
      req.body.status === "in_progress" &&
      !["open", "assigned", "in_progress"].includes(action.status)
    ) {
      return sendError(
        res,
        400,
        "This corrective action cannot be moved to in-progress from its current status."
      );
    }

    const oldValues = {};

    for (const field of allowedFields) {
      if (
        Object.prototype.hasOwnProperty.call(
          req.body,
          field
        )
      ) {
        oldValues[field] =
          action[field];

        action[field] =
          req.body[field];
      }
    }

    if (req.body.status === "in_progress") {
      action.status = "in_progress";
      action.startedAt = action.startedAt || new Date();
    }

    await action.save();

    await createActivityLog({
      req,
      action:
        "CORRECTIVE_ACTION_UPDATED",
      category:
        "corrective_action",
      description: `Auditor updated corrective action ${action.actionNumber}.`,
      targetType:
        "CorrectiveAction",
      targetId: action._id,
      targetName:
        action.actionNumber,
      oldValues,
      newValues: req.body,
    });

    return sendSuccess(res, {
      message:
        "Corrective action updated successfully.",
      correctiveAction: action,
    });
  } catch (error) {
    console.error(
      "updateCorrectiveAction:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to update corrective action."
    );
  }
};

/* =========================================================
   SUBMIT CORRECTIVE ACTION
========================================================= */

export const submitCorrectiveAction = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can submit corrective actions."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const action =
      await CorrectiveAction.findOne({
        _id: id,
        assignedTo: auditorId,
      });

    if (!action) {
      return sendError(
        res,
        404,
        "Corrective action not found."
      );
    }

    if (
      ![
        "open",
        "assigned",
        "in_progress",
      ].includes(
        action.status
      )
    ) {
      return sendError(
        res,
        400,
        `Corrective action cannot be submitted from "${action.status}" status.`
      );
    }

    if (
      !action.resolution?.trim()
    ) {
      return sendError(
        res,
        400,
        "Resolution is required before submission."
      );
    }

    action.status = "submitted";
    action.submittedAt =
      new Date();

    action.completionPercentage =
      100;

    await action.save();

    await createActivityLog({
      req,
      action:
        "CORRECTIVE_ACTION_SUBMITTED",
      category:
        "corrective_action",
      description: `Auditor submitted corrective action ${action.actionNumber}.`,
      targetType:
        "CorrectiveAction",
      targetId: action._id,
      targetName:
        action.actionNumber,
    });

    return sendSuccess(res, {
      message:
        "Corrective action submitted successfully.",
      correctiveAction: action,
    });
  } catch (error) {
    console.error(
      "submitCorrectiveAction:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to submit corrective action."
    );
  }
};

/* =========================================================
   SUBMIT AUDIT
========================================================= */

export const submitAudit = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can submit audits."
      );
    }

    const auditorId = getAuthUserId(req);
    const { id } = req.params;

    const audit = await Audit.findOne({
      _id: id,
      auditor: auditorId,
    });

    if (!audit) {
      return sendError(
        res,
        404,
        "Audit not found."
      );
    }

    if (
      !["in_progress", "rejected"].includes(audit.status)
    ) {
      return sendError(
        res,
        400,
        `Audit cannot be submitted from "${audit.status}" status.`
      );
    }

    const responses =
      await AuditResponse.find({
        audit: audit._id,
      }).select(
        "question result status"
      );

    const responseMap =
      new Map();

    for (const response of responses) {
      responseMap.set(
        String(response.question),
        response
      );
    }

    const requiredQuestions =
      Array.isArray(
        audit.questions
      )
        ? audit.questions.filter(
            (question) =>
              question.required === true
          )
        : [];

    const unanswered =
      requiredQuestions.filter(
        (question) => {
          const response =
            responseMap.get(
              String(
                getSnapshotQuestionId(question)
              )
            );

          return (
            !response ||
            ![
              "answered",
              "approved",
            ].includes(
              response.status
            )
          );
        }
      );

    if (
      unanswered.length > 0
    ) {
      return sendError(
        res,
        400,
        `Please answer all required questions before submitting. ${unanswered.length} question(s) remaining.`
      );
    }

    const failedResponses = responses.filter(
      (response) => response.result === "fail"
    );

    for (const failedResponse of failedResponses) {
      const hasEvidence = await AuditEvidence.exists({
        audit: audit._id,
        question: failedResponse.question,
        status: { $ne: "deleted" },
      });

      if (!hasEvidence) {
        return sendError(
          res,
          400,
          "Evidence is required for every failed question before submitting the audit."
        );
      }
    }

    audit.status = "submitted";
    audit.submittedAt = new Date();
    await audit.save();
    await syncRelatedRecords(audit);

    const assignment =
      await AuditAssignment.findOne({
        audit: audit._id,
        auditor: auditorId,
      }).sort({
        createdAt: -1,
      });

    if (assignment) {
      assignment.status =
        "submitted";

      assignment.submittedAt =
        new Date();

      assignment.completionPercentage =
        100;

      await assignment.save();
    }

    if (audit.restaurant) {
      await Restaurant.findByIdAndUpdate(
        audit.restaurant,
        {
          $set: {
            auditStatus:
              "under_review",
          },
        }
      );
    }

    await createActivityLog({
      req,
      action: "AUDIT_SUBMITTED",
      category: "audit",
      description: `Auditor submitted audit ${audit.auditNumber} for review.`,
      targetType: "Audit",
      targetId: audit._id,
      targetName: audit.auditNumber,
    });

    return sendSuccess(res, {
      message:
        "Audit submitted successfully for review.",
      audit,
      assignment,
    });
  } catch (error) {
    console.error(
      "submitAudit:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to submit audit."
    );
  }
};

/* =========================================================
   GET AUDIT HISTORY
========================================================= */

export const getAuditHistory = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access audit history."
      );
    }

    const auditorId = getAuthUserId(req);

    const {
      page = 1,
      limit = 20,
      search,
      result,
    } = req.query;

    const filter = {
      auditor: auditorId,
      status: {
        $in: [
          "submitted",
          "under_review",
          "approved",
          "rejected",
          "completed",
          "cancelled",
        ],
      },
    };

    if (result) {
      filter.result = result;
    }

    if (search) {
      filter.$or = [
        {
          auditNumber: {
            $regex: escapeRegex(search),
            $options: "i",
          },
        },
        {
          restaurantName: {
            $regex: escapeRegex(search),
            $options: "i",
          },
        },
      ];
    }

    const pageNumber =
      Math.max(Number(page), 1);

    const limitNumber =
      Math.min(
        Math.max(Number(limit), 1),
        100
      );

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
            completedAt: -1,
            updatedAt: -1,
          })
          .skip(skip)
          .limit(limitNumber)
      ),

      Audit.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      audits,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        pages: Math.ceil(
          total / limitNumber
        ),
      },
    });
  } catch (error) {
    console.error(
      "getAuditHistory:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch audit history."
    );
  }
};

/* =========================================================
   GET AUDITOR STATISTICS
========================================================= */

export const getAuditorStats = async (
  req,
  res
) => {
  try {
    if (!isAuditor(req)) {
      return sendError(
        res,
        403,
        "Only auditors can access statistics."
      );
    }

    const auditorId = getAuthUserId(req);

    const [
      assignmentStats,
      auditStats,
      resultStats,
      averageScore,
      evidenceCount,
      correctiveActionCount,
    ] = await Promise.all([
      AuditAssignment.aggregate([
        {
          $match: {
            auditor:
              new mongoose.Types.ObjectId(
                auditorId
              ),
          },
        },
        {
          $group: {
            _id: "$status",
            count: {
              $sum: 1,
            },
          },
        },
      ]),

      Audit.aggregate([
        {
          $match: {
            auditor:
              new mongoose.Types.ObjectId(
                auditorId
              ),
          },
        },
        {
          $group: {
            _id: "$status",
            count: {
              $sum: 1,
            },
          },
        },
      ]),

      Audit.aggregate([
        {
          $match: {
            auditor:
              new mongoose.Types.ObjectId(
                auditorId
              ),
          },
        },
        {
          $group: {
            _id: "$result",
            count: {
              $sum: 1,
            },
          },
        },
      ]),

      Audit.aggregate([
        {
          $match: {
            auditor:
              new mongoose.Types.ObjectId(
                auditorId
              ),
            percentage: {
              $gte: 0,
            },
          },
        },
        {
          $group: {
            _id: null,
            average: {
              $avg: "$percentage",
            },
          },
        },
      ]),

      AuditEvidence.countDocuments({
        uploadedBy: auditorId,
        status: { $ne: "deleted" },
      }),

      CorrectiveAction.countDocuments({
        assignedTo: auditorId,
      }),
    ]);

    return sendSuccess(res, {
      assignmentStats,
      auditStats,
      resultStats,

      averageScore:
        averageScore.length > 0
          ? Number(
              averageScore[0]
                .average.toFixed(2)
            )
          : 0,

      evidenceCount,
      correctiveActionCount,
    });
  } catch (error) {
    console.error(
      "getAuditorStats:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch auditor statistics."
    );
  }
};

/* =========================================================
   GET NOTIFICATIONS
========================================================= */

export const getAuditorNotifications =
  async (req, res) => {
    try {
      if (!isAuditor(req)) {
        return sendError(
          res,
          403,
          "Only auditors can access notifications."
        );
      }

      const auditorId =
        getAuthUserId(req);

      const {
        page = 1,
        limit = 20,
        unreadOnly = false,
      } = req.query;

      const filter = {
        recipient: auditorId,
        isArchived: false,
      };

      if (
        String(unreadOnly) ===
        "true"
      ) {
        filter.isRead = false;
      }

      const pageNumber =
        Math.max(Number(page), 1);

      const limitNumber =
        Math.min(
          Math.max(Number(limit), 1),
          100
        );

      const skip =
        (pageNumber - 1) *
        limitNumber;

      const [
        notifications,
        total,
        unreadCount,
      ] = await Promise.all([
        Notification.find(filter)
          .sort({
            createdAt: -1,
          })
          .skip(skip)
          .limit(limitNumber),

        Notification.countDocuments(
          filter
        ),

        Notification.countDocuments({
          recipient: auditorId,
          isArchived: false,
          isRead: false,
        }),
      ]);

      return sendSuccess(res, {
        notifications,

        unreadCount,

        pagination: {
          page: pageNumber,
          limit: limitNumber,
          total,
          pages: Math.ceil(
            total / limitNumber
          ),
        },
      });
    } catch (error) {
      console.error(
        "getAuditorNotifications:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to fetch notifications."
      );
    }
  };

/* =========================================================
   MARK NOTIFICATION AS READ
========================================================= */

export const markNotificationRead =
  async (req, res) => {
    try {
      if (!isAuditor(req)) {
        return sendError(
          res,
          403,
          "Only auditors can update notifications."
        );
      }

      const auditorId =
        getAuthUserId(req);

      const { id } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid notification ID."
        );
      }

      const notification =
        await Notification.findOne({
          _id: id,
          recipient: auditorId,
        });

      if (!notification) {
        return sendError(
          res,
          404,
          "Notification not found."
        );
      }

      notification.isRead = true;
      notification.readAt =
        new Date();

      await notification.save();

      return sendSuccess(res, {
        message:
          "Notification marked as read.",
        notification,
      });
    } catch (error) {
      console.error(
        "markNotificationRead:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to update notification."
      );
    }
  };

/* =========================================================
   MARK ALL NOTIFICATIONS AS READ
========================================================= */

export const markAllNotificationsRead =
  async (req, res) => {
    try {
      if (!isAuditor(req)) {
        return sendError(
          res,
          403,
          "Only auditors can update notifications."
        );
      }

      const auditorId =
        getAuthUserId(req);

      await Notification.updateMany(
        {
          recipient: auditorId,
          isRead: false,
        },
        {
          $set: {
            isRead: true,
            readAt: new Date(),
          },
        }
      );

      return sendSuccess(res, {
        message:
          "All notifications marked as read.",
      });
    } catch (error) {
      console.error(
        "markAllNotificationsRead:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to update notifications."
      );
    }
  };

/* =========================================================
   GET NOTIFICATION COUNT
========================================================= */

export const getNotificationCount =
  async (req, res) => {
    try {
      if (!isAuditor(req)) {
        return sendError(
          res,
          403,
          "Only auditors can access notification count."
        );
      }

      const auditorId =
        getAuthUserId(req);

      const unreadCount =
        await Notification.countDocuments({
          recipient: auditorId,
          isRead: false,
          isArchived: false,
        });

      return sendSuccess(res, {
        unreadCount,
      });
    } catch (error) {
      console.error(
        "getNotificationCount:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to fetch notification count."
      );
    }
  };

/* =========================================================
   UPDATE AUDIT PROGRESS
========================================================= */

export const updateAuditProgress =
  async (req, res) => {
    try {
      if (!isAuditor(req)) {
        return sendError(
          res,
          403,
          "Only auditors can update audit progress."
        );
      }

      const auditorId =
        getAuthUserId(req);

      const { id } = req.params;

      const {
        completionPercentage,
      } = req.body;

      const percentage =
        Number(
          completionPercentage
        );

      if (
        Number.isNaN(percentage) ||
        percentage < 0 ||
        percentage > 100
      ) {
        return sendError(
          res,
          400,
          "Completion percentage must be between 0 and 100."
        );
      }

      const audit =
        await Audit.findOne({
          _id: id,
          auditor: auditorId,
        });

      if (!audit) {
        return sendError(
          res,
          404,
          "Audit not found."
        );
      }

      const assignment =
        await AuditAssignment.findOne(
          {
            audit: audit._id,
            auditor: auditorId,
          }
        ).sort({
          createdAt: -1,
        });

      if (!assignment) {
        return sendError(
          res,
          404,
          "Audit assignment not found."
        );
      }

      assignment.completionPercentage =
        Math.round(
          percentage
        );

      if (
        percentage > 0 &&
        assignment.status ===
          "accepted"
      ) {
        assignment.status =
          "in_progress";

        assignment.startedAt =
          assignment.startedAt ||
          new Date();

        audit.status =
          "in_progress";

        audit.startedAt =
          audit.startedAt ||
          new Date();

        await audit.save();
      }

      await assignment.save();

      return sendSuccess(res, {
        message:
          "Audit progress updated successfully.",
        completionPercentage:
          assignment.completionPercentage,
        assignment,
        audit,
      });
    } catch (error) {
      console.error(
        "updateAuditProgress:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to update audit progress."
      );
    }
  };

/* =========================================================
   GET AUDITOR ASSIGNMENT SUMMARY
========================================================= */

export const getAssignmentSummary =
  async (req, res) => {
    try {
      if (!isAuditor(req)) {
        return sendError(
          res,
          403,
          "Only auditors can access assignment summary."
        );
      }

      const auditorId =
        getAuthUserId(req);

      const assignments =
        await AuditAssignment.find({
          auditor: auditorId,
        })
          .sort({
            dueDate: 1,
          })
          .populate({
            path: "audit",
            select:
              "auditNumber status result percentage scheduledDate",
          })
          .populate({
            path: "restaurant",
            select:
              "restaurantName name city state",
          });

      const now = new Date();

      const summary = {
        total: assignments.length,
        assigned: 0,
        accepted: 0,
        inProgress: 0,
        submitted: 0,
        completed: 0,
        rejected: 0,
        cancelled: 0,
        overdue: 0,
      };

      for (const assignment of assignments) {
        switch (
          assignment.status
        ) {
          case "assigned":
            summary.assigned++;
            break;

          case "accepted":
            summary.accepted++;
            break;

          case "in_progress":
            summary.inProgress++;
            break;

          case "submitted":
            summary.submitted++;
            break;

          case "completed":
            summary.completed++;
            break;

          case "rejected":
            summary.rejected++;
            break;

          case "cancelled":
            summary.cancelled++;
            break;

          default:
            break;
        }

        if (
          assignment.dueDate &&
          new Date(
            assignment.dueDate
          ) < now &&
          ![
            "completed",
            "cancelled",
            "expired",
          ].includes(
            assignment.status
          )
        ) {
          summary.overdue++;
        }
      }

      return sendSuccess(res, {
        summary,
        assignments,
      });
    } catch (error) {
      console.error(
        "getAssignmentSummary:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to fetch assignment summary."
      );
    }
  };

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default {
  getAuditorProfile,
  updateAuditorProfile,
  getAuditorDashboard,
  getMyAssignments,
  getMyAudits,
  getAssignmentById,
  getMyAuditById,
  acceptAssignment,
  rejectAssignment,
  startAudit,
  getAuditQuestions,
  getAuditResponses,
  saveAuditResponse,
  submitAudit,
  getAuditEvidence,
  createEvidence,
  deleteEvidence,
  getCorrectiveActions,
  createCorrectiveAction,
  updateCorrectiveAction,
  submitCorrectiveAction,
  getAuditHistory,
  getAuditorStats,
  getAuditorNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getNotificationCount,
  updateAuditProgress,
  getAssignmentSummary,
};
