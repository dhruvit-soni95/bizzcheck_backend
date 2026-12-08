// Backend/src/controllers/certificateController.js

import crypto from "crypto";
import mongoose from "mongoose";

import Certificate from "../models/Certificate.js";
import Audit from "../models/Audit.js";
import Restaurant from "../models/Restaurant.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import ActivityLog from "../models/ActivityLog.js";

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
  if (!user) return "User";

  if (user.fullName) {
    return user.fullName;
  }

  if (user.name) {
    return user.name;
  }

  const fullName = `${user.firstName || ""} ${
    user.lastName || ""
  }`.trim();

  return (
    fullName ||
    user.email ||
    "User"
  );
};

const isAdminRole = (req) => {
  return ["admin", "superadmin"].includes(
    getUserRole(req)
  );
};

const isSuperAdmin = (req) => {
  return ["superadmin", "admin"].includes(getUserRole(req));
};

const isAuditor = (req) => {
  return getUserRole(req) === "auditor";
};

const validObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

const sendError = (
  res,
  status,
  message
) => {
  return res.status(status).json({
    success: false,
    message,
  });
};

const sendSuccess = (
  res,
  data = {},
  status = 200
) => {
  return res.status(status).json({
    success: true,
    ...data,
  });
};

/* =========================================================
   CERTIFICATE NUMBER
========================================================= */

const generateCertificateNumber =
  async () => {
    const year =
      new Date().getFullYear();

    for (let attempt = 0; attempt < 10; attempt++) {
      const random =
        Math.floor(
          100000 + Math.random() * 900000
        );

      const number =
        `CERT-${year}-${random}`;

      const exists =
        await Certificate.exists({
          certificateNumber: number,
        });

      if (!exists) {
        return number;
      }
    }

    return `CERT-${year}-${Date.now()}`;
  };

/* =========================================================
   VERIFICATION CODE
========================================================= */

const generateVerificationCode =
  async () => {
    for (let attempt = 0; attempt < 10; attempt++) {
      const code =
        crypto
          .randomBytes(10)
          .toString("hex")
          .toUpperCase();

      const exists =
        await Certificate.exists({
          verificationCode: code,
        });

      if (!exists) {
        return code;
      }
    }

    return crypto
      .randomBytes(16)
      .toString("hex")
      .toUpperCase();
  };

/* =========================================================
   POPULATE CERTIFICATE
========================================================= */

const populateCertificate = (
  query
) => {
  return query
    .populate({
      path: "audit",
      select:
        "auditNumber status result totalScore maximumScore percentage categoryName auditorName completedAt",
    })
    .populate({
      path: "restaurant",
      select:
        "restaurantName name email phone address city state country status auditStatus",
    })
    .populate({
      path: "category",
      select:
        "name code type passingPercentage",
    })
    .populate({
      path: "generatedBy",
      select:
        "firstName lastName name email role",
    })
    .populate({
      path: "approvedBy",
      select:
        "firstName lastName name email role",
    })
    .populate({
      path: "signatures.auditor.user",
      select:
        "firstName lastName name email role",
    });
};

/* =========================================================
   ACTIVITY LOG
========================================================= */

const createActivityLog = async ({
  req,
  action,
  category = "certificate",
  description,
  targetType = "Certificate",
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
      userRole:
        getUserRole(req) ||
        "admin",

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
        req.headers?.[
          "x-forwarded-for"
        ] ||
        "",

      userAgent:
        req.headers?.[
          "user-agent"
        ] || "",

      method: req.method,
      endpoint: req.originalUrl,

      status,
      errorMessage,
    });
  } catch (error) {
    console.error(
      "Certificate activity log error:",
      error.message
    );
  }
};

/* =========================================================
   NOTIFICATION
========================================================= */

const createNotification =
  async ({
    recipient,
    recipientName,
    recipientRole,
    type,
    category = "certificate",
    title,
    message,
    actionUrl = "",
    actionLabel = "",
    priority = "normal",
    relatedType = "Certificate",
    relatedId = null,
    relatedName = "",
    createdBy = null,
    createdByName = "",
  }) => {
    try {
      if (!recipient) {
        return null;
      }

      const notificationNumber =
        `NOT-${Date.now()}-${Math.floor(
          Math.random() * 1000
        )}`;

      return await Notification.create({
        notificationNumber,

        recipient,

        recipientName:
          recipientName || "User",

        recipientRole:
          recipientRole || "admin",

        type:
          type || "system",

        category,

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
        "Certificate notification error:",
        error.message
      );

      return null;
    }
  };

/* =========================================================
   GET RESTAURANT DISPLAY NAME
========================================================= */

const getRestaurantName = (
  restaurant
) => {
  if (!restaurant) {
    return "";
  }

  return (
    restaurant.restaurantName ||
    restaurant.name ||
    ""
  );
};

/* =========================================================
   GET RESTAURANT ADDRESS
========================================================= */

const getRestaurantAddress = (
  restaurant
) => {
  if (!restaurant) {
    return {};
  }

  if (
    restaurant.address &&
    typeof restaurant.address ===
      "object"
  ) {
    return restaurant.address;
  }

  return {
    fullAddress:
      restaurant.address || "",
    city:
      restaurant.city || "",
    state:
      restaurant.state || "",
    country:
      restaurant.country || "",
  };
};

/* =========================================================
   GET CERTIFICATES
========================================================= */

export const getCertificates =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can access certificates."
        );
      }

      const {
        page = 1,
        limit = 10,
        status,
        result,
        restaurant,
        audit,
        category,
        search,
        fromDate,
        toDate,
      } = req.query;

      const filter = {};

      if (status) {
        filter.status = status;
      }

      if (result) {
        filter.result = result;
      }

      if (
        restaurant &&
        validObjectId(restaurant)
      ) {
        filter.restaurant =
          restaurant;
      }

      if (
        audit &&
        validObjectId(audit)
      ) {
        filter.audit = audit;
      }

      if (
        category &&
        validObjectId(category)
      ) {
        filter.category =
          category;
      }

      if (search) {
        filter.$or = [
          {
            certificateNumber: {
              $regex: search,
              $options: "i",
            },
          },
          {
            auditNumber: {
              $regex: search,
              $options: "i",
            },
          },
          {
            restaurantName: {
              $regex: search,
              $options: "i",
            },
          },
          {
            categoryName: {
              $regex: search,
              $options: "i",
            },
          },
          {
            verificationCode: {
              $regex: search,
              $options: "i",
            },
          },
        ];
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
        certificates,
        total,
      ] = await Promise.all([
        populateCertificate(
          Certificate.find(filter)
            .sort({
              createdAt: -1,
            })
            .skip(skip)
            .limit(limitNumber)
        ),

        Certificate.countDocuments(
          filter
        ),
      ]);

      return sendSuccess(res, {
        certificates,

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
        "getCertificates:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to fetch certificates."
      );
    }
  };

/* =========================================================
   GET CERTIFICATE BY ID
========================================================= */

export const getCertificateById =
  async (req, res) => {
    try {
      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid certificate ID."
        );
      }

      const certificate =
        await populateCertificate(
          Certificate.findById(id)
        );

      if (!certificate) {
        return sendError(
          res,
          404,
          "Certificate not found."
        );
      }

      /*
       * Auditor can only see certificates
       * belonging to their own audits.
       */
      if (isAuditor(req)) {
        const auditAuditor =
          certificate.audit?.auditor;

        const auditorId =
          getAuthUserId(req);

        if (
          auditAuditor &&
          String(
            auditAuditor
          ) !== String(auditorId)
        ) {
          return sendError(
            res,
            403,
            "You are not authorized to view this certificate."
          );
        }
      }

      if (
        !isAdminRole(req) &&
        !isAuditor(req)
      ) {
        return sendError(
          res,
          403,
          "You are not authorized to view this certificate."
        );
      }

      return sendSuccess(res, {
        certificate,
      });
    } catch (error) {
      console.error(
        "getCertificateById:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to fetch certificate."
      );
    }
  };

/* =========================================================
   GET CERTIFICATE BY AUDIT
========================================================= */

export const getCertificateByAudit =
  async (req, res) => {
    try {
      const {
        auditId,
      } = req.params;

      if (!validObjectId(auditId)) {
        return sendError(
          res,
          400,
          "Invalid audit ID."
        );
      }

      const audit =
        await Audit.findById(
          auditId
        ).select(
          "auditNumber auditor"
        );

      if (!audit) {
        return sendError(
          res,
          404,
          "Audit not found."
        );
      }

      if (isAuditor(req)) {
        if (
          String(
            audit.auditor
          ) !==
          String(
            getAuthUserId(req)
          )
        ) {
          return sendError(
            res,
            403,
            "You are not authorized to view this audit certificate."
          );
        }
      } else if (
        !isAdminRole(req)
      ) {
        return sendError(
          res,
          403,
          "You are not authorized to access certificates."
        );
      }

      const certificate =
        await populateCertificate(
          Certificate.findOne({
            audit: auditId,
          })
        );

      if (!certificate) {
        return sendError(
          res,
          404,
          "Certificate has not been generated for this audit."
        );
      }

      return sendSuccess(res, {
        certificate,
      });
    } catch (error) {
      console.error(
        "getCertificateByAudit:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to fetch audit certificate."
      );
    }
  };

/* =========================================================
   CREATE / GENERATE CERTIFICATE
========================================================= */

export const generateCertificate =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can generate certificates."
        );
      }

      const {
        auditId,
        title,
        subtitle,
        statement,
        validityPeriodMonths,
        notes,
      } = req.body;

      if (!auditId) {
        return sendError(
          res,
          400,
          "auditId is required."
        );
      }

      if (!validObjectId(auditId)) {
        return sendError(
          res,
          400,
          "Invalid audit ID."
        );
      }

      const audit =
        await Audit.findById(
          auditId
        );

      if (!audit) {
        return sendError(
          res,
          404,
          "Audit not found."
        );
      }

      /*
       * Certificate should only be issued
       * after audit review/completion.
       */
      if (
        ![
          "approved",
          "completed",
        ].includes(
          audit.status
        )
      ) {
        return sendError(
          res,
          400,
          "Certificate can only be generated for an approved or completed audit."
        );
      }

      if (
        ![
          "pass",
          "conditional",
        ].includes(
          audit.result
        )
      ) {
        return sendError(
          res,
          400,
          "Certificate cannot be generated because the audit result is not eligible."
        );
      }

      /*
       * Prevent duplicate certificate.
       */
      const existingCertificate =
        await Certificate.findOne({
          audit: audit._id,
        });

      if (existingCertificate) {
        return sendError(
          res,
          409,
          "A certificate already exists for this audit."
        );
      }

      const restaurant =
        await Restaurant.findById(
          audit.restaurant
        );

      if (!restaurant) {
        return sendError(
          res,
          404,
          "Restaurant not found."
        );
      }

      const currentUser =
        getAuthUser(req);

      const certificateNumber =
        await generateCertificateNumber();

      const verificationCode =
        await generateVerificationCode();

      const validFrom =
        new Date();

      const months = Math.max(
        Number(
          validityPeriodMonths ||
            12
        ),
        1
      );

      const validUntil =
        new Date(validFrom);

      validUntil.setMonth(
        validUntil.getMonth() +
          months
      );

      const restaurantName =
        getRestaurantName(
          restaurant
        );

      const address =
        getRestaurantAddress(
          restaurant
        );

      const certificate =
        await Certificate.create({
          certificateNumber,

          audit: audit._id,
          auditNumber:
            audit.auditNumber,

          restaurant:
            restaurant._id,

          restaurantName,

          restaurantAddress:
            address,

          category:
            audit.category ||
            null,

          categoryName:
            audit.categoryName ||
            "",

          title:
            title ||
            "Restaurant Audit Certificate",

          subtitle:
            subtitle || "",

          statement:
            statement ||
            "This certificate confirms that the restaurant has successfully completed the BizzCheck restaurant audit.",

          result:
            audit.result,

          score:
            audit.totalScore || 0,

          maxScore:
            audit.maximumScore || 0,

          percentage:
            audit.percentage || 0,

          issuedAt:
            new Date(),

          validFrom,

          validUntil,

          validityPeriodMonths:
            months,

          status: "generated",

          verificationCode,

          verificationUrl:
            process.env.FRONTEND_URL
              ? `${process.env.FRONTEND_URL}/verify-certificate/${verificationCode}`
              : "",

          generatedBy:
            getAuthUserId(req),

          generatedByName:
            getUserName(
              currentUser
            ),

          generatedByRole:
            getUserRole(req),

          notes:
            notes || "",

          signatures: {
            auditor: {
              name:
                audit.auditorName ||
                "",
              user:
                audit.auditor ||
                null,
            },

            authorizedPerson: {
              name: "",
              signatureUrl: "",
              signedAt: null,
            },

            organization: {
              name: "BizzCheck",
              signatureUrl: "",
              signedAt: null,
            },
          },
        });

      /*
       * Link certificate back to audit.
       */
      audit.certificate = {
        generated: true,
        certificateNumber:
          certificate.certificateNumber,
        generatedAt:
          new Date(),
        issuedAt:
          certificate.issuedAt,
        validUntil:
          certificate.validUntil,
        fileUrl: "",
        publicId: "",
      };

      await audit.save();

      /*
       * Optional restaurant status update.
       *
       * Only update fields that are commonly
       * used by the BizzCheck workflow.
       */
      try {
        await Restaurant.findByIdAndUpdate(
          restaurant._id,
          {
            $set: {
              auditStatus:
                "certified",
            },
          }
        );
      } catch (restaurantError) {
        console.error(
          "Restaurant certificate status update:",
          restaurantError.message
        );
      }

      await createActivityLog({
        req,
        action:
          "CERTIFICATE_GENERATED",
        category:
          "certificate",
        description: `Certificate ${certificate.certificateNumber} was generated for audit ${audit.auditNumber}.`,
        targetType:
          "Certificate",
        targetId:
          certificate._id,
        targetName:
          certificate.certificateNumber,
        newValues: {
          auditId:
            audit._id,
          auditNumber:
            audit.auditNumber,
          restaurant:
            restaurantName,
          result:
            certificate.result,
          percentage:
            certificate.percentage,
        },
      });

      /*
       * Notify auditor.
       */
      if (audit.auditor) {
        await createNotification({
          recipient:
            audit.auditor,
          recipientName:
            audit.auditorName ||
            "Auditor",
          recipientRole:
            "auditor",
          type:
            "certificate_generated",
          category:
            "certificate",
          title:
            "Certificate Generated",
          message: `Certificate ${certificate.certificateNumber} has been generated for audit ${audit.auditNumber}.`,
          actionUrl:
            `/auditor/certificates/${certificate._id}`,
          actionLabel:
            "View Certificate",
          relatedType:
            "Certificate",
          relatedId:
            certificate._id,
          relatedName:
            certificate.certificateNumber,
          createdBy:
            getAuthUserId(req),
          createdByName:
            getUserName(
              currentUser
            ),
        });
      }

      const populated =
        await populateCertificate(
          Certificate.findById(
            certificate._id
          )
        );

      return sendSuccess(
        res,
        {
          message:
            "Certificate generated successfully.",
          certificate:
            populated,
        },
        201
      );
    } catch (error) {
      console.error(
        "generateCertificate:",
        error
      );

      if (
        error.code === 11000
      ) {
        return sendError(
          res,
          409,
          "A certificate with this audit or certificate number already exists."
        );
      }

      return sendError(
        res,
        500,
        "Failed to generate certificate."
      );
    }
  };

/* =========================================================
   UPDATE CERTIFICATE
========================================================= */

export const updateCertificate =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can update certificates."
        );
      }

      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid certificate ID."
        );
      }

      const certificate =
        await Certificate.findById(
          id
        );

      if (!certificate) {
        return sendError(
          res,
          404,
          "Certificate not found."
        );
      }

      if (
        [
          "revoked",
          "cancelled",
        ].includes(
          certificate.status
        )
      ) {
        return sendError(
          res,
          400,
          "Revoked or cancelled certificates cannot be edited."
        );
      }

      const allowedFields = [
        "title",
        "subtitle",
        "statement",
        "notes",
      ];

      const oldValues = {};
      const newValues = {};

      for (
        const field of allowedFields
      ) {
        if (
          Object.prototype.hasOwnProperty.call(
            req.body,
            field
          )
        ) {
          oldValues[field] =
            certificate[field];

          certificate[field] =
            req.body[field];

          newValues[field] =
            req.body[field];
        }
      }

      await certificate.save();

      await createActivityLog({
        req,
        action:
          "CERTIFICATE_UPDATED",
        category:
          "certificate",
        description: `Certificate ${certificate.certificateNumber} was updated.`,
        targetType:
          "Certificate",
        targetId:
          certificate._id,
        targetName:
          certificate.certificateNumber,
        oldValues,
        newValues,
      });

      const populated =
        await populateCertificate(
          Certificate.findById(
            certificate._id
          )
        );

      return sendSuccess(res, {
        message:
          "Certificate updated successfully.",
        certificate:
          populated,
      });
    } catch (error) {
      console.error(
        "updateCertificate:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to update certificate."
      );
    }
  };

/* =========================================================
   ISSUE CERTIFICATE
========================================================= */

export const issueCertificate =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can issue certificates."
        );
      }

      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid certificate ID."
        );
      }

      const certificate =
        await Certificate.findById(
          id
        );

      if (!certificate) {
        return sendError(
          res,
          404,
          "Certificate not found."
        );
      }

      if (
        ![
          "generated",
          "draft",
        ].includes(
          certificate.status
        )
      ) {
        return sendError(
          res,
          400,
          `Certificate cannot be issued from "${certificate.status}" status.`
        );
      }

      certificate.status =
        "issued";

      certificate.issuedAt =
        certificate.issuedAt ||
        new Date();

      certificate.validFrom =
        certificate.validFrom ||
        new Date();

      if (
        !certificate.validUntil
      ) {
        const months =
          Number(
            certificate.validityPeriodMonths ||
              12
          );

        const validUntil =
          new Date(
            certificate.validFrom
          );

        validUntil.setMonth(
          validUntil.getMonth() +
            months
        );

        certificate.validUntil =
          validUntil;
      }

      await certificate.save();

      await createActivityLog({
        req,
        action:
          "CERTIFICATE_ISSUED",
        category:
          "certificate",
        description: `Certificate ${certificate.certificateNumber} was issued.`,
        targetType:
          "Certificate",
        targetId:
          certificate._id,
        targetName:
          certificate.certificateNumber,
      });

      /*
       * Notify restaurant/auditor side
       * through auditor when available.
       */
      const audit =
        await Audit.findById(
          certificate.audit
        ).select(
          "auditor auditorName auditNumber"
        );

      if (audit?.auditor) {
        await createNotification({
          recipient:
            audit.auditor,
          recipientName:
            audit.auditorName ||
            "Auditor",
          recipientRole:
            "auditor",
          type:
            "certificate_issued",
          category:
            "certificate",
          title:
            "Certificate Issued",
          message: `Certificate ${certificate.certificateNumber} has been officially issued.`,
          actionUrl:
            `/auditor/certificates/${certificate._id}`,
          actionLabel:
            "View Certificate",
          relatedType:
            "Certificate",
          relatedId:
            certificate._id,
          relatedName:
            certificate.certificateNumber,
          createdBy:
            getAuthUserId(req),
          createdByName:
            getUserName(
              getAuthUser(req)
            ),
        });
      }

      const populated =
        await populateCertificate(
          Certificate.findById(
            certificate._id
          )
        );

      return sendSuccess(res, {
        message:
          "Certificate issued successfully.",
        certificate:
          populated,
      });
    } catch (error) {
      console.error(
        "issueCertificate:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to issue certificate."
      );
    }
  };

/* =========================================================
   APPROVE CERTIFICATE
========================================================= */

export const approveCertificate =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can approve certificates."
        );
      }

      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid certificate ID."
        );
      }

      const certificate =
        await Certificate.findById(
          id
        );

      if (!certificate) {
        return sendError(
          res,
          404,
          "Certificate not found."
        );
      }

      if (
        certificate.status ===
        "revoked"
      ) {
        return sendError(
          res,
          400,
          "A revoked certificate cannot be approved."
        );
      }

      const user =
        getAuthUser(req);

      certificate.approvedBy =
        getAuthUserId(req);

      certificate.approvedByName =
        getUserName(user);

      certificate.approvedAt =
        new Date();

      if (
        certificate.status ===
        "generated"
      ) {
        certificate.status =
          "issued";

        certificate.issuedAt =
          certificate.issuedAt ||
          new Date();
      }

      await certificate.save();

      await createActivityLog({
        req,
        action:
          "CERTIFICATE_APPROVED",
        category:
          "certificate",
        description: `Certificate ${certificate.certificateNumber} was approved.`,
        targetType:
          "Certificate",
        targetId:
          certificate._id,
        targetName:
          certificate.certificateNumber,
      });

      const populated =
        await populateCertificate(
          Certificate.findById(
            certificate._id
          )
        );

      return sendSuccess(res, {
        message:
          "Certificate approved successfully.",
        certificate:
          populated,
      });
    } catch (error) {
      console.error(
        "approveCertificate:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to approve certificate."
      );
    }
  };

/* =========================================================
   REVOKE CERTIFICATE
========================================================= */

export const revokeCertificate =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can revoke certificates."
        );
      }

      const {
        id,
      } = req.params;

      const {
        reason,
      } = req.body;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid certificate ID."
        );
      }

      if (!reason?.trim()) {
        return sendError(
          res,
          400,
          "Revocation reason is required."
        );
      }

      const certificate =
        await Certificate.findById(
          id
        );

      if (!certificate) {
        return sendError(
          res,
          404,
          "Certificate not found."
        );
      }

      if (
        certificate.status ===
        "revoked"
      ) {
        return sendError(
          res,
          400,
          "Certificate is already revoked."
        );
      }

      if (
        certificate.status ===
        "cancelled"
      ) {
        return sendError(
          res,
          400,
          "Cancelled certificate cannot be revoked."
        );
      }

      const user =
        getAuthUser(req);

      certificate.status =
        "revoked";

      certificate.revokedAt =
        new Date();

      certificate.revokedBy =
        getAuthUserId(req);

      certificate.revokedByName =
        getUserName(user);

      certificate.revocationReason =
        reason.trim();

      await certificate.save();

      /*
       * Update audit certificate
       * information.
       */
      if (certificate.audit) {
        await Audit.findByIdAndUpdate(
          certificate.audit,
          {
            $set: {
              "certificate.generated":
                true,
            },
          }
        );
      }

      await createActivityLog({
        req,
        action:
          "CERTIFICATE_REVOKED",
        category:
          "certificate",
        description: `Certificate ${certificate.certificateNumber} was revoked.`,
        targetType:
          "Certificate",
        targetId:
          certificate._id,
        targetName:
          certificate.certificateNumber,
        newValues: {
          reason:
            reason.trim(),
        },
      });

      /*
       * Notify auditor.
       */
      const audit =
        await Audit.findById(
          certificate.audit
        ).select(
          "auditor auditorName auditNumber"
        );

      if (audit?.auditor) {
        await createNotification({
          recipient:
            audit.auditor,
          recipientName:
            audit.auditorName ||
            "Auditor",
          recipientRole:
            "auditor",
          type:
            "certificate_revoked",
          category:
            "certificate",
          priority:
            "high",
          title:
            "Certificate Revoked",
          message: `Certificate ${certificate.certificateNumber} has been revoked. Reason: ${reason.trim()}`,
          actionUrl:
            `/auditor/certificates/${certificate._id}`,
          actionLabel:
            "View Certificate",
          relatedType:
            "Certificate",
          relatedId:
            certificate._id,
          relatedName:
            certificate.certificateNumber,
          createdBy:
            getAuthUserId(req),
          createdByName:
            getUserName(user),
        });
      }

      return sendSuccess(res, {
        message:
          "Certificate revoked successfully.",
        certificate,
      });
    } catch (error) {
      console.error(
        "revokeCertificate:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to revoke certificate."
      );
    }
  };

/* =========================================================
   CANCEL CERTIFICATE
========================================================= */

export const cancelCertificate =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can cancel certificates."
        );
      }

      const {
        id,
      } = req.params;

      const {
        reason,
      } = req.body;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid certificate ID."
        );
      }

      if (!reason?.trim()) {
        return sendError(
          res,
          400,
          "Cancellation reason is required."
        );
      }

      const certificate =
        await Certificate.findById(
          id
        );

      if (!certificate) {
        return sendError(
          res,
          404,
          "Certificate not found."
        );
      }

      if (
        [
          "revoked",
          "cancelled",
        ].includes(
          certificate.status
        )
      ) {
        return sendError(
          res,
          400,
          "Certificate is already closed."
        );
      }

      certificate.status =
        "cancelled";

      certificate.notes =
        certificate.notes
          ? `${certificate.notes}\nCancellation reason: ${reason.trim()}`
          : `Cancellation reason: ${reason.trim()}`;

      await certificate.save();

      await createActivityLog({
        req,
        action:
          "CERTIFICATE_CANCELLED",
        category:
          "certificate",
        description: `Certificate ${certificate.certificateNumber} was cancelled.`,
        targetType:
          "Certificate",
        targetId:
          certificate._id,
        targetName:
          certificate.certificateNumber,
        newValues: {
          reason:
            reason.trim(),
        },
      });

      return sendSuccess(res, {
        message:
          "Certificate cancelled successfully.",
        certificate,
      });
    } catch (error) {
      console.error(
        "cancelCertificate:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to cancel certificate."
      );
    }
  };

/* =========================================================
   UPDATE PDF INFORMATION
========================================================= */

export const updateCertificatePdf =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can update certificate PDF."
        );
      }

      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid certificate ID."
        );
      }

      const {
        fileName,
        fileUrl,
        publicId,
        storageProvider = "local",
      } = req.body;

      if (!fileUrl) {
        return sendError(
          res,
          400,
          "Certificate PDF file URL is required."
        );
      }

      const certificate =
        await Certificate.findById(
          id
        );

      if (!certificate) {
        return sendError(
          res,
          404,
          "Certificate not found."
        );
      }

      certificate.pdf = {
        ...(certificate.pdf || {}),
        generated: true,
        fileName:
          fileName ||
          certificate.pdf?.fileName ||
          "",
        fileUrl,
        publicId:
          publicId || "",
        storageProvider,
        generatedAt:
          new Date(),
      };

      await certificate.save();

      /*
       * Also update audit certificate
       * reference.
       */
      if (certificate.audit) {
        await Audit.findByIdAndUpdate(
          certificate.audit,
          {
            $set: {
              "certificate.generated":
                true,
              "certificate.certificateNumber":
                certificate.certificateNumber,
              "certificate.generatedAt":
                certificate.pdf
                  .generatedAt,
              "certificate.issuedAt":
                certificate.issuedAt,
              "certificate.validUntil":
                certificate.validUntil,
              "certificate.fileUrl":
                fileUrl,
              "certificate.publicId":
                publicId || "",
            },
          }
        );
      }

      await createActivityLog({
        req,
        action:
          "CERTIFICATE_PDF_UPDATED",
        category:
          "certificate",
        description: `PDF information updated for certificate ${certificate.certificateNumber}.`,
        targetType:
          "Certificate",
        targetId:
          certificate._id,
        targetName:
          certificate.certificateNumber,
      });

      return sendSuccess(res, {
        message:
          "Certificate PDF information updated successfully.",
        certificate,
      });
    } catch (error) {
      console.error(
        "updateCertificatePdf:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to update certificate PDF."
      );
    }
  };

/* =========================================================
   UPDATE SIGNATURES
========================================================= */

export const updateCertificateSignatures =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can update certificate signatures."
        );
      }

      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid certificate ID."
        );
      }

      const certificate =
        await Certificate.findById(
          id
        );

      if (!certificate) {
        return sendError(
          res,
          404,
          "Certificate not found."
        );
      }

      const {
        auditor,
        authorizedPerson,
        organization,
      } = req.body;

      if (auditor) {
        certificate.signatures =
          certificate.signatures ||
          {};

        certificate.signatures.auditor =
          {
            ...(certificate.signatures
              ?.auditor || {}),
            ...auditor,
          };
      }

      if (authorizedPerson) {
        certificate.signatures =
          certificate.signatures ||
          {};

        certificate.signatures.authorizedPerson =
          {
            ...(certificate.signatures
              ?.authorizedPerson || {}),
            ...authorizedPerson,
          };
      }

      if (organization) {
        certificate.signatures =
          certificate.signatures ||
          {};

        certificate.signatures.organization =
          {
            ...(certificate.signatures
              ?.organization || {}),
            ...organization,
          };
      }

      await certificate.save();

      await createActivityLog({
        req,
        action:
          "CERTIFICATE_SIGNATURES_UPDATED",
        category:
          "certificate",
        description: `Signatures updated for certificate ${certificate.certificateNumber}.`,
        targetType:
          "Certificate",
        targetId:
          certificate._id,
        targetName:
          certificate.certificateNumber,
      });

      return sendSuccess(res, {
        message:
          "Certificate signatures updated successfully.",
        certificate,
      });
    } catch (error) {
      console.error(
        "updateCertificateSignatures:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to update certificate signatures."
      );
    }
  };

/* =========================================================
   VERIFY CERTIFICATE - PUBLIC
========================================================= */

export const verifyCertificate =
  async (req, res) => {
    try {
      const {
        verificationCode,
      } = req.params;

      if (
        !verificationCode?.trim()
      ) {
        return sendError(
          res,
          400,
          "Verification code is required."
        );
      }

      const certificate =
        await Certificate.findOne({
          verificationCode:
            verificationCode
              .trim()
              .toUpperCase(),
        })
          .populate({
            path: "restaurant",
            select:
              "restaurantName name city state country",
          })
          .populate({
            path: "category",
            select:
              "name code type",
          })
          .populate({
            path: "audit",
            select:
              "auditNumber result percentage status",
          });

      if (!certificate) {
        return res.status(404).json({
          success: false,
          valid: false,
          message:
            "Certificate not found or verification code is invalid.",
        });
      }

      const now = new Date();

      /*
       * Determine live certificate state.
       */
      let liveStatus =
        certificate.status;

      if (
        certificate.validUntil &&
        new Date(
          certificate.validUntil
        ) < now &&
        [
          "issued",
          "active",
          "generated",
        ].includes(
          certificate.status
        )
      ) {
        liveStatus = "expired";
      }

      const valid =
        [
          "issued",
          "active",
          "generated",
        ].includes(
          liveStatus
        ) &&
        (!certificate.validUntil ||
          new Date(
            certificate.validUntil
          ) >= now);

      return sendSuccess(res, {
        valid,

        certificate: {
          certificateNumber:
            certificate.certificateNumber,

          restaurantName:
            certificate.restaurantName,

          categoryName:
            certificate.categoryName,

          title:
            certificate.title,

          subtitle:
            certificate.subtitle,

          result:
            certificate.result,

          score:
            certificate.score,

          maxScore:
            certificate.maxScore,

          percentage:
            certificate.percentage,

          issuedAt:
            certificate.issuedAt,

          validFrom:
            certificate.validFrom,

          validUntil:
            certificate.validUntil,

          verificationCode:
            certificate.verificationCode,

          status:
            liveStatus,
        },
      });
    } catch (error) {
      console.error(
        "verifyCertificate:",
        error
      );

      return sendError(
        res,
        500,
        "Unable to verify certificate."
      );
    }
  };

/* =========================================================
   GET CERTIFICATE STATS
========================================================= */

export const getCertificateStats =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can access certificate statistics."
        );
      }

      const [
        total,
        generated,
        issued,
        active,
        expired,
        revoked,
        cancelled,
        passCount,
        conditionalCount,
        failCount,
      ] = await Promise.all([
        Certificate.countDocuments(),

        Certificate.countDocuments({
          status: "generated",
        }),

        Certificate.countDocuments({
          status: "issued",
        }),

        Certificate.countDocuments({
          status: "active",
        }),

        Certificate.countDocuments({
          $or: [
            {
              status: "expired",
            },
            {
              validUntil: {
                $lt: new Date(),
              },
              status: {
                $in: [
                  "issued",
                  "active",
                  "generated",
                ],
              },
            },
          ],
        }),

        Certificate.countDocuments({
          status: "revoked",
        }),

        Certificate.countDocuments({
          status: "cancelled",
        }),

        Certificate.countDocuments({
          result: "pass",
        }),

        Certificate.countDocuments({
          result: "conditional",
        }),

        Certificate.countDocuments({
          result: "fail",
        }),
      ]);

      return sendSuccess(res, {
        stats: {
          total,
          generated,
          issued,
          active,
          expired,
          revoked,
          cancelled,

          results: {
            pass: passCount,
            conditional:
              conditionalCount,
            fail: failCount,
          },
        },
      });
    } catch (error) {
      console.error(
        "getCertificateStats:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to fetch certificate statistics."
      );
    }
  };

/* =========================================================
   GET MY CERTIFICATES - AUDITOR
========================================================= */

export const getMyCertificates =
  async (req, res) => {
    try {
      if (!isAuditor(req)) {
        return sendError(
          res,
          403,
          "Only auditors can access their certificates."
        );
      }

      const auditorId =
        getAuthUserId(req);

      const {
        page = 1,
        limit = 10,
        status,
        result,
        search,
      } = req.query;

      const auditIds =
        await Audit.find({
          auditor: auditorId,
        }).distinct("_id");

      const filter = {
        audit: {
          $in: auditIds,
        },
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
            certificateNumber: {
              $regex: search,
              $options: "i",
            },
          },
          {
            auditNumber: {
              $regex: search,
              $options: "i",
            },
          },
          {
            restaurantName: {
              $regex: search,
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
        certificates,
        total,
      ] = await Promise.all([
        populateCertificate(
          Certificate.find(filter)
            .sort({
              createdAt: -1,
            })
            .skip(skip)
            .limit(limitNumber)
        ),

        Certificate.countDocuments(
          filter
        ),
      ]);

      return sendSuccess(res, {
        certificates,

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
        "getMyCertificates:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to fetch your certificates."
      );
    }
  };

/* =========================================================
   DELETE CERTIFICATE
========================================================= */

export const deleteCertificate =
  async (req, res) => {
    try {
      /*
       * Only SuperAdmin can permanently
       * delete certificates.
       */
      if (!isSuperAdmin(req)) {
        return sendError(
          res,
          403,
          "Only superadmin can permanently delete certificates."
        );
      }

      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid certificate ID."
        );
      }

      const certificate =
        await Certificate.findById(
          id
        );

      if (!certificate) {
        return sendError(
          res,
          404,
          "Certificate not found."
        );
      }

      const certificateNumber =
        certificate.certificateNumber;

      const auditId =
        certificate.audit;

      await Certificate.deleteOne({
        _id: id,
      });

      /*
       * Remove certificate reference
       * from audit.
       */
      if (auditId) {
        await Audit.findByIdAndUpdate(
          auditId,
          {
            $set: {
              "certificate.generated":
                false,
            },
          }
        );
      }

      await createActivityLog({
        req,
        action:
          "CERTIFICATE_DELETED",
        category:
          "certificate",
        description: `Certificate ${certificateNumber} was permanently deleted.`,
        targetType:
          "Certificate",
        targetId: id,
        targetName:
          certificateNumber,
      });

      return sendSuccess(res, {
        message:
          "Certificate deleted successfully.",
      });
    } catch (error) {
      console.error(
        "deleteCertificate:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to delete certificate."
      );
    }
  };

/* =========================================================
   EXPORT
========================================================= */

export default {
  getCertificates,
  getCertificateById,
  getCertificateByAudit,

  generateCertificate,

  updateCertificate,

  issueCertificate,
  approveCertificate,

  revokeCertificate,
  cancelCertificate,

  updateCertificatePdf,
  updateCertificateSignatures,

  verifyCertificate,

  getCertificateStats,

  getMyCertificates,

  deleteCertificate,
};