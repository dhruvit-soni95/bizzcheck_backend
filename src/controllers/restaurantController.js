/**
 * ============================================================
 * BizzCheck - Restaurant Controller
 * ============================================================
 */

import mongoose from "mongoose";

import Restaurant from "../models/Restaurant.js";
import User from "../models/User.js";
import Audit from "../models/Audit.js";
import AuditAssignment from "../models/AuditAssignment.js";
import Invoice from "../models/Invoice.js";
import Certificate from "../models/Certificate.js";
import Notification from "../models/Notification.js";
import ActivityLog from "../models/ActivityLog.js";

/* ============================================================
   HELPERS
============================================================ */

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
    ""
  )
    .trim()
    .toLowerCase();
};

const getUserName = (user) => {
  if (!user) {
    return "System";
  }

  const fullName =
    `${user.firstName || ""} ${user.lastName || ""
      }`.trim();

  return (
    user.name ||
    user.fullName ||
    fullName ||
    user.email ||
    "User"
  );
};

const validObjectId = (id) => {
  return (
    !!id &&
    mongoose.Types.ObjectId.isValid(id)
  );
};

const isAdminRole = (role) => {
  return (
    role === "admin" ||
    role === "superadmin"
  );
};

const isSuperadmin = (role) => {
  // Admins have the same operational powers as SuperAdmin (except user management).
  return role === "superadmin" || role === "admin";
};

const parseMaybeJSON = (
  value,
  fallback = null
) => {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return fallback;
  }

  if (
    typeof value === "object"
  ) {
    return value;
  }

  if (
    typeof value !== "string"
  ) {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const parseArray = (value) => {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return [];
  }

  const parsed =
    parseMaybeJSON(value, []);

  if (Array.isArray(parsed)) {
    return parsed;
  }

  if (
    typeof parsed === "string"
  ) {
    return parsed
      .split(",")
      .map((item) =>
        String(item).trim()
      )
      .filter(Boolean);
  }

  return [];
};

const toNumber = (
  value,
  fallback = 0
) => {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return fallback;
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : fallback;
};

const toBoolean = (
  value,
  fallback = false
) => {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return fallback;
  }

  if (
    typeof value === "boolean"
  ) {
    return value;
  }

  if (
    String(value).toLowerCase() ===
    "true"
  ) {
    return true;
  }

  if (
    String(value).toLowerCase() ===
    "false"
  ) {
    return false;
  }

  return Boolean(value);
};

const normalizeEmail = (email) => {
  return String(email || "")
    .trim()
    .toLowerCase();
};

const restaurantDisplayName = (
  restaurant
) => {
  return (
    restaurant?.restaurantName ||
    restaurant?.name ||
    "Restaurant"
  );
};

/* ============================================================
   RESTAURANT NUMBER
============================================================ */

const generateRestaurantNumber =
  async () => {
    const year =
      new Date().getFullYear();

    const prefix =
      `RES-${year}-`;

    const latest =
      await Restaurant.findOne({
        restaurantNumber: {
          $regex:
            `^${prefix}\\d+$`,
        },
      })
        .sort({
          restaurantNumber: -1,
        })
        .select(
          "restaurantNumber"
        )
        .lean();

    let nextNumber = 1;

    if (
      latest?.restaurantNumber
    ) {
      const match =
        latest.restaurantNumber.match(
          /(\d+)$/
        );

      if (match) {
        nextNumber =
          Number(match[1]) + 1;
      }
    }

    return (
      prefix +
      String(nextNumber).padStart(
        5,
        "0"
      )
    );
  };

/* ============================================================
   SLUG
============================================================ */

const generateSlug = (
  name
) => {
  return (
    String(name || "")
      .toLowerCase()
      .trim()
      .replace(
        /[^a-z0-9]+/g,
        "-"
      )
      .replace(
        /^-+|-+$/g,
        ""
      ) ||
    `restaurant-${Date.now()}`
  );
};

const createUniqueSlug =
  async (
    name,
    excludeId = null
  ) => {
    const baseSlug =
      generateSlug(name);

    let slug = baseSlug;
    let counter = 1;

    while (true) {
      const query = {
        slug,
      };

      if (
        excludeId &&
        validObjectId(excludeId)
      ) {
        query._id = {
          $ne: excludeId,
        };
      }

      const exists =
        await Restaurant.exists(
          query
        );

      if (!exists) {
        return slug;
      }

      counter += 1;

      slug =
        `${baseSlug}-${counter}`;
    }
  };

/* ============================================================
   ACTIVITY LOG
============================================================ */

const createActivityLog =
  async ({
    req,
    action,
    description,
    targetId = null,
    targetName = "",
    status = "success",
    metadata = {},
  }) => {
    try {
      const user =
        getAuthUser(req);

      const role =
        getUserRole(req);

      const safeRole = [
        "superadmin",
        "admin",
        "auditor",
      ].includes(role)
        ? role
        : "admin";

      const data = {
        user:
          user?._id ||
          user?.id ||
          null,

        userName:
          getUserName(user),

        userEmail:
          user?.email || "",

        userRole:
          safeRole,

        action,

        category:
          "restaurant",

        description,

        targetType:
          "Restaurant",

        targetId,

        targetName,

        metadata,

        ipAddress:
          req.ip ||
          req.headers?.[
          "x-forwarded-for"
          ] ||
          "",

        userAgent:
          req.headers?.[
          "user-agent"
          ] ||
          "",

        method:
          [
            "GET",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
          ].includes(req.method)
            ? req.method
            : "OTHER",

        endpoint:
          req.originalUrl ||
          req.url ||
          "",

        status,
      };

      if (
        !data.user ||
        !validObjectId(data.user)
      ) {
        delete data.user;
      }

      await ActivityLog.create(
        data
      );
    } catch (error) {
      console.error(
        "Restaurant activity log error:",
        error
      );
    }
  };

/* ============================================================
   NOTIFICATION
============================================================ */

const createNotification =
  async ({
    recipient,
    type = "system",
    category = "restaurant",
    priority = "normal",
    title,
    message,
    actionUrl = "",
    actionLabel = "",
    relatedType = "Restaurant",
    relatedId = null,
    relatedName = "",
    createdBy = null,
  }) => {
    try {
      if (
        !recipient ||
        !validObjectId(recipient)
      ) {
        return null;
      }

      const recipientUser =
        await User.findOne({
          _id: recipient,
          isDeleted: {
            $ne: true,
          },
        })
          .select(
            "firstName lastName email role"
          )
          .lean();

      if (!recipientUser) {
        return null;
      }

      if (
        ![
          "superadmin",
          "admin",
          "auditor",
        ].includes(
          recipientUser.role
        )
      ) {
        return null;
      }

      const notificationNumber =
        `NOT-${Date.now()}-${Math.floor(
          Math.random() * 100000
        )}`;

      const notificationData = {
        notificationNumber,

        recipient:
          recipientUser._id,

        recipientName:
          getUserName(
            recipientUser
          ),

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

        relatedId:
          validObjectId(
            relatedId
          )
            ? relatedId
            : null,

        relatedName,

        delivery: {
          inApp: true,
          email: false,
          emailSent: false,
        },
      };

      if (
        createdBy &&
        validObjectId(createdBy)
      ) {
        notificationData.createdBy =
          createdBy;
      }

      return await Notification.create(
        notificationData
      );
    } catch (error) {
      console.error(
        "Restaurant notification error:",
        error
      );

      return null;
    }
  };

/* ============================================================
   POPULATE
============================================================ */

const populateRestaurant =
  (query) => {
    return query
      .populate(
        "createdBy",
        "firstName lastName email role"
      )
      .populate(
        "updatedBy",
        "firstName lastName email role"
      )
      .populate(
        "assignedAuditor",
        "firstName lastName email auditorId role status"
      )
      .populate(
        "assignedBy",
        "firstName lastName email role"
      );
  };

/* ============================================================
   ADDRESS
============================================================ */

const buildAddress =
  (body = {}) => {
    const incomingAddress =
      parseMaybeJSON(
        body.address,
        null
      );

    if (
      incomingAddress &&
      typeof incomingAddress ===
      "object" &&
      !Array.isArray(
        incomingAddress
      )
    ) {
      const address = {
        ...incomingAddress,

        line1:
          incomingAddress.line1 ||
          body.restaurantAddress ||
          "",

        line2:
          incomingAddress.line2 ||
          body.addressLine2 ||
          "",

        landmark:
          incomingAddress.landmark ||
          body.landmark ||
          "",

        area:
          incomingAddress.area ||
          body.area ||
          "",

        city:
          incomingAddress.city ||
          body.city ||
          "",

        state:
          incomingAddress.state ||
          body.state ||
          "",

        country:
          incomingAddress.country ||
          body.country ||
          "India",

        pincode:
          incomingAddress.pincode ||
          body.pincode ||
          "",
      };

      return address;
    }

    const flatAddress =
      body.restaurantAddress ||
      body.address ||
      "";

    return {
      line1:
        typeof flatAddress ===
          "string"
          ? flatAddress
          : "",

      line2:
        body.addressLine2 ||
        "",

      landmark:
        body.landmark ||
        "",

      area:
        body.area ||
        "",

      city:
        body.city ||
        "",

      state:
        body.state ||
        "",

      country:
        body.country ||
        "India",

      pincode:
        body.pincode ||
        "",

      fullAddress:
        typeof flatAddress ===
          "string"
          ? flatAddress
          : "",
    };
  };

/* ============================================================
   CONTACT PERSON
============================================================ */

/* ============================================================
   CONTACT PERSON
============================================================ */

const buildContactPerson = (
  body = {},
  existing = {}
) => {
  let incoming =
    parseMaybeJSON(
      body.contactPerson,
      {}
    );

  if (
    !incoming ||
    typeof incoming !== "object" ||
    Array.isArray(incoming)
  ) {
    incoming = {};
  }

  const email =
    normalizeEmail(
      body.contactPersonEmail ||
      body.email ||
      body.contactEmail ||
      incoming.email ||
      incoming.emailAddress ||
      existing?.email ||
      ""
    );

  const phone = String(
    body.contactPhone ||
    body.phone ||
    incoming.phone ||
    incoming.mobile ||
    incoming.phoneNumber ||
    existing?.phone ||
    ""
  ).trim();

  const alternatePhone =
    String(
      body.contactAlternatePhone ||
      body.alternatePhone ||
      incoming.alternatePhone ||
      incoming.alternatePhoneNumber ||
      existing?.alternatePhone ||
      ""
    ).trim();

  return {
    name: String(
      body.contactPersonName ||
      body.ownerName ||
      incoming.name ||
      incoming.fullName ||
      existing?.name ||
      ""
    ).trim(),

    designation: String(
      body.contactPersonDesignation ||
      incoming.designation ||
      incoming.position ||
      existing?.designation ||
      ""
    ).trim(),

    email,

    phone,

    alternatePhone,
  };
};

/* ============================================================
   REGISTRATIONS
============================================================ */

const buildRegistrations =
  (
    body = {},
    existing = {}
  ) => {
    const incoming =
      parseMaybeJSON(
        body.registrations,
        {}
      );

    const source =
      incoming &&
        typeof incoming ===
        "object" &&
        !Array.isArray(incoming)
        ? incoming
        : {};

    const buildRegistration =
      (
        value,
        fallbackNumber = ""
      ) => {
        if (
          value &&
          typeof value ===
          "object" &&
          !Array.isArray(value)
        ) {
          return value;
        }

        return {
          number:
            value ||
            fallbackNumber ||
            "",
        };
      };

    return {
      fssai:
        buildRegistration(
          source.fssai ??
          existing?.fssai,
          body.fssai ||
          body.licenseNumber ||
          ""
        ),

      gst:
        buildRegistration(
          source.gst ??
          existing?.gst,
          body.gst ||
          body.gstNumber ||
          ""
        ),

      shopLicense:
        buildRegistration(
          source.shopLicense ??
          existing?.shopLicense,
          body.shopLicense || ""
        ),

      tradeLicense:
        buildRegistration(
          source.tradeLicense ??
          existing?.tradeLicense,
          body.tradeLicense || ""
        ),

      fireSafety:
        buildRegistration(
          source.fireSafety ??
          existing?.fireSafety,
          body.fireSafety || ""
        ),

      other:
        Array.isArray(
          source.other
        )
          ? source.other
          : Array.isArray(
            existing?.other
          )
            ? existing.other
            : [],
    };
  };

/* ============================================================
   BUSINESS
============================================================ */

const buildBusiness = (
  body = {},
  existing = {}
) => {
  const incoming = parseMaybeJSON(
    body.business,
    {}
  );

  const source =
    incoming &&
    typeof incoming === "object" &&
    !Array.isArray(incoming)
      ? incoming
      : {};

  const operatingHours = parseMaybeJSON(
    body.operatingHours,
    source.operatingHours ||
      existing?.operatingHours ||
      {}
  );

  // ============================================================
  // ESTABLISHED / OPERATING YEAR
  // ============================================================

  const establishedYearValue =
    body.establishedYear ??
    body.operatingSince ??
    body.restaurantOperatingSince ??
    body.cloudOperatingSince ??
    body.cafeOperatingSince ??
    body.hotelOperatingSince ??
    body.manufacturingOperatingSince ??
    source.establishedYear ??
    existing?.establishedYear;

  // ============================================================
  // BRANCHES / OUTLETS
  // ============================================================

  const numberOfBranchesValue =
    body.numberOfBranches ??
    body.restaurantOutlets ??
    body.cafeOutlets ??
    body.numberOfLocations ??
    source.numberOfBranches ??
    existing?.numberOfBranches;

  // ============================================================
  // SEATING CAPACITY
  // ============================================================

  const seatingCapacityValue =
    body.seatingCapacity ??
    body.restaurantSeating ??
    body.cafeSeating ??
    source.seatingCapacity ??
    existing?.seatingCapacity;

  // ============================================================
  // EMPLOYEE COUNT
  // ============================================================

  const employeeCountValue =
    body.employeeCount ??
    body.restaurantEmployees ??
    body.cloudEmployees ??
    body.cafeEmployees ??
    body.hotelEmployees ??
    body.manufacturingEmployees ??
    source.employeeCount ??
    existing?.employeeCount;

  // ============================================================
  // RETURN BUSINESS DATA
  // ============================================================

  return {
    establishedYear:
      establishedYearValue !== undefined &&
      establishedYearValue !== null &&
      establishedYearValue !== ""
        ? toNumber(
            establishedYearValue,
            undefined
          )
        : undefined,

    numberOfBranches:
      numberOfBranchesValue !== undefined &&
      numberOfBranchesValue !== null &&
      numberOfBranchesValue !== ""
        ? toNumber(
            numberOfBranchesValue,
            1
          )
        : 1,

    seatingCapacity:
      seatingCapacityValue !== undefined &&
      seatingCapacityValue !== null &&
      seatingCapacityValue !== ""
        ? toNumber(
            seatingCapacityValue,
            undefined
          )
        : undefined,

    employeeCount:
      employeeCountValue !== undefined &&
      employeeCountValue !== null &&
      employeeCountValue !== ""
        ? toNumber(
            employeeCountValue,
            undefined
          )
        : undefined,

    operatingHours,
  };
};
/* ============================================================
   BUSINESS DETAILS
============================================================ */

const buildBusinessDetails =
  (
    body = {},
    existing = {}
  ) => {
    const incoming =
      parseMaybeJSON(
        body.businessDetails,
        {}
      );

    const source =
      incoming &&
        typeof incoming ===
        "object" &&
        !Array.isArray(incoming)
        ? incoming
        : {};

    return {
      restaurant:
        parseMaybeJSON(
          body.restaurantDetails ??
          body.restaurantBusinessDetails ??
          source.restaurant ??
          existing?.restaurant,
          existing?.restaurant || {}
        ),

      cloudKitchen:
        parseMaybeJSON(
          body.cloudKitchenDetails ??
          source.cloudKitchen ??
          existing?.cloudKitchen,
          existing?.cloudKitchen || {}
        ),

      cafe:
        parseMaybeJSON(
          body.cafeDetails ??
          source.cafe ??
          existing?.cafe,
          existing?.cafe || {}
        ),

      hotel:
        parseMaybeJSON(
          body.hotelDetails ??
          source.hotel ??
          existing?.hotel,
          existing?.hotel || {}
        ),
    };
  };

/* ============================================================
   AUDIT REQUIREMENTS
============================================================ */

const buildAuditRequirements =
  (
    body = {},
    existing = {}
  ) => {
    const incoming =
      parseMaybeJSON(
        body.auditRequirements,
        {}
      );

    const source =
      incoming &&
        typeof incoming ===
        "object" &&
        !Array.isArray(incoming)
        ? incoming
        : {};

    return {
      requireAuditReport:
        toBoolean(
          body.requireAuditReport ??
          source.requireAuditReport ??
          existing?.requireAuditReport,
          true
        ),

      requireCapa:
        toBoolean(
          body.requireCapa ??
          source.requireCapa ??
          existing?.requireCapa,
          false
        ),

      preferredAuditDate:
        body.preferredAuditDate ??
        source.preferredAuditDate ??
        existing?.preferredAuditDate ??
        null,

      preferredTime:
        body.preferredTime ??
        source.preferredTime ??
        existing?.preferredTime ??
        "",

      numberOfLocations:
        toNumber(
          body.numberOfLocations ??
          source.numberOfLocations ??
          existing?.numberOfLocations,
          1
        ),

      locationsSimilar:
        toBoolean(
          body.locationsSimilar ??
          source.locationsSimilar ??
          existing?.locationsSimilar,
          false
        ),
    };
  };

/* ============================================================
   AUDIT REQUEST
============================================================ */

const buildAuditRequest =
  (
    body = {},
    existing = {}
  ) => {
    const incoming =
      parseMaybeJSON(
        body.auditRequest,
        {}
      );

    const source =
      incoming &&
        typeof incoming ===
        "object" &&
        !Array.isArray(incoming)
        ? incoming
        : {};

    const services =
      parseArray(
        body.requestedServices ??
        body.services ??
        source.services ??
        existing?.services
      );

    const status =
      body.auditRequestStatus ??
      source.status ??
      existing?.status ??
      "converted";

    const priority =
      body.auditRequestPriority ??
      source.priority ??
      existing?.priority ??
      "normal";

    const sourceValue =
      body.auditRequestSource ??
      source.source ??
      existing?.source ??
      body.source ??
      "admin";

    const validStatuses = [
      "new",
      "reviewing",
      "contacted",
      "quoted",
      "scheduled",
      "converted",
      "rejected",
      "cancelled",
    ];

    const validPriorities = [
      "low",
      "normal",
      "high",
      "urgent",
    ];

    const validSources = [
      "website",
      "referral",
      "social_media",
      "advertisement",
      "direct",
      "admin",
      "other",
      "manufacturing",
    ];

    return {
      requestNumber:
        body.requestNumber ??
        source.requestNumber ??
        existing?.requestNumber ??
        "",

      status:
        validStatuses.includes(
          status
        )
          ? status
          : "converted",

      priority:
        validPriorities.includes(
          priority
        )
          ? priority
          : "normal",

      source:
        validSources.includes(
          sourceValue
        )
          ? sourceValue
          : "admin",

      services,

      hearAboutUs:
        body.hearAboutUs ??
        source.hearAboutUs ??
        existing?.hearAboutUs ??
        "",

      hearAboutOther:
        body.hearAboutOther ??
        source.hearAboutOther ??
        existing?.hearAboutOther ??
        "",

      finalConfirmation:
        toBoolean(
          body.finalConfirmation ??
          source.finalConfirmation ??
          existing?.finalConfirmation,
          true
        ),

      allowContact:
        toBoolean(
          body.allowContact ??
          source.allowContact ??
          existing?.allowContact,
          true
        ),

      requestedAt:
        existing?.requestedAt ||
        source.requestedAt ||
        new Date(),

      convertedAt:
        source.convertedAt ??
        existing?.convertedAt ??
        null,

      internalNotes:
        body.auditInternalNotes ??
        source.internalNotes ??
        existing?.internalNotes ??
        "",

      adminNotes:
        body.adminNotes ??
        source.adminNotes ??
        existing?.adminNotes ??
        "",
    };
  };

/* ============================================================
   UPLOADED DOCUMENTS
============================================================ */

const buildUploadedDocuments =
  (
    req,
    body = {},
    existing = []
  ) => {
    const bodyDocuments =
      parseArray(
        body.uploadedDocuments
      );

    const files =
      Array.isArray(req.files)
        ? req.files
        : req.files
          ? Object.values(
            req.files
          ).flat()
          : [];

    const fileDocuments =
      files.map(
        (file) => ({
          originalFileName:
            file.originalname ||
            file.filename ||
            "",

          fileName:
            file.filename ||
            "",

          fileUrl:
            file.path ||
            "",

          mimeType:
            file.mimetype ||
            "",

          fileSize:
            file.size || 0,

          documentType:
            "",

          uploadedAt:
            new Date(),
        })
      );

    const existingDocuments =
      Array.isArray(existing)
        ? existing
        : [];

    return [
      ...existingDocuments,
      ...bodyDocuments.filter(
        (item) =>
          item &&
          typeof item ===
          "object"
      ),
      ...fileDocuments,
    ];
  };

/* ============================================================
   IMAGE / LOGO NORMALIZATION
============================================================ */

const normalizeLogo = (
  value,
  existing = null
) => {
  const parsed =
    parseMaybeJSON(
      value,
      null
    );

  if (
    parsed &&
    typeof parsed ===
    "object" &&
    !Array.isArray(parsed)
  ) {
    return parsed;
  }

  if (
    typeof parsed ===
    "string" &&
    parsed.trim()
  ) {
    return {
      url: parsed.trim(),
    };
  }

  return existing || undefined;
};

const normalizeImages = (
  value,
  existing = []
) => {
  if (
    value === undefined
  ) {
    return existing;
  }

  const parsed =
    parseArray(value);

  return parsed
    .map((item) => {
      if (
        typeof item ===
        "object" &&
        item !== null
      ) {
        return item;
      }

      if (
        typeof item ===
        "string" &&
        item.trim()
      ) {
        return {
          url: item.trim(),
        };
      }

      return null;
    })
    .filter(Boolean);
};

/* ============================================================
   AUDITOR RESTAURANT ACCESS
============================================================ */

const getAuditorRestaurantIds =
  async (userId) => {
    if (
      !userId ||
      !validObjectId(userId)
    ) {
      return [];
    }

    const [
      restaurants,
      assignments,
      audits,
    ] = await Promise.all([
      Restaurant.find({
        assignedAuditor:
          userId,
        isDeleted: {
          $ne: true,
        },
      })
        .select("_id")
        .lean(),

      AuditAssignment.find({
        auditor:
          userId,
        status: {
          $nin: [
            "cancelled",
            "expired",
          ],
        },
      })
        .select(
          "restaurant"
        )
        .lean(),

      Audit.find({
        auditor:
          userId,
        restaurant: {
          $ne: null,
        },
        status: {
          $nin: [
            "cancelled",
          ],
        },
      })
        .select(
          "restaurant"
        )
        .lean(),
    ]);

    const ids =
      new Map();

    restaurants.forEach(
      (item) => {
        if (item._id) {
          ids.set(
            String(item._id),
            item._id
          );
        }
      }
    );

    assignments.forEach(
      (item) => {
        if (item.restaurant) {
          ids.set(
            String(item.restaurant),
            item.restaurant
          );
        }
      }
    );

    audits.forEach(
      (item) => {
        if (item.restaurant) {
          ids.set(
            String(item.restaurant),
            item.restaurant
          );
        }
      }
    );

    return [
      ...ids.values(),
    ];
  };

const auditorCanAccessRestaurant =
  async (
    restaurantId,
    userId
  ) => {
    if (
      !restaurantId ||
      !userId
    ) {
      return false;
    }

    const assignedDirectly =
      await Restaurant.exists({
        _id:
          restaurantId,

        assignedAuditor:
          userId,

        isDeleted: {
          $ne: true,
        },
      });

    if (assignedDirectly) {
      return true;
    }

    const assignment =
      await AuditAssignment.exists({
        restaurant:
          restaurantId,

        auditor:
          userId,

        status: {
          $nin: [
            "cancelled",
            "expired",
          ],
        },
      });

    if (assignment) {
      return true;
    }

    const audit =
      await Audit.exists({
        restaurant:
          restaurantId,

        auditor:
          userId,

        status: {
          $nin: [
            "cancelled",
          ],
        },
      });

    return Boolean(audit);
  };

/* ============================================================
   CREATE RESTAURANT
============================================================ */

/* ============================================================
   CREATE RESTAURANT
============================================================ */

export const createRestaurant = async (req, res) => {
  try {
    const user = getAuthUser(req);
    const userId = getAuthUserId(req);
    const role = getUserRole(req);

    console.log(
      "Create restaurant request by user:",
      userId,
      "role:",
      role
    );

    /* ========================================================
       AUTHORIZATION
    ======================================================== */

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only administrators can create restaurants.",
      });
    }

    if (!userId || !validObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message:
          "Authenticated user not found.",
      });
    }

    /* ========================================================
       REQUEST BODY
    ======================================================== */

    const body = req.body || {};

    console.log(
      "Restaurant request body:",
      body
    );

    /* ========================================================
       RESTAURANT NAME
    ======================================================== */

    const finalName = String(
      body.restaurantName ||
      body.name ||
      body.businessName ||
      body.kitchenName ||
      ""
    ).trim();

    console.log(
      "Creating restaurant with name:",
      finalName
    );

    if (!finalName) {
      return res.status(400).json({
        success: false,
        message:
          "Restaurant name is required.",
      });
    }

    /* ========================================================
       CONTACT PERSON

       Supports BOTH:

       1. Flat FormData fields
          contactPersonName
          contactPersonEmail
          contactPhone

       2. JSON contactPerson object
    ======================================================== */

    let incomingContactPerson =
      parseMaybeJSON(
        body.contactPerson,
        {}
      );

    if (
      !incomingContactPerson ||
      typeof incomingContactPerson !== "object" ||
      Array.isArray(incomingContactPerson)
    ) {
      incomingContactPerson = {};
    }

    /* ========================================================
       EMAIL

       IMPORTANT:
       Email is NOT required by the Restaurant model.

       We accept every common frontend format.
       If no email is supplied, save an empty string.
    ======================================================== */

    const email = normalizeEmail(
      body.email ||
      body.contactEmail ||
      body.contactPersonEmail ||
      incomingContactPerson.email ||
      incomingContactPerson.emailAddress ||
      ""
    );

    /* ========================================================
       PHONE
    ======================================================== */

    const phone = String(
      body.phone ||
      body.contactPhone ||
      incomingContactPerson.phone ||
      incomingContactPerson.mobile ||
      incomingContactPerson.phoneNumber ||
      ""
    ).trim();

    const alternatePhone = String(
      body.alternatePhone ||
      body.contactAlternatePhone ||
      incomingContactPerson.alternatePhone ||
      incomingContactPerson.alternatePhoneNumber ||
      ""
    ).trim();

    /* ========================================================
       CONTACT PERSON
    ======================================================== */

    const contactPerson = {
      name: String(
        body.contactPersonName ||
        body.ownerName ||
        incomingContactPerson.name ||
        incomingContactPerson.fullName ||
        ""
      ).trim(),

      designation: String(
        body.contactPersonDesignation ||
        incomingContactPerson.designation ||
        incomingContactPerson.position ||
        ""
      ).trim(),

      email,

      phone,

      alternatePhone,
    };

    /* ========================================================
       DUPLICATE EMAIL CHECK

       Only perform this check when an email actually exists.
    ======================================================== */

    if (email) {
      const existingByEmail =
        await Restaurant.findOne({
          email,
          isDeleted: {
            $ne: true,
          },
        }).lean();

      if (existingByEmail) {
        return res.status(409).json({
          success: false,
          message:
            "A restaurant with this email already exists.",
          data: {
            id: existingByEmail._id,
            restaurantNumber:
              existingByEmail.restaurantNumber,
          },
        });
      }
    }

    /* ========================================================
       RESTAURANT NUMBER
    ======================================================== */

    const restaurantNumber =
      await generateRestaurantNumber();

    /* ========================================================
       SLUG
    ======================================================== */

    const slug =
      await createUniqueSlug(
        finalName
      );

    /* ========================================================
       ADDRESS
    ======================================================== */

    const address =
      buildAddress(body);

    /* ========================================================
       RESTAURANT TYPE
    ======================================================== */

    const rawRestaurantType =
      body.businessType ||
      body.restaurantType ||
      "restaurant";

    const restaurantTypeAliases = {
      "cloud-kitchen":
        "cloud_kitchen",

      "cloud kitchen":
        "cloud_kitchen",

      "fast-food":
        "fast_food",

      "fast food":
        "fast_food",

      "sweet-shop":
        "sweet_shop",

      "sweet shop":
        "sweet_shop",

      "food-truck":
        "food_truck",

      "food truck":
        "food_truck",
    };

    const normalizedRestaurantType =
      String(rawRestaurantType)
        .trim()
        .toLowerCase();

    const restaurantType =
      restaurantTypeAliases[
      normalizedRestaurantType
      ] ||
      normalizedRestaurantType;

    const allowedRestaurantTypes = [
      "restaurant",
      "cafe",
      "bakery",
      "cloud_kitchen",
      "food_truck",
      "hotel",
      "catering",
      "canteen",
      "bar",
      "fast_food",
      "sweet_shop",
      "takeaway",
      "other",
      "manufacturing",
    ];

    if (
      !allowedRestaurantTypes.includes(
        restaurantType
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid restaurant type.",
        received:
          rawRestaurantType,
        allowed:
          allowedRestaurantTypes,
      });
    }

    /* ========================================================
       BUSINESS
    ======================================================== */

    const business =
      buildBusiness(body);

    /* ========================================================
       BUSINESS DETAILS
    ======================================================== */

    const businessDetails =
      buildBusinessDetails(body);

    /* ========================================================
       REGISTRATIONS
    ======================================================== */

    const registrations =
      buildRegistrations(body);

    /* ========================================================
       AUDIT REQUIREMENTS
    ======================================================== */

    const auditRequirements =
      buildAuditRequirements(body);

    /* ========================================================
       AUDIT REQUEST
    ======================================================== */

    const auditRequest =
      buildAuditRequest(body);

    /* ========================================================
       SERVICES
    ======================================================== */

    const requestedServices =
      parseArray(
        body.requestedServices ??
        body.services ??
        auditRequest.services
      );

    /* ========================================================
       PRICING
    ======================================================== */

    const estimatedAuditAmount =
      toNumber(
        body.estimatedAuditAmount ??
        body.estimatedTotal ??
        body.totalAmount ??
        body.auditAmount,
        0
      );

    /* ========================================================
       DOCUMENTS
    ======================================================== */

    const uploadedDocuments =
      buildUploadedDocuments(
        req,
        body
      );

    const documentTypes =
      parseArray(
        body.documentTypes
      );

    /* ========================================================
       NORMALIZE STATUS VALUES

       Prevent invalid frontend values from reaching
       Mongoose enum validation.
    ======================================================== */

    const allowedStatuses = [
      "prospect",
      "active",
      "audit_pending",
      "audit_in_progress",
      "certified",
      "inactive",
      "suspended",
      "blacklisted",
    ];

    const allowedAuditStatuses = [
      "not_started",
      "pending",
      "assigned",
      "in_progress",
      "submitted",
      "under_review",
      "approved",
      "completed",
    ];

    const allowedPriorities = [
      "low",
      "normal",
      "high",
      "urgent",
    ];

    const allowedSources = [
      "website",
      "referral",
      "social_media",
      "advertisement",
      "direct",
      "admin",
      "other",
      "manufacturing",
    ];

    const status =
      allowedStatuses.includes(
        String(body.status || "").trim()
      )
        ? String(body.status).trim()
        : "prospect";

    const auditStatus =
      allowedAuditStatuses.includes(
        String(body.auditStatus || "").trim()
      )
        ? String(body.auditStatus).trim()
        : "pending";

    const priority =
      allowedPriorities.includes(
        String(
          body.priority ||
          auditRequest.priority ||
          ""
        ).trim()
      )
        ? String(
          body.priority ||
          auditRequest.priority
        ).trim()
        : "normal";

    const source =
      allowedSources.includes(
        String(
          body.source ||
          auditRequest.source ||
          ""
        ).trim()
      )
        ? String(
          body.source ||
          auditRequest.source
        ).trim()
        : "admin";

    /* ========================================================
       RESTAURANT DATA
    ======================================================== */

    const restaurantData = {
      restaurantNumber,

      name: finalName,

      restaurantName: finalName,

      legalName: String(
        body.legalName || ""
      ).trim(),

      slug,

      restaurantType,

      cuisine:
        parseArray(body.cuisine),

      cuisineType: String(
        body.cuisineType || ""
      ).trim(),

      foodCategory:
        parseArray(
          body.foodCategory
        ),

      description: String(
        body.description ||
        body.additionalInformation ||
        ""
      ).trim(),

      ownerName: String(
        body.ownerName ||
        body.contactPersonName ||
        incomingContactPerson.name ||
        ""
      ).trim(),

      restaurantAddress:
        address.fullAddress ||
        address.line1 ||
        "",

      contactPerson,

      /*
       * Email is now optional.
       */
      email,

      phone,

      alternatePhone,

      website: String(
        body.website || ""
      ).trim(),

      address,

      business,

      businessDetails,

      registrations,

      requestedServices,

      otherService: String(
        body.otherService ||
        ""
      ).trim(),

      pricingAcknowledged:
        toBoolean(
          body.pricingAcknowledged,
          false
        ),

      estimatedAuditAmount,

      estimatedTotal:
        estimatedAuditAmount,

      currency: String(
        body.currency ||
        "INR"
      )
        .trim()
        .toUpperCase(),

      uploadedDocuments,

      documentTypes,

      auditRequirements,

      auditRequest: {
        ...auditRequest,

        services:
          requestedServices,

        status:
          auditRequest.status ||
          "converted",

        requestedAt:
          auditRequest.requestedAt ||
          new Date(),
      },

      status,

      auditStatus,

      priority,

      clientPortalEnabled:
        toBoolean(
          body.clientPortalEnabled,
          false
        ),

      notes: String(
        body.notes || ""
      ).trim(),

      internalNotes: String(
        body.internalNotes || ""
      ).trim(),

      source,

      referralName: String(
        body.referralName || ""
      ).trim(),

      isActive: true,

      isDeleted: false,

      deletedAt: null,

      createdBy: userId,

      createdByName:
        getUserName(user),

      createdByRole: role,

      updatedBy: userId,

      updatedByName:
        getUserName(user),
    };

    /* ========================================================
       LOGO
    ======================================================== */

    const logo =
      normalizeLogo(
        body.logo
      );

    if (logo) {
      restaurantData.logo =
        logo;
    }

    /* ========================================================
       IMAGES
    ======================================================== */

    if (
      body.images !==
      undefined
    ) {
      restaurantData.images =
        normalizeImages(
          body.images
        );
    }

    /* ========================================================
       CLIENT USER
    ======================================================== */

    if (
      body.clientUser &&
      validObjectId(
        body.clientUser
      )
    ) {
      restaurantData.clientUser =
        body.clientUser;
    }

    /* ========================================================
       DEBUG LOG
    ======================================================== */

    console.log(
      "Final restaurant data:",
      JSON.stringify(
        {
          restaurantNumber:
            restaurantData.restaurantNumber,

          name:
            restaurantData.name,

          email:
            restaurantData.email,

          phone:
            restaurantData.phone,

          restaurantType:
            restaurantData.restaurantType,

          status:
            restaurantData.status,

          auditStatus:
            restaurantData.auditStatus,

          createdBy:
            restaurantData.createdBy,

          createdByRole:
            restaurantData.createdByRole,
        },
        null,
        2
      )
    );

    /* ========================================================
       MONGOOSE VALIDATION BEFORE CREATE

       This gives us the exact validation error.
    ======================================================== */

    const restaurantDocument =
      new Restaurant(
        restaurantData
      );

    await restaurantDocument.validate();

    /* ========================================================
       SAVE
    ======================================================== */

    const restaurant =
      await restaurantDocument.save();

    /* ========================================================
       ACTIVITY LOG
    ======================================================== */

    await createActivityLog({
      req,

      action:
        "restaurant_created",

      description:
        `Restaurant ${restaurantDisplayName(
          restaurant
        )} was created.`,

      targetId:
        restaurant._id,

      targetName:
        restaurantDisplayName(
          restaurant
        ),

      metadata: {
        restaurantNumber:
          restaurant.restaurantNumber,

        email:
          restaurant.email,

        restaurantType:
          restaurant.restaurantType,

        requestedServices:
          restaurant.requestedServices ||
          [],

        estimatedTotal:
          restaurant.estimatedTotal ||
          0,
      },
    });

    /* ========================================================
       SUCCESS
    ======================================================== */

    console.log(
      "Restaurant created successfully:",
      restaurant._id
    );

    return res.status(201).json({
      success: true,

      message:
        "Restaurant created successfully.",

      data: restaurant,
    });
  } catch (error) {
    console.error(
      "Create restaurant error:",
      error
    );

    /* ========================================================
       ACTIVITY LOG
    ======================================================== */

    await createActivityLog({
      req,

      action:
        "restaurant_create_failed",

      description:
        "Failed to create restaurant.",

      status:
        "failed",

      metadata: {
        error:
          error?.message ||
          "Unknown error",

        name:
          error?.name ||
          "Error",

        code:
          error?.code ||
          null,
      },
    });

    /* ========================================================
       DUPLICATE KEY
    ======================================================== */

    if (
      error?.code ===
      11000
    ) {
      const duplicateFields =
        Object.keys(
          error.keyPattern ||
          {}
        );

      return res.status(409).json({
        success: false,

        message:
          "A restaurant with the same unique information already exists.",

        duplicateFields,

        error:
          process.env.NODE_ENV ===
            "development"
            ? error.message
            : undefined,
      });
    }

    /* ========================================================
       MONGOOSE VALIDATION
    ======================================================== */

    if (
      error?.name ===
      "ValidationError"
    ) {
      const errors =
        Object.values(
          error.errors ||
          {}
        ).map(
          (item) => ({
            field:
              item.path,

            message:
              item.message,

            value:
              item.value,

            kind:
              item.kind,
          })
        );

      console.error(
        "Restaurant validation errors:",
        errors
      );

      return res.status(400).json({
        success: false,

        message:
          "Restaurant validation failed.",

        errors,

        error:
          process.env.NODE_ENV ===
            "development"
            ? error.message
            : undefined,
      });
    }

    /* ========================================================
       CAST ERROR
    ======================================================== */

    if (
      error?.name ===
      "CastError"
    ) {
      return res.status(400).json({
        success: false,

        message:
          `Invalid value for ${error.path}.`,

        field:
          error.path,

        value:
          error.value,

        error:
          process.env.NODE_ENV ===
            "development"
            ? error.message
            : undefined,
      });
    }

    /* ========================================================
       BAD REQUEST
    ======================================================== */

    if (
      error?.statusCode >=
      400 &&
      error?.statusCode < 500
    ) {
      return res.status(
        error.statusCode
      ).json({
        success: false,

        message:
          error.message ||
          "Invalid restaurant request.",

        error:
          process.env.NODE_ENV ===
            "development"
            ? error.message
            : undefined,
      });
    }

    /* ========================================================
       INTERNAL ERROR
    ======================================================== */

    return res.status(500).json({
      success: false,

      message:
        "Unable to create restaurant.",

      error:
        process.env.NODE_ENV ===
          "development"
          ? error.message
          : undefined,
    });
  }
};

/* ============================================================
   GET RESTAURANTS
============================================================ */

export const getRestaurants =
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
        auditStatus,
        restaurantType,
        cuisineType,
        assignedAuditor,
        isDeleted = "false",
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

      if (
        String(isDeleted) ===
        "true"
      ) {
        query.isDeleted = true;
      } else {
        query.isDeleted = {
          $ne: true,
        };
      }

      if (
        role === "auditor"
      ) {
        const restaurantIds =
          await getAuditorRestaurantIds(
            userId
          );

        query._id = {
          $in:
            restaurantIds,
        };
      }

      if (
        search &&
        String(search).trim()
      ) {
        const searchValue =
          String(search).trim();

        query.$or = [
          {
            restaurantName: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            name: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            restaurantNumber: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            ownerName: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            email: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            phone: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            "address.city": {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            "address.state": {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            restaurantType: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            cuisineType: {
              $regex:
                searchValue,
              $options: "i",
            },
          },
        ];
      }

      if (status) {
        query.status =
          status;
      }

      if (auditStatus) {
        query.auditStatus =
          auditStatus;
      }

      if (restaurantType) {
        query.restaurantType =
          restaurantType;
      }

      if (cuisineType) {
        query.cuisineType =
          cuisineType;
      }

      if (
        assignedAuditor &&
        validObjectId(
          assignedAuditor
        )
      ) {
        query.assignedAuditor =
          assignedAuditor;
      }

      const allowedSortFields = [
        "createdAt",
        "updatedAt",
        "restaurantName",
        "name",
        "restaurantNumber",
        "status",
        "auditStatus",
        "priority",
      ];

      const safeSortBy =
        allowedSortFields.includes(
          sortBy
        )
          ? sortBy
          : "createdAt";

      const sort = {
        [safeSortBy]:
          String(
            sortOrder
          ).toLowerCase() ===
            "asc"
            ? 1
            : -1,
      };

      const [
        restaurants,
        total,
      ] = await Promise.all([
        populateRestaurant(
          Restaurant.find(query)
            .sort(sort)
            .skip(skip)
            .limit(limitNumber)
        ).lean(),

        Restaurant.countDocuments(
          query
        ),
      ]);

      const pages =
        Math.ceil(
          total /
          limitNumber
        );

      return res.json({
        success: true,

        data:
          restaurants,

        pagination: {
          page:
            pageNumber,

          limit:
            limitNumber,

          total,

          pages,

          hasNextPage:
            pageNumber < pages,

          hasPrevPage:
            pageNumber > 1,
        },
      });
    } catch (error) {
      console.error(
        "Get restaurants error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch restaurants.",
      });
    }
  };

/* ============================================================
   GET RESTAURANT BY ID
============================================================ */

export const getRestaurantById =
  async (req, res) => {
    try {
      const {
        id,
      } = req.params;

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid restaurant ID.",
        });
      }

      const restaurant =
        await populateRestaurant(
          Restaurant.findById(id)
        );

      if (!restaurant) {
        return res.status(404).json({
          success: false,
          message:
            "Restaurant not found.",
        });
      }

      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      if (
        restaurant.isDeleted &&
        !isAdminRole(role)
      ) {
        return res.status(404).json({
          success: false,
          message:
            "Restaurant not found.",
        });
      }

      if (
        role === "auditor"
      ) {
        const allowed =
          await auditorCanAccessRestaurant(
            id,
            userId
          );

        if (!allowed) {
          return res.status(403).json({
            success: false,
            message:
              "You are not authorized to view this restaurant.",
          });
        }
      }

      return res.json({
        success: true,
        data:
          restaurant,
      });
    } catch (error) {
      console.error(
        "Get restaurant error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch restaurant.",
      });
    }
  };

/* ============================================================
   UPDATE RESTAURANT
============================================================ */

export const updateRestaurant =
  async (req, res) => {
    try {
      const {
        id,
      } = req.params;

      const role =
        getUserRole(req);

      const user =
        getAuthUser(req);

      const userId =
        getAuthUserId(req);

      /* ========================================================
         AUTHORIZATION
      ======================================================== */

      if (
        !isAdminRole(role)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only administrators can update restaurants.",
        });
      }

      /* ========================================================
         VALIDATE RESTAURANT ID
      ======================================================== */

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid restaurant ID.",
        });
      }

      /* ========================================================
         FIND RESTAURANT
      ======================================================== */

      const restaurant =
        await Restaurant.findById(
          id
        );

      if (!restaurant) {
        return res.status(404).json({
          success: false,
          message:
            "Restaurant not found.",
        });
      }

      const body =
        req.body || {};

      /* ========================================================
         BASIC INFORMATION
      ======================================================== */

      if (
        body.restaurantName !==
        undefined
      ) {
        restaurant.restaurantName =
          String(
            body.restaurantName
          ).trim();

        restaurant.name =
          restaurant.restaurantName;
      } else if (
        body.name !==
        undefined
      ) {
        restaurant.name =
          String(
            body.name
          ).trim();

        restaurant.restaurantName =
          restaurant.name;
      }

      if (
        body.legalName !==
        undefined
      ) {
        restaurant.legalName =
          body.legalName;
      }

      if (
        body.ownerName !==
        undefined
      ) {
        restaurant.ownerName =
          body.ownerName;
      }

      if (
        body.email !==
        undefined
      ) {
        restaurant.email =
          normalizeEmail(
            body.email
          );
      }

      if (
        body.phone !==
        undefined
      ) {
        restaurant.phone =
          body.phone;
      }

      if (
        body.alternatePhone !==
        undefined
      ) {
        restaurant.alternatePhone =
          body.alternatePhone;
      }

      if (
        body.website !==
        undefined
      ) {
        restaurant.website =
          body.website;
      }

      /* ========================================================
         RESTAURANT TYPE

         Frontend can send:

         restaurant
         cafe
         bakery
         cloud-kitchen
         cloud_kitchen
         food-truck
         food_truck
         hotel
         catering
         canteen
         bar
         fast-food
         fast_food
         sweet-shop
         sweet_shop
         takeaway
         other

         Database stores:

         cloud_kitchen
         food_truck
         fast_food
         sweet_shop
      ======================================================== */

      if (
        body.restaurantType !==
        undefined ||
        body.businessType !==
        undefined
      ) {
        const rawRestaurantType =
          body.restaurantType ??
          body.businessType;

        const restaurantTypeAliases = {
          "cloud-kitchen":
            "cloud_kitchen",

          "cloud_kitchen":
            "cloud_kitchen",

          "fast-food":
            "fast_food",

          "fast_food":
            "fast_food",

          "sweet-shop":
            "sweet_shop",

          "sweet_shop":
            "sweet_shop",

          "food-truck":
            "food_truck",

          "food_truck":
            "food_truck",
        };

        const normalizedRestaurantType =
          restaurantTypeAliases[
          String(
            rawRestaurantType
          )
            .trim()
            .toLowerCase()
          ] ||
          String(
            rawRestaurantType
          )
            .trim()
            .toLowerCase();

        const allowedRestaurantTypes = [
          "restaurant",
          "cafe",
          "bakery",
          "cloud_kitchen",
          "food_truck",
          "hotel",
          "catering",
          "canteen",
          "bar",
          "fast_food",
          "sweet_shop",
          "takeaway",
          "other",
          "manufacturing",
        ];

        if (
          !allowedRestaurantTypes.includes(
            normalizedRestaurantType
          )
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid restaurant type.",
            error:
              `Received: ${rawRestaurantType}`,
          });
        }

        restaurant.restaurantType =
          normalizedRestaurantType;
      }

      /* ========================================================
         CUISINE
      ======================================================== */

      if (
        body.cuisine !==
        undefined
      ) {
        restaurant.cuisine =
          parseArray(
            body.cuisine
          );
      }

      if (
        body.cuisineType !==
        undefined
      ) {
        restaurant.cuisineType =
          body.cuisineType;
      }

      /* ========================================================
         FOOD CATEGORY
      ======================================================== */

      if (
        body.foodCategory !==
        undefined
      ) {
        restaurant.foodCategory =
          parseArray(
            body.foodCategory
          );
      }

      /* ========================================================
         DESCRIPTION
      ======================================================== */

      if (
        body.description !==
        undefined
      ) {
        restaurant.description =
          body.description;
      }

      /* ========================================================
         CONTACT PERSON
      ======================================================== */

      if (
        body.contactPerson !==
        undefined ||
        body.contactPersonName !==
        undefined ||
        body.contactPersonEmail !==
        undefined ||
        body.contactPhone !==
        undefined ||
        body.contactPersonDesignation !==
        undefined
      ) {
        const existing =
          restaurant.contactPerson
            ? restaurant.contactPerson.toObject
              ? restaurant.contactPerson.toObject()
              : restaurant.contactPerson
            : {};

        restaurant.contactPerson =
          buildContactPerson(
            body,
            existing
          );
      }

      /* ========================================================
         ADDRESS
      ======================================================== */

      if (
        body.address !==
        undefined ||
        body.restaurantAddress !==
        undefined ||
        body.city !==
        undefined ||
        body.state !==
        undefined ||
        body.pincode !==
        undefined
      ) {
        const currentAddress =
          restaurant.address
            ? restaurant.address.toObject
              ? restaurant.address.toObject()
              : restaurant.address
            : {};

        const addressBody = {
          ...body,

          address:
            body.address !==
              undefined
              ? body.address
              : currentAddress,

          restaurantAddress:
            body.restaurantAddress !==
              undefined
              ? body.restaurantAddress
              : currentAddress.line1,

          city:
            body.city !==
              undefined
              ? body.city
              : currentAddress.city,

          state:
            body.state !==
              undefined
              ? body.state
              : currentAddress.state,

          pincode:
            body.pincode !==
              undefined
              ? body.pincode
              : currentAddress.pincode,
        };

        restaurant.address =
          buildAddress(
            addressBody
          );

        restaurant.restaurantAddress =
          restaurant.address.fullAddress ||
          restaurant.address.line1 ||
          "";
      }

      /* ========================================================
         BUSINESS
      ======================================================== */

      if (
        body.business !==
        undefined ||
        body.establishedYear !==
        undefined ||
        body.numberOfBranches !==
        undefined ||
        body.seatingCapacity !==
        undefined ||
        body.employeeCount !==
        undefined ||
        body.operatingHours !==
        undefined
      ) {
        const existing =
          restaurant.business
            ? restaurant.business.toObject
              ? restaurant.business.toObject()
              : restaurant.business
            : {};

        restaurant.business =
          buildBusiness(
            body,
            existing
          );
      }

      /* ========================================================
         BUSINESS DETAILS
      ======================================================== */

      if (
        body.businessDetails !==
        undefined ||
        body.restaurantDetails !==
        undefined ||
        body.cloudKitchenDetails !==
        undefined ||
        body.cafeDetails !==
        undefined ||
        body.hotelDetails !==
        undefined
      ) {
        const existing =
          restaurant.businessDetails
            ? restaurant.businessDetails.toObject
              ? restaurant.businessDetails.toObject()
              : restaurant.businessDetails
            : {};

        restaurant.businessDetails =
          buildBusinessDetails(
            body,
            existing
          );
      }

      /* ========================================================
         REGISTRATIONS
      ======================================================== */

      if (
        body.registrations !==
        undefined ||
        body.fssai !==
        undefined ||
        body.gst !==
        undefined ||
        body.gstNumber !==
        undefined ||
        body.shopLicense !==
        undefined ||
        body.tradeLicense !==
        undefined ||
        body.fireSafety !==
        undefined
      ) {
        const existing =
          restaurant.registrations
            ? restaurant.registrations.toObject
              ? restaurant.registrations.toObject()
              : restaurant.registrations
            : {};

        restaurant.registrations =
          buildRegistrations(
            body,
            existing
          );
      }

      /* ========================================================
         SERVICES / PRICING
      ======================================================== */

      if (
        body.requestedServices !==
        undefined ||
        body.services !==
        undefined
      ) {
        const services =
          parseArray(
            body.requestedServices ??
            body.services
          );

        restaurant.requestedServices =
          services;

        if (
          restaurant.auditRequest
        ) {
          restaurant.auditRequest.services =
            services;
        }
      }

      if (
        body.otherService !==
        undefined
      ) {
        restaurant.otherService =
          body.otherService || "";

        if (
          restaurant.auditRequest
        ) {
          restaurant.auditRequest.otherService =
            body.otherService || "";
        }
      }

      if (
        body.pricingAcknowledged !==
        undefined
      ) {
        restaurant.pricingAcknowledged =
          toBoolean(
            body.pricingAcknowledged
          );
      }

      if (
        body.estimatedAuditAmount !==
        undefined ||
        body.estimatedTotal !==
        undefined
      ) {
        const amount =
          toNumber(
            body.estimatedAuditAmount ??
            body.estimatedTotal,
            0
          );

        restaurant.estimatedAuditAmount =
          amount;

        restaurant.estimatedTotal =
          amount;
      }

      if (
        body.currency !==
        undefined
      ) {
        restaurant.currency =
          body.currency;
      }

      /* ========================================================
         AUDIT REQUIREMENTS
      ======================================================== */

      if (
        body.auditRequirements !==
        undefined ||
        body.requireAuditReport !==
        undefined ||
        body.requireCapa !==
        undefined ||
        body.preferredAuditDate !==
        undefined ||
        body.preferredTime !==
        undefined ||
        body.numberOfLocations !==
        undefined ||
        body.locationsSimilar !==
        undefined
      ) {
        const existing =
          restaurant.auditRequirements
            ? restaurant.auditRequirements.toObject
              ? restaurant.auditRequirements.toObject()
              : restaurant.auditRequirements
            : {};

        restaurant.auditRequirements =
          buildAuditRequirements(
            body,
            existing
          );
      }

      /* ========================================================
         AUDIT REQUEST
      ======================================================== */

      if (
        body.auditRequest !==
        undefined ||
        body.requestNumber !==
        undefined ||
        body.auditRequestStatus !==
        undefined ||
        body.auditRequestPriority !==
        undefined ||
        body.hearAboutUs !==
        undefined ||
        body.hearAboutOther !==
        undefined ||
        body.finalConfirmation !==
        undefined ||
        body.allowContact !==
        undefined ||
        body.adminNotes !==
        undefined
      ) {
        const existing =
          restaurant.auditRequest
            ? restaurant.auditRequest.toObject
              ? restaurant.auditRequest.toObject()
              : restaurant.auditRequest
            : {};

        restaurant.auditRequest =
          buildAuditRequest(
            body,
            existing
          );
      }

      /* ========================================================
         DOCUMENTS
      ======================================================== */

      if (
        body.uploadedDocuments !==
        undefined ||
        (
          req.files &&
          Object.keys(req.files)
            .length > 0
        )
      ) {
        restaurant.uploadedDocuments =
          buildUploadedDocuments(
            req,
            body,
            restaurant.uploadedDocuments
          );
      }

      if (
        body.documentTypes !==
        undefined
      ) {
        restaurant.documentTypes =
          parseArray(
            body.documentTypes
          );
      }

      /* ========================================================
         RESTAURANT STATUS
      ======================================================== */

      const allowedStatuses = [
        "prospect",
        "active",
        "audit_pending",
        "audit_in_progress",
        "certified",
        "inactive",
        "suspended",
        "blacklisted",
      ];

      if (
        body.status !==
        undefined
      ) {
        const normalizedStatus =
          String(
            body.status
          )
            .trim()
            .toLowerCase();

        if (
          !allowedStatuses.includes(
            normalizedStatus
          )
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid restaurant status.",
            error:
              `Received: ${body.status}`,
          });
        }

        restaurant.status =
          normalizedStatus;
      }

      /* ========================================================
         AUDIT STATUS
      ======================================================== */

      const allowedAuditStatuses = [
        "not_started",
        "pending",
        "assigned",
        "in_progress",
        "submitted",
        "under_review",
        "approved",
        "completed",
      ];

      if (
        body.auditStatus !==
        undefined
      ) {
        const normalizedAuditStatus =
          String(
            body.auditStatus
          )
            .trim()
            .toLowerCase();

        if (
          !allowedAuditStatuses.includes(
            normalizedAuditStatus
          )
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid audit status.",
            error:
              `Received: ${body.auditStatus}`,
          });
        }

        restaurant.auditStatus =
          normalizedAuditStatus;
      }

      /* ========================================================
         PRIORITY
      ======================================================== */

      if (
        body.priority !==
        undefined
      ) {
        restaurant.priority =
          body.priority;
      }

      /* ========================================================
         NOTES
      ======================================================== */

      if (
        body.notes !==
        undefined
      ) {
        restaurant.notes =
          body.notes;
      }

      if (
        body.internalNotes !==
        undefined
      ) {
        restaurant.internalNotes =
          body.internalNotes;
      }

      /* ========================================================
         LOGO
      ======================================================== */

      if (
        body.logo !==
        undefined
      ) {
        const logo =
          normalizeLogo(
            body.logo,
            restaurant.logo
          );

        if (logo) {
          restaurant.logo =
            logo;
        }
      }

      /* ========================================================
         IMAGES
      ======================================================== */

      if (
        body.images !==
        undefined
      ) {
        restaurant.images =
          normalizeImages(
            body.images,
            restaurant.images
          );
      }

      /* ========================================================
         CLIENT PORTAL
      ======================================================== */

      if (
        body.clientPortalEnabled !==
        undefined
      ) {
        restaurant.clientPortalEnabled =
          toBoolean(
            body.clientPortalEnabled
          );
      }

      /* ========================================================
         SOURCE
      ======================================================== */

      if (
        body.source !==
        undefined
      ) {
        restaurant.source =
          body.source;
      }

      /* ========================================================
         REFERRAL
      ======================================================== */

      if (
        body.referralName !==
        undefined
      ) {
        restaurant.referralName =
          body.referralName;
      }

      /* ========================================================
         SLUG
      ======================================================== */

      if (
        restaurant.isModified(
          "restaurantName"
        ) ||
        restaurant.isModified(
          "name"
        )
      ) {
        restaurant.slug =
          await createUniqueSlug(
            restaurantDisplayName(
              restaurant
            ),
            restaurant._id
          );
      }

      /* ========================================================
         UPDATED BY
      ======================================================== */

      restaurant.updatedBy =
        userId;

      restaurant.updatedByName =
        getUserName(user);

      /* ========================================================
         SAVE
      ======================================================== */

      await restaurant.save();

      /* ========================================================
         ACTIVITY LOG
      ======================================================== */

      await createActivityLog({
        req,

        action:
          "restaurant_updated",

        description:
          `Restaurant ${restaurantDisplayName(
            restaurant
          )} was updated.`,

        targetId:
          restaurant._id,

        targetName:
          restaurantDisplayName(
            restaurant
          ),
      });

      /* ========================================================
         RESPONSE
      ======================================================== */

      return res.json({
        success: true,

        message:
          "Restaurant updated successfully.",

        data:
          restaurant,
      });
    } catch (error) {
      console.error(
        "Update restaurant error:",
        error
      );

      /* ========================================================
         DUPLICATE KEY
      ======================================================== */

      if (
        error?.code ===
        11000
      ) {
        return res.status(409).json({
          success: false,

          message:
            "A restaurant with the same unique information already exists.",

          error:
            process.env.NODE_ENV ===
              "development"
              ? error.message
              : undefined,
        });
      }

      /* ========================================================
         MONGOOSE VALIDATION ERROR
      ======================================================== */

      if (
        error?.name ===
        "ValidationError"
      ) {
        return res.status(400).json({
          success: false,

          message:
            "Restaurant validation failed.",

          errors:
            Object.values(
              error.errors || {}
            ).map(
              (item) => ({
                field:
                  item.path,

                message:
                  item.message,
              })
            ),
        });
      }

      /* ========================================================
         MONGOOSE CAST ERROR
      ======================================================== */

      if (
        error?.name ===
        "CastError"
      ) {
        return res.status(400).json({
          success: false,

          message:
            `Invalid value for ${error.path}.`,

          error:
            process.env.NODE_ENV ===
              "development"
              ? error.message
              : undefined,
        });
      }

      /* ========================================================
         GENERIC ERROR
      ======================================================== */

      return res.status(500).json({
        success: false,

        message:
          "Unable to update restaurant.",

        error:
          process.env.NODE_ENV ===
            "development"
            ? error.message
            : undefined,
      });
    }
  };

/* ============================================================
   DELETE RESTAURANT
============================================================ */

export const deleteRestaurant =
  async (req, res) => {
    try {
      const { id } = req.params;
      const userId = getAuthUserId(req);
      const role = getUserRole(req);

      // Deletion remains restricted to SuperAdmin.
      if (!isSuperadmin(role)) {
        return res.status(403).json({
          success: false,
          message: "Only SuperAdmin can delete restaurants.",
        });
      }

      if (!validObjectId(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid restaurant ID.",
        });
      }

      const restaurant = await Restaurant.findById(id);

      if (!restaurant) {
        return res.status(404).json({
          success: false,
          message: "Restaurant not found.",
        });
      }

      if (restaurant.isDeleted) {
        return res.status(400).json({
          success: false,
          message: "Restaurant is already deleted.",
        });
      }

      // Preserve all related records. This only measures and reports the
      // existing workload; it does not delete or modify audits/assignments.
      const [activeAuditCount, activeAssignmentCount] = await Promise.all([
        Audit.countDocuments({
          restaurant: id,
          status: {
            $in: ["assigned", "accepted", "in_progress", "submitted", "under_review"],
          },
        }),
        AuditAssignment.countDocuments({
          restaurant: id,
          status: {
            $in: ["assigned", "accepted", "in_progress", "submitted"],
          },
        }),
      ]);

      const deletedAt = new Date();

      // Soft delete only. Audit, assignment, invoice, certificate, report,
      // evidence and notification documents are intentionally untouched.
      restaurant.isDeleted = true;
      restaurant.deletedAt = deletedAt;
      restaurant.isActive = false;
      restaurant.status = "inactive";
      restaurant.updatedBy = userId;
      if (getAuthUser(req)?.name) {
        restaurant.updatedByName = getAuthUser(req).name;
      }

      await restaurant.save();

      await createActivityLog({
        req,
        action: "restaurant_deleted",
        description: `Restaurant ${restaurantDisplayName(restaurant)} was soft-deleted. Related audit and assignment records were preserved.`,
        targetId: restaurant._id,
        targetName: restaurantDisplayName(restaurant),
        metadata: {
          softDeleted: true,
          activeAuditCount,
          activeAssignmentCount,
          relatedRecordsPreserved: true,
        },
      });

      return res.json({
        success: true,
        message: "Restaurant deleted successfully. Related audit and assignment records have been preserved.",
        data: {
          restaurantId: restaurant._id,
          restaurantName: restaurantDisplayName(restaurant),
          isDeleted: true,
          deletedAt,
          preserved: {
            activeAudits: activeAuditCount,
            activeAssignments: activeAssignmentCount,
          },
        },
      });
    } catch (error) {
      console.error("Delete restaurant error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to delete restaurant.",
        error: process.env.NODE_ENV === "development" ? error.message : undefined,
      });
    }
  };

/* ============================================================
   RESTORE
============================================================ */

export const restoreRestaurant =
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
        !isAdminRole(role)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only administrators can restore restaurants.",
        });
      }

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid restaurant ID.",
        });
      }

      const restaurant =
        await Restaurant.findById(
          id
        );

      if (!restaurant) {
        return res.status(404).json({
          success: false,
          message:
            "Restaurant not found.",
        });
      }

      restaurant.isDeleted =
        false;

      restaurant.deletedAt =
        null;

      restaurant.isActive =
        true;

      if (
        restaurant.status ===
        "inactive"
      ) {
        restaurant.status =
          "prospect";
      }

      restaurant.updatedBy =
        userId;

      await restaurant.save();

      await createActivityLog({
        req,

        action:
          "restaurant_restored",

        description:
          `Restaurant ${restaurantDisplayName(
            restaurant
          )} was restored.`,

        targetId:
          restaurant._id,

        targetName:
          restaurantDisplayName(
            restaurant
          ),
      });

      return res.json({
        success: true,

        message:
          "Restaurant restored successfully.",

        data:
          restaurant,
      });
    } catch (error) {
      console.error(
        "Restore restaurant error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to restore restaurant.",
      });
    }
  };

/* ============================================================
   ASSIGN / REASSIGN AUDITOR
============================================================ */

export const assignAuditor =
  async (req, res) => {
    try {
      const {
        id,
      } = req.params;

      const auditorId =
        req.body?.auditorId ||
        req.body?.assignedAuditor ||
        req.body?.userId;

      const userId =
        getAuthUserId(req);

      const user =
        getAuthUser(req);

      const role =
        getUserRole(req);

      if (
        !isAdminRole(role)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only administrators can assign auditors.",
        });
      }

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid restaurant ID.",
        });
      }

      if (
        !validObjectId(
          auditorId
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Valid auditor ID is required.",
        });
      }

      const [
        restaurant,
        auditor,
      ] = await Promise.all([
        Restaurant.findById(
          id
        ),

        User.findOne({
          _id:
            auditorId,

          role:
            "auditor",

          status:
            "active",

          isDeleted: {
            $ne: true,
          },
        }),
      ]);

      if (!restaurant) {
        return res.status(404).json({
          success: false,
          message:
            "Restaurant not found.",
        });
      }

      if (
        restaurant.isDeleted
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Cannot assign an auditor to a deleted restaurant.",
        });
      }

      if (!auditor) {
        return res.status(404).json({
          success: false,
          message:
            "Active auditor not found.",
        });
      }

      const previousAuditorId =
        restaurant.assignedAuditor
          ? String(
            restaurant.assignedAuditor
          )
          : null;

      restaurant.assignedAuditor =
        auditor._id;

      restaurant.assignedAuditorName =
        getUserName(
          auditor
        );

      restaurant.assignedAuditorEmail =
        auditor.email;

      restaurant.assignedAuditorId =
        auditor.auditorId ||
        "";

      restaurant.assignedBy =
        userId;

      restaurant.assignedByName =
        getUserName(user);

      restaurant.assignedAt =
        new Date();

      if (
        [
          "not_started",
          "pending",
        ].includes(
          restaurant.auditStatus
        )
      ) {
        restaurant.auditStatus =
          "assigned";
      }

      if (
        restaurant.status ===
        "prospect"
      ) {
        restaurant.status =
          "audit_pending";
      }

      restaurant.updatedBy =
        userId;

      restaurant.updatedByName =
        getUserName(user);

      await restaurant.save();

      await createNotification({
        recipient:
          auditor._id,

        type:
          "system",

        category:
          "assignment",

        priority:
          "normal",

        title:
          previousAuditorId
            ? "Restaurant Reassigned"
            : "Restaurant Assigned",

        message:
          previousAuditorId
            ? `Restaurant ${restaurantDisplayName(
              restaurant
            )} has been reassigned to you.`
            : `Restaurant ${restaurantDisplayName(
              restaurant
            )} has been assigned to you.`,

        actionUrl:
          "/auditor/audits",

        actionLabel:
          "View Audits",

        relatedType:
          "Restaurant",

        relatedId:
          restaurant._id,

        relatedName:
          restaurantDisplayName(
            restaurant
          ),

        createdBy:
          userId,
      });

      if (
        previousAuditorId &&
        previousAuditorId !==
        String(
          auditor._id
        ) &&
        validObjectId(
          previousAuditorId
        )
      ) {
        await createNotification({
          recipient:
            previousAuditorId,

          type:
            "system",

          category:
            "assignment",

          priority:
            "normal",

          title:
            "Restaurant Reassigned",

          message:
            `Restaurant ${restaurantDisplayName(
              restaurant
            )} has been reassigned to another auditor.`,

          actionUrl:
            "/auditor/audits",

          actionLabel:
            "View Audits",

          relatedType:
            "Restaurant",

          relatedId:
            restaurant._id,

          relatedName:
            restaurantDisplayName(
              restaurant
            ),

          createdBy:
            userId,
        });
      }

      await createActivityLog({
        req,

        action:
          previousAuditorId
            ? "restaurant_auditor_reassigned"
            : "restaurant_auditor_assigned",

        description:
          `${previousAuditorId
            ? "Auditor was reassigned"
            : "Auditor was assigned"
          } for restaurant ${restaurantDisplayName(
            restaurant
          )}.`,

        targetId:
          restaurant._id,

        targetName:
          restaurantDisplayName(
            restaurant
          ),

        metadata: {
          previousAuditorId,

          auditorId:
            auditor._id,

          auditorName:
            getUserName(
              auditor
            ),

          auditorEmail:
            auditor.email,

          auditorCode:
            auditor.auditorId ||
            "",
        },
      });

      return res.json({
        success: true,

        message:
          previousAuditorId
            ? "Auditor reassigned successfully."
            : "Auditor assigned successfully.",

        data:
          restaurant,
      });
    } catch (error) {
      console.error(
        "Assign auditor error:",
        error
      );

      if (
        error?.name ===
        "ValidationError"
      ) {
        return res.status(400).json({
          success: false,

          message:
            "Auditor assignment validation failed.",

          errors:
            Object.values(
              error.errors || {}
            ).map(
              (item) => ({
                field:
                  item.path,
                message:
                  item.message,
              })
            ),
        });
      }

      return res.status(500).json({
        success: false,

        message:
          "Unable to assign auditor.",

        error:
          process.env.NODE_ENV ===
            "development"
            ? error.message
            : undefined,
      });
    }
  };

/* ============================================================
   REMOVE AUDITOR
============================================================ */

export const removeAuditor =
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
        !isAdminRole(role)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only administrators can remove auditors.",
        });
      }

      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid restaurant ID.",
        });
      }

      const restaurant =
        await Restaurant.findById(
          id
        );

      if (!restaurant) {
        return res.status(404).json({
          success: false,
          message:
            "Restaurant not found.",
        });
      }

      const previousAuditor =
        restaurant.assignedAuditor;

      restaurant.assignedAuditor =
        null;

      restaurant.assignedAuditorName =
        "";

      restaurant.assignedAuditorEmail =
        "";

      restaurant.assignedAuditorId =
        "";

      restaurant.assignedBy =
        null;

      restaurant.assignedByName =
        "";

      restaurant.assignedAt =
        null;

      if (
        restaurant.auditStatus ===
        "assigned"
      ) {
        restaurant.auditStatus =
          "pending";
      }

      restaurant.updatedBy =
        userId;

      await restaurant.save();

      if (
        previousAuditor &&
        validObjectId(
          previousAuditor
        )
      ) {
        await createNotification({
          recipient:
            previousAuditor,

          type:
            "system",

          category:
            "assignment",

          priority:
            "normal",

          title:
            "Restaurant Assignment Removed",

          message:
            `Your restaurant assignment for ${restaurantDisplayName(
              restaurant
            )} has been removed.`,

          actionUrl:
            "/auditor/audits",

          actionLabel:
            "View Audits",

          relatedType:
            "Restaurant",

          relatedId:
            restaurant._id,

          relatedName:
            restaurantDisplayName(
              restaurant
            ),

          createdBy:
            userId,
        });
      }

      await createActivityLog({
        req,

        action:
          "restaurant_auditor_removed",

        description:
          `Auditor assignment was removed from restaurant ${restaurantDisplayName(
            restaurant
          )}.`,

        targetId:
          restaurant._id,

        targetName:
          restaurantDisplayName(
            restaurant
          ),

        metadata: {
          previousAuditor:
            previousAuditor ||
            null,
        },
      });

      return res.json({
        success: true,

        message:
          "Auditor removed successfully.",

        data:
          restaurant,
      });
    } catch (error) {
      console.error(
        "Remove auditor error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to remove auditor.",
      });
    }
  };

/* ============================================================
   GET RESTAURANT AUDITS
============================================================ */

export const getRestaurantAudits =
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
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid restaurant ID.",
        });
      }

      const restaurant =
        await Restaurant.findById(
          id
        )
          .select(
            "_id restaurantName name isDeleted assignedAuditor"
          )
          .lean();

      if (!restaurant) {
        return res.status(404).json({
          success: false,
          message:
            "Restaurant not found.",
        });
      }

      if (
        role === "auditor"
      ) {
        const allowed =
          await auditorCanAccessRestaurant(
            id,
            userId
          );

        if (!allowed) {
          return res.status(403).json({
            success: false,
            message:
              "You are not authorized to view this restaurant's audits.",
          });
        }
      }

      const {
        page = 1,
        limit = 20,
        status,
        result,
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

      const query = {
        restaurant:
          id,
      };

      if (status) {
        query.status =
          status;
      }

      if (result) {
        query.result =
          result;
      }

      if (
        role === "auditor"
      ) {
        query.auditor =
          userId;
      }

      const skip =
        (pageNumber - 1) *
        limitNumber;

      const [
        audits,
        total,
      ] = await Promise.all([
        Audit.find(query)
          .populate(
            "auditor",
            "firstName lastName email auditorId"
          )
          .populate(
            "category",
            "name code type"
          )
          .populate(
            "createdBy",
            "firstName lastName email role"
          )
          .sort({
            createdAt: -1,
          })
          .skip(skip)
          .limit(limitNumber)
          .lean(),

        Audit.countDocuments(
          query
        ),
      ]);

      const pages =
        Math.ceil(
          total /
          limitNumber
        );

      return res.json({
        success: true,

        data:
          audits,

        pagination: {
          page:
            pageNumber,

          limit:
            limitNumber,

          total,

          pages,

          hasNextPage:
            pageNumber < pages,

          hasPrevPage:
            pageNumber > 1,
        },
      });
    } catch (error) {
      console.error(
        "Get restaurant audits error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch restaurant audits.",
      });
    }
  };

/* ============================================================
   GET RESTAURANT STATS
============================================================ */

export const getRestaurantStats =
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
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid restaurant ID.",
        });
      }

      const restaurant =
        await Restaurant.findById(
          id
        )
          .select(
            "_id restaurantName name status auditStatus assignedAuditor"
          )
          .lean();

      if (!restaurant) {
        return res.status(404).json({
          success: false,
          message:
            "Restaurant not found.",
        });
      }

      if (
        role === "auditor"
      ) {
        const allowed =
          await auditorCanAccessRestaurant(
            id,
            userId
          );

        if (!allowed) {
          return res.status(403).json({
            success: false,
            message:
              "You are not authorized to view this restaurant.",
          });
        }
      }

      const auditQuery = {
        restaurant:
          id,
      };

      if (
        role === "auditor"
      ) {
        auditQuery.auditor =
          userId;
      }

      const [
        totalAudits,
        pendingAudits,
        assignedAudits,
        acceptedAudits,
        inProgressAudits,
        submittedAudits,
        underReviewAudits,
        completedAudits,
        cancelledAudits,
        passedAudits,
        failedAudits,
        conditionalAudits,
        certificates,
        invoices,
      ] = await Promise.all([
        Audit.countDocuments(
          auditQuery
        ),

        Audit.countDocuments({
          ...auditQuery,

          status: {
            $in: [
              "draft",
              "pending",
            ],
          },
        }),

        Audit.countDocuments({
          ...auditQuery,
          status:
            "assigned",
        }),

        Audit.countDocuments({
          ...auditQuery,
          status:
            "accepted",
        }),

        Audit.countDocuments({
          ...auditQuery,
          status:
            "in_progress",
        }),

        Audit.countDocuments({
          ...auditQuery,
          status:
            "submitted",
        }),

        Audit.countDocuments({
          ...auditQuery,
          status:
            "under_review",
        }),

        Audit.countDocuments({
          ...auditQuery,

          status: {
            $in: [
              "approved",
              "completed",
            ],
          },
        }),

        Audit.countDocuments({
          ...auditQuery,
          status:
            "cancelled",
        }),

        Audit.countDocuments({
          ...auditQuery,
          result:
            "pass",
        }),

        Audit.countDocuments({
          ...auditQuery,
          result:
            "fail",
        }),

        Audit.countDocuments({
          ...auditQuery,
          result:
            "conditional",
        }),

        Certificate.countDocuments({
          restaurant:
            id,
        }),

        Invoice.countDocuments({
          restaurant:
            id,
        }),
      ]);

      const scoreData =
        await Audit.aggregate([
          {
            $match:
              auditQuery,
          },

          {
            $match: {
              "score.percentage": {
                $gte: 0,
              },
            },
          },

          {
            $group: {
              _id:
                null,

              averagePercentage: {
                $avg:
                  "$score.percentage",
              },

              highestPercentage: {
                $max:
                  "$score.percentage",
              },

              lowestPercentage: {
                $min:
                  "$score.percentage",
              },
            },
          },
        ]);

      const score =
        scoreData[0] || {};

      return res.json({
        success: true,

        data: {
          restaurant,

          totalAudits,

          pendingAudits,

          assignedAudits,

          acceptedAudits,

          inProgressAudits,

          submittedAudits,

          underReviewAudits,

          completedAudits,

          cancelledAudits,

          passedAudits,

          failedAudits,

          conditionalAudits,

          certificates,

          invoices,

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
        "Restaurant stats error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch restaurant statistics.",
      });
    }
  };

/* ============================================================
   GET RESTAURANT DASHBOARD
============================================================ */

export const getRestaurantDashboard =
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
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid restaurant ID.",
        });
      }

      const restaurant =
        await Restaurant.findById(
          id
        )
          .populate(
            "assignedAuditor",
            "firstName lastName email auditorId role status"
          )
          .populate(
            "assignedBy",
            "firstName lastName email role"
          )
          .lean();

      if (!restaurant) {
        return res.status(404).json({
          success: false,
          message:
            "Restaurant not found.",
        });
      }

      if (
        role === "auditor"
      ) {
        const allowed =
          await auditorCanAccessRestaurant(
            id,
            userId
          );

        if (!allowed) {
          return res.status(403).json({
            success: false,
            message:
              "You are not authorized to view this restaurant.",
          });
        }
      }

      const auditQuery = {
        restaurant:
          id,
      };

      if (
        role === "auditor"
      ) {
        auditQuery.auditor =
          userId;
      }

      const [
        recentAudits,
        recentAssignments,
        recentInvoices,
        recentCertificates,
      ] = await Promise.all([
        Audit.find(auditQuery)
          .populate(
            "auditor",
            "firstName lastName email auditorId"
          )
          .populate(
            "category",
            "name code type"
          )
          .sort({
            createdAt: -1,
          })
          .limit(10)
          .lean(),

        AuditAssignment.find({
          restaurant:
            id,

          ...(role === "auditor"
            ? {
              auditor:
                userId,
            }
            : {}),
        })
          .populate(
            "auditor",
            "firstName lastName email auditorId"
          )
          .populate(
            "assignedBy",
            "firstName lastName email role"
          )
          .sort({
            createdAt: -1,
          })
          .limit(10)
          .lean(),

        Invoice.find({
          restaurant:
            id,
        })
          .sort({
            createdAt: -1,
          })
          .limit(10)
          .lean(),

        Certificate.find({
          restaurant:
            id,
        })
          .sort({
            createdAt: -1,
          })
          .limit(10)
          .lean(),
      ]);

      return res.json({
        success: true,

        data: {
          restaurant,

          recentAudits,

          recentAssignments,

          recentInvoices,

          recentCertificates,
        },
      });
    } catch (error) {
      console.error(
        "Restaurant dashboard error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch restaurant dashboard.",
      });
    }
  };

/* ============================================================
   SEARCH RESTAURANTS
============================================================ */

export const searchRestaurants =
  async (req, res) => {
    try {
      const {
        q = "",
        limit = 10,
      } = req.query;

      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      if (
        !q ||
        !String(q).trim()
      ) {
        return res.json({
          success: true,
          data: [],
        });
      }

      const searchValue =
        String(q).trim();

      const query = {
        isDeleted: {
          $ne: true,
        },

        $or: [
          {
            restaurantName: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            name: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            restaurantNumber: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            ownerName: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            email: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            phone: {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            "address.city": {
              $regex:
                searchValue,
              $options: "i",
            },
          },

          {
            "address.state": {
              $regex:
                searchValue,
              $options: "i",
            },
          },
        ],
      };

      if (
        role === "auditor"
      ) {
        const restaurantIds =
          await getAuditorRestaurantIds(
            userId
          );

        query._id = {
          $in:
            restaurantIds,
        };
      }

      const safeLimit =
        Math.min(
          Math.max(
            Number(limit) ||
            10,
            1
          ),
          50
        );

      const restaurants =
        await Restaurant.find(
          query
        )
          .select(
            [
              "restaurantNumber",
              "restaurantName",
              "name",
              "ownerName",
              "email",
              "phone",
              "restaurantType",
              "cuisineType",
              "status",
              "auditStatus",
              "assignedAuditor",
              "assignedAuditorName",
              "assignedAuditorEmail",
              "address",
            ].join(" ")
          )
          .sort({
            restaurantName:
              1,
          })
          .limit(
            safeLimit
          )
          .lean();

      return res.json({
        success: true,

        data:
          restaurants,
      });
    } catch (error) {
      console.error(
        "Search restaurants error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to search restaurants.",
      });
    }
  };

/* ============================================================
   RESTAURANT COUNT
============================================================ */

export const getRestaurantCount =
  async (req, res) => {
    try {
      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      const query = {
        isDeleted: {
          $ne: true,
        },
      };

      if (
        role === "auditor"
      ) {
        const restaurantIds =
          await getAuditorRestaurantIds(
            userId
          );

        query._id = {
          $in:
            restaurantIds,
        };
      }

      const [
        total,
        active,
        inactive,
        prospect,
        auditPending,
        auditInProgress,
        certified,
        assigned,
      ] = await Promise.all([
        Restaurant.countDocuments(
          query
        ),

        Restaurant.countDocuments({
          ...query,
          status:
            "active",
        }),

        Restaurant.countDocuments({
          ...query,
          status:
            "inactive",
        }),

        Restaurant.countDocuments({
          ...query,
          status:
            "prospect",
        }),

        Restaurant.countDocuments({
          ...query,
          auditStatus:
            "pending",
        }),

        Restaurant.countDocuments({
          ...query,
          auditStatus:
            "in_progress",
        }),

        Restaurant.countDocuments({
          ...query,
          status:
            "certified",
        }),

        Restaurant.countDocuments({
          ...query,

          assignedAuditor: {
            $ne: null,
          },
        }),
      ]);

      return res.json({
        success: true,

        data: {
          total,

          active,

          inactive,

          prospect,

          auditPending,

          auditInProgress,

          certified,

          assigned,
        },
      });
    } catch (error) {
      console.error(
        "Restaurant count error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch restaurant count.",
      });
    }
  };

/* ============================================================
   EXPORT DEFAULT
============================================================ */

export default {
  createRestaurant,

  getRestaurants,

  getRestaurantById,

  updateRestaurant,

  deleteRestaurant,

  restoreRestaurant,

  assignAuditor,

  removeAuditor,

  getRestaurantAudits,

  getRestaurantStats,

  getRestaurantDashboard,

  searchRestaurants,

  getRestaurantCount,
};






































// /**
//  * ============================================================
//  * BizzCheck - Restaurant Controller
//  * ============================================================
//  */

// import mongoose from "mongoose";

// import Restaurant from "../models/Restaurant.js";
// import User from "../models/User.js";
// import Audit from "../models/Audit.js";
// import AuditAssignment from "../models/AuditAssignment.js";
// import Invoice from "../models/Invoice.js";
// import Certificate from "../models/Certificate.js";
// import Notification from "../models/Notification.js";
// import ActivityLog from "../models/ActivityLog.js";

// /* ============================================================
//    HELPERS
// ============================================================ */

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

// const getUserRole = (req) => {
//   const user = getAuthUser(req);

//   return String(
//     user?.role ||
//     user?.userRole ||
//     ""
//   )
//     .trim()
//     .toLowerCase();
// };

// const getUserName = (user) => {
//   if (!user) {
//     return "System";
//   }

//   const fullName =
//     `${user.firstName || ""} ${user.lastName || ""
//       }`.trim();

//   return (
//     user.name ||
//     user.fullName ||
//     fullName ||
//     user.email ||
//     "User"
//   );
// };

// const validObjectId = (id) => {
//   return (
//     !!id &&
//     mongoose.Types.ObjectId.isValid(id)
//   );
// };

// const isAdminRole = (role) => {
//   return (
//     role === "admin" ||
//     role === "superadmin"
//   );
// };

// const isSuperadmin = (role) => {
//   return role === "superadmin";
// };

// const parseMaybeJSON = (
//   value,
//   fallback = null
// ) => {
//   if (
//     value === undefined ||
//     value === null ||
//     value === ""
//   ) {
//     return fallback;
//   }

//   if (
//     typeof value === "object"
//   ) {
//     return value;
//   }

//   if (
//     typeof value !== "string"
//   ) {
//     return value;
//   }

//   try {
//     return JSON.parse(value);
//   } catch {
//     return value;
//   }
// };

// const parseArray = (value) => {
//   if (
//     value === undefined ||
//     value === null ||
//     value === ""
//   ) {
//     return [];
//   }

//   const parsed =
//     parseMaybeJSON(value, []);

//   if (Array.isArray(parsed)) {
//     return parsed;
//   }

//   if (
//     typeof parsed === "string"
//   ) {
//     return parsed
//       .split(",")
//       .map((item) =>
//         String(item).trim()
//       )
//       .filter(Boolean);
//   }

//   return [];
// };

// const toNumber = (
//   value,
//   fallback = 0
// ) => {
//   if (
//     value === undefined ||
//     value === null ||
//     value === ""
//   ) {
//     return fallback;
//   }

//   const number = Number(value);

//   return Number.isFinite(number)
//     ? number
//     : fallback;
// };

// const toBoolean = (
//   value,
//   fallback = false
// ) => {
//   if (
//     value === undefined ||
//     value === null ||
//     value === ""
//   ) {
//     return fallback;
//   }

//   if (
//     typeof value === "boolean"
//   ) {
//     return value;
//   }

//   if (
//     String(value).toLowerCase() ===
//     "true"
//   ) {
//     return true;
//   }

//   if (
//     String(value).toLowerCase() ===
//     "false"
//   ) {
//     return false;
//   }

//   return Boolean(value);
// };

// const normalizeEmail = (email) => {
//   return String(email || "")
//     .trim()
//     .toLowerCase();
// };

// const restaurantDisplayName = (
//   restaurant
// ) => {
//   return (
//     restaurant?.restaurantName ||
//     restaurant?.name ||
//     "Restaurant"
//   );
// };

// /* ============================================================
//    RESTAURANT NUMBER
// ============================================================ */

// const generateRestaurantNumber =
//   async () => {
//     const year =
//       new Date().getFullYear();

//     const prefix =
//       `RES-${year}-`;

//     const latest =
//       await Restaurant.findOne({
//         restaurantNumber: {
//           $regex:
//             `^${prefix}\\d+$`,
//         },
//       })
//         .sort({
//           restaurantNumber: -1,
//         })
//         .select(
//           "restaurantNumber"
//         )
//         .lean();

//     let nextNumber = 1;

//     if (
//       latest?.restaurantNumber
//     ) {
//       const match =
//         latest.restaurantNumber.match(
//           /(\d+)$/
//         );

//       if (match) {
//         nextNumber =
//           Number(match[1]) + 1;
//       }
//     }

//     return (
//       prefix +
//       String(nextNumber).padStart(
//         5,
//         "0"
//       )
//     );
//   };

// /* ============================================================
//    SLUG
// ============================================================ */

// const generateSlug = (
//   name
// ) => {
//   return (
//     String(name || "")
//       .toLowerCase()
//       .trim()
//       .replace(
//         /[^a-z0-9]+/g,
//         "-"
//       )
//       .replace(
//         /^-+|-+$/g,
//         ""
//       ) ||
//     `restaurant-${Date.now()}`
//   );
// };

// const createUniqueSlug =
//   async (
//     name,
//     excludeId = null
//   ) => {
//     const baseSlug =
//       generateSlug(name);

//     let slug = baseSlug;
//     let counter = 1;

//     while (true) {
//       const query = {
//         slug,
//       };

//       if (
//         excludeId &&
//         validObjectId(excludeId)
//       ) {
//         query._id = {
//           $ne: excludeId,
//         };
//       }

//       const exists =
//         await Restaurant.exists(
//           query
//         );

//       if (!exists) {
//         return slug;
//       }

//       counter += 1;

//       slug =
//         `${baseSlug}-${counter}`;
//     }
//   };

// /* ============================================================
//    ACTIVITY LOG
// ============================================================ */

// const createActivityLog =
//   async ({
//     req,
//     action,
//     description,
//     targetId = null,
//     targetName = "",
//     status = "success",
//     metadata = {},
//   }) => {
//     try {
//       const user =
//         getAuthUser(req);

//       const role =
//         getUserRole(req);

//       const safeRole = [
//         "superadmin",
//         "admin",
//         "auditor",
//       ].includes(role)
//         ? role
//         : "admin";

//       const data = {
//         user:
//           user?._id ||
//           user?.id ||
//           null,

//         userName:
//           getUserName(user),

//         userEmail:
//           user?.email || "",

//         userRole:
//           safeRole,

//         action,

//         category:
//           "restaurant",

//         description,

//         targetType:
//           "Restaurant",

//         targetId,

//         targetName,

//         metadata,

//         ipAddress:
//           req.ip ||
//           req.headers?.[
//           "x-forwarded-for"
//           ] ||
//           "",

//         userAgent:
//           req.headers?.[
//           "user-agent"
//           ] ||
//           "",

//         method:
//           [
//             "GET",
//             "POST",
//             "PUT",
//             "PATCH",
//             "DELETE",
//           ].includes(req.method)
//             ? req.method
//             : "OTHER",

//         endpoint:
//           req.originalUrl ||
//           req.url ||
//           "",

//         status,
//       };

//       if (
//         !data.user ||
//         !validObjectId(data.user)
//       ) {
//         delete data.user;
//       }

//       await ActivityLog.create(
//         data
//       );
//     } catch (error) {
//       console.error(
//         "Restaurant activity log error:",
//         error
//       );
//     }
//   };

// /* ============================================================
//    NOTIFICATION
// ============================================================ */

// const createNotification =
//   async ({
//     recipient,
//     type = "system",
//     category = "restaurant",
//     priority = "normal",
//     title,
//     message,
//     actionUrl = "",
//     actionLabel = "",
//     relatedType = "Restaurant",
//     relatedId = null,
//     relatedName = "",
//     createdBy = null,
//   }) => {
//     try {
//       if (
//         !recipient ||
//         !validObjectId(recipient)
//       ) {
//         return null;
//       }

//       const recipientUser =
//         await User.findOne({
//           _id: recipient,
//           isDeleted: {
//             $ne: true,
//           },
//         })
//           .select(
//             "firstName lastName email role"
//           )
//           .lean();

//       if (!recipientUser) {
//         return null;
//       }

//       if (
//         ![
//           "superadmin",
//           "admin",
//           "auditor",
//         ].includes(
//           recipientUser.role
//         )
//       ) {
//         return null;
//       }

//       const notificationNumber =
//         `NOT-${Date.now()}-${Math.floor(
//           Math.random() * 100000
//         )}`;

//       const notificationData = {
//         notificationNumber,

//         recipient:
//           recipientUser._id,

//         recipientName:
//           getUserName(
//             recipientUser
//           ),

//         recipientRole:
//           recipientUser.role,

//         type,

//         category,

//         priority,

//         title,

//         message,

//         actionUrl,

//         actionLabel,

//         relatedType,

//         relatedId:
//           validObjectId(
//             relatedId
//           )
//             ? relatedId
//             : null,

//         relatedName,

//         delivery: {
//           inApp: true,
//           email: false,
//           emailSent: false,
//         },
//       };

//       if (
//         createdBy &&
//         validObjectId(createdBy)
//       ) {
//         notificationData.createdBy =
//           createdBy;
//       }

//       return await Notification.create(
//         notificationData
//       );
//     } catch (error) {
//       console.error(
//         "Restaurant notification error:",
//         error
//       );

//       return null;
//     }
//   };

// /* ============================================================
//    POPULATE
// ============================================================ */

// const populateRestaurant =
//   (query) => {
//     return query
//       .populate(
//         "createdBy",
//         "firstName lastName email role"
//       )
//       .populate(
//         "updatedBy",
//         "firstName lastName email role"
//       )
//       .populate(
//         "assignedAuditor",
//         "firstName lastName email auditorId role status"
//       )
//       .populate(
//         "assignedBy",
//         "firstName lastName email role"
//       );
//   };

// /* ============================================================
//    ADDRESS
// ============================================================ */

// const buildAddress =
//   (body = {}) => {
//     const incomingAddress =
//       parseMaybeJSON(
//         body.address,
//         null
//       );

//     if (
//       incomingAddress &&
//       typeof incomingAddress ===
//       "object" &&
//       !Array.isArray(
//         incomingAddress
//       )
//     ) {
//       const address = {
//         ...incomingAddress,

//         line1:
//           incomingAddress.line1 ||
//           body.restaurantAddress ||
//           "",

//         line2:
//           incomingAddress.line2 ||
//           body.addressLine2 ||
//           "",

//         landmark:
//           incomingAddress.landmark ||
//           body.landmark ||
//           "",

//         area:
//           incomingAddress.area ||
//           body.area ||
//           "",

//         city:
//           incomingAddress.city ||
//           body.city ||
//           "",

//         state:
//           incomingAddress.state ||
//           body.state ||
//           "",

//         country:
//           incomingAddress.country ||
//           body.country ||
//           "India",

//         pincode:
//           incomingAddress.pincode ||
//           body.pincode ||
//           "",
//       };

//       return address;
//     }

//     const flatAddress =
//       body.restaurantAddress ||
//       body.address ||
//       "";

//     return {
//       line1:
//         typeof flatAddress ===
//           "string"
//           ? flatAddress
//           : "",

//       line2:
//         body.addressLine2 ||
//         "",

//       landmark:
//         body.landmark ||
//         "",

//       area:
//         body.area ||
//         "",

//       city:
//         body.city ||
//         "",

//       state:
//         body.state ||
//         "",

//       country:
//         body.country ||
//         "India",

//       pincode:
//         body.pincode ||
//         "",

//       fullAddress:
//         typeof flatAddress ===
//           "string"
//           ? flatAddress
//           : "",
//     };
//   };

// /* ============================================================
//    CONTACT PERSON
// ============================================================ */

// /* ============================================================
//    CONTACT PERSON
// ============================================================ */

// const buildContactPerson = (
//   body = {},
//   existing = {}
// ) => {
//   let incoming =
//     parseMaybeJSON(
//       body.contactPerson,
//       {}
//     );

//   if (
//     !incoming ||
//     typeof incoming !== "object" ||
//     Array.isArray(incoming)
//   ) {
//     incoming = {};
//   }

//   const email =
//     normalizeEmail(
//       body.contactPersonEmail ||
//       body.email ||
//       body.contactEmail ||
//       incoming.email ||
//       incoming.emailAddress ||
//       existing?.email ||
//       ""
//     );

//   const phone = String(
//     body.contactPhone ||
//     body.phone ||
//     incoming.phone ||
//     incoming.mobile ||
//     incoming.phoneNumber ||
//     existing?.phone ||
//     ""
//   ).trim();

//   const alternatePhone =
//     String(
//       body.contactAlternatePhone ||
//       body.alternatePhone ||
//       incoming.alternatePhone ||
//       incoming.alternatePhoneNumber ||
//       existing?.alternatePhone ||
//       ""
//     ).trim();

//   return {
//     name: String(
//       body.contactPersonName ||
//       body.ownerName ||
//       incoming.name ||
//       incoming.fullName ||
//       existing?.name ||
//       ""
//     ).trim(),

//     designation: String(
//       body.contactPersonDesignation ||
//       incoming.designation ||
//       incoming.position ||
//       existing?.designation ||
//       ""
//     ).trim(),

//     email,

//     phone,

//     alternatePhone,
//   };
// };

// /* ============================================================
//    REGISTRATIONS
// ============================================================ */

// const buildRegistrations =
//   (
//     body = {},
//     existing = {}
//   ) => {
//     const incoming =
//       parseMaybeJSON(
//         body.registrations,
//         {}
//       );

//     const source =
//       incoming &&
//         typeof incoming ===
//         "object" &&
//         !Array.isArray(incoming)
//         ? incoming
//         : {};

//     const buildRegistration =
//       (
//         value,
//         fallbackNumber = ""
//       ) => {
//         if (
//           value &&
//           typeof value ===
//           "object" &&
//           !Array.isArray(value)
//         ) {
//           return value;
//         }

//         return {
//           number:
//             value ||
//             fallbackNumber ||
//             "",
//         };
//       };

//     return {
//       fssai:
//         buildRegistration(
//           source.fssai ??
//           existing?.fssai,
//           body.fssai ||
//           body.licenseNumber ||
//           ""
//         ),

//       gst:
//         buildRegistration(
//           source.gst ??
//           existing?.gst,
//           body.gst ||
//           body.gstNumber ||
//           ""
//         ),

//       shopLicense:
//         buildRegistration(
//           source.shopLicense ??
//           existing?.shopLicense,
//           body.shopLicense || ""
//         ),

//       tradeLicense:
//         buildRegistration(
//           source.tradeLicense ??
//           existing?.tradeLicense,
//           body.tradeLicense || ""
//         ),

//       fireSafety:
//         buildRegistration(
//           source.fireSafety ??
//           existing?.fireSafety,
//           body.fireSafety || ""
//         ),

//       other:
//         Array.isArray(
//           source.other
//         )
//           ? source.other
//           : Array.isArray(
//             existing?.other
//           )
//             ? existing.other
//             : [],
//     };
//   };

// /* ============================================================
//    BUSINESS
// ============================================================ */

// const buildBusiness = (
//   body = {},
//   existing = {}
// ) => {
//   const incoming = parseMaybeJSON(
//     body.business,
//     {}
//   );

//   const source =
//     incoming &&
//     typeof incoming === "object" &&
//     !Array.isArray(incoming)
//       ? incoming
//       : {};

//   const operatingHours = parseMaybeJSON(
//     body.operatingHours,
//     source.operatingHours ||
//       existing?.operatingHours ||
//       {}
//   );

//   // ============================================================
//   // ESTABLISHED / OPERATING YEAR
//   // ============================================================

//   const establishedYearValue =
//     body.establishedYear ??
//     body.operatingSince ??
//     body.restaurantOperatingSince ??
//     body.cloudOperatingSince ??
//     body.cafeOperatingSince ??
//     body.hotelOperatingSince ??
//     body.manufacturingOperatingSince ??
//     source.establishedYear ??
//     existing?.establishedYear;

//   // ============================================================
//   // BRANCHES / OUTLETS
//   // ============================================================

//   const numberOfBranchesValue =
//     body.numberOfBranches ??
//     body.restaurantOutlets ??
//     body.cafeOutlets ??
//     body.numberOfLocations ??
//     source.numberOfBranches ??
//     existing?.numberOfBranches;

//   // ============================================================
//   // SEATING CAPACITY
//   // ============================================================

//   const seatingCapacityValue =
//     body.seatingCapacity ??
//     body.restaurantSeating ??
//     body.cafeSeating ??
//     source.seatingCapacity ??
//     existing?.seatingCapacity;

//   // ============================================================
//   // EMPLOYEE COUNT
//   // ============================================================

//   const employeeCountValue =
//     body.employeeCount ??
//     body.restaurantEmployees ??
//     body.cloudEmployees ??
//     body.cafeEmployees ??
//     body.hotelEmployees ??
//     body.manufacturingEmployees ??
//     source.employeeCount ??
//     existing?.employeeCount;

//   // ============================================================
//   // RETURN BUSINESS DATA
//   // ============================================================

//   return {
//     establishedYear:
//       establishedYearValue !== undefined &&
//       establishedYearValue !== null &&
//       establishedYearValue !== ""
//         ? toNumber(
//             establishedYearValue,
//             undefined
//           )
//         : undefined,

//     numberOfBranches:
//       numberOfBranchesValue !== undefined &&
//       numberOfBranchesValue !== null &&
//       numberOfBranchesValue !== ""
//         ? toNumber(
//             numberOfBranchesValue,
//             1
//           )
//         : 1,

//     seatingCapacity:
//       seatingCapacityValue !== undefined &&
//       seatingCapacityValue !== null &&
//       seatingCapacityValue !== ""
//         ? toNumber(
//             seatingCapacityValue,
//             undefined
//           )
//         : undefined,

//     employeeCount:
//       employeeCountValue !== undefined &&
//       employeeCountValue !== null &&
//       employeeCountValue !== ""
//         ? toNumber(
//             employeeCountValue,
//             undefined
//           )
//         : undefined,

//     operatingHours,
//   };
// };
// /* ============================================================
//    BUSINESS DETAILS
// ============================================================ */

// const buildBusinessDetails =
//   (
//     body = {},
//     existing = {}
//   ) => {
//     const incoming =
//       parseMaybeJSON(
//         body.businessDetails,
//         {}
//       );

//     const source =
//       incoming &&
//         typeof incoming ===
//         "object" &&
//         !Array.isArray(incoming)
//         ? incoming
//         : {};

//     return {
//       restaurant:
//         parseMaybeJSON(
//           body.restaurantDetails ??
//           body.restaurantBusinessDetails ??
//           source.restaurant ??
//           existing?.restaurant,
//           existing?.restaurant || {}
//         ),

//       cloudKitchen:
//         parseMaybeJSON(
//           body.cloudKitchenDetails ??
//           source.cloudKitchen ??
//           existing?.cloudKitchen,
//           existing?.cloudKitchen || {}
//         ),

//       cafe:
//         parseMaybeJSON(
//           body.cafeDetails ??
//           source.cafe ??
//           existing?.cafe,
//           existing?.cafe || {}
//         ),

//       hotel:
//         parseMaybeJSON(
//           body.hotelDetails ??
//           source.hotel ??
//           existing?.hotel,
//           existing?.hotel || {}
//         ),
//     };
//   };

// /* ============================================================
//    AUDIT REQUIREMENTS
// ============================================================ */

// const buildAuditRequirements =
//   (
//     body = {},
//     existing = {}
//   ) => {
//     const incoming =
//       parseMaybeJSON(
//         body.auditRequirements,
//         {}
//       );

//     const source =
//       incoming &&
//         typeof incoming ===
//         "object" &&
//         !Array.isArray(incoming)
//         ? incoming
//         : {};

//     return {
//       requireAuditReport:
//         toBoolean(
//           body.requireAuditReport ??
//           source.requireAuditReport ??
//           existing?.requireAuditReport,
//           true
//         ),

//       requireCapa:
//         toBoolean(
//           body.requireCapa ??
//           source.requireCapa ??
//           existing?.requireCapa,
//           false
//         ),

//       preferredAuditDate:
//         body.preferredAuditDate ??
//         source.preferredAuditDate ??
//         existing?.preferredAuditDate ??
//         null,

//       preferredTime:
//         body.preferredTime ??
//         source.preferredTime ??
//         existing?.preferredTime ??
//         "",

//       numberOfLocations:
//         toNumber(
//           body.numberOfLocations ??
//           source.numberOfLocations ??
//           existing?.numberOfLocations,
//           1
//         ),

//       locationsSimilar:
//         toBoolean(
//           body.locationsSimilar ??
//           source.locationsSimilar ??
//           existing?.locationsSimilar,
//           false
//         ),
//     };
//   };

// /* ============================================================
//    AUDIT REQUEST
// ============================================================ */

// const buildAuditRequest =
//   (
//     body = {},
//     existing = {}
//   ) => {
//     const incoming =
//       parseMaybeJSON(
//         body.auditRequest,
//         {}
//       );

//     const source =
//       incoming &&
//         typeof incoming ===
//         "object" &&
//         !Array.isArray(incoming)
//         ? incoming
//         : {};

//     const services =
//       parseArray(
//         body.requestedServices ??
//         body.services ??
//         source.services ??
//         existing?.services
//       );

//     const status =
//       body.auditRequestStatus ??
//       source.status ??
//       existing?.status ??
//       "converted";

//     const priority =
//       body.auditRequestPriority ??
//       source.priority ??
//       existing?.priority ??
//       "normal";

//     const sourceValue =
//       body.auditRequestSource ??
//       source.source ??
//       existing?.source ??
//       body.source ??
//       "admin";

//     const validStatuses = [
//       "new",
//       "reviewing",
//       "contacted",
//       "quoted",
//       "scheduled",
//       "converted",
//       "rejected",
//       "cancelled",
//     ];

//     const validPriorities = [
//       "low",
//       "normal",
//       "high",
//       "urgent",
//     ];

//     const validSources = [
//       "website",
//       "referral",
//       "social_media",
//       "advertisement",
//       "direct",
//       "admin",
//       "other",
//       "manufacturing",
//     ];

//     return {
//       requestNumber:
//         body.requestNumber ??
//         source.requestNumber ??
//         existing?.requestNumber ??
//         "",

//       status:
//         validStatuses.includes(
//           status
//         )
//           ? status
//           : "converted",

//       priority:
//         validPriorities.includes(
//           priority
//         )
//           ? priority
//           : "normal",

//       source:
//         validSources.includes(
//           sourceValue
//         )
//           ? sourceValue
//           : "admin",

//       services,

//       hearAboutUs:
//         body.hearAboutUs ??
//         source.hearAboutUs ??
//         existing?.hearAboutUs ??
//         "",

//       hearAboutOther:
//         body.hearAboutOther ??
//         source.hearAboutOther ??
//         existing?.hearAboutOther ??
//         "",

//       finalConfirmation:
//         toBoolean(
//           body.finalConfirmation ??
//           source.finalConfirmation ??
//           existing?.finalConfirmation,
//           true
//         ),

//       allowContact:
//         toBoolean(
//           body.allowContact ??
//           source.allowContact ??
//           existing?.allowContact,
//           true
//         ),

//       requestedAt:
//         existing?.requestedAt ||
//         source.requestedAt ||
//         new Date(),

//       convertedAt:
//         source.convertedAt ??
//         existing?.convertedAt ??
//         null,

//       internalNotes:
//         body.auditInternalNotes ??
//         source.internalNotes ??
//         existing?.internalNotes ??
//         "",

//       adminNotes:
//         body.adminNotes ??
//         source.adminNotes ??
//         existing?.adminNotes ??
//         "",
//     };
//   };

// /* ============================================================
//    UPLOADED DOCUMENTS
// ============================================================ */

// const buildUploadedDocuments =
//   (
//     req,
//     body = {},
//     existing = []
//   ) => {
//     const bodyDocuments =
//       parseArray(
//         body.uploadedDocuments
//       );

//     const files =
//       Array.isArray(req.files)
//         ? req.files
//         : req.files
//           ? Object.values(
//             req.files
//           ).flat()
//           : [];

//     const fileDocuments =
//       files.map(
//         (file) => ({
//           originalFileName:
//             file.originalname ||
//             file.filename ||
//             "",

//           fileName:
//             file.filename ||
//             "",

//           fileUrl:
//             file.path ||
//             "",

//           mimeType:
//             file.mimetype ||
//             "",

//           fileSize:
//             file.size || 0,

//           documentType:
//             "",

//           uploadedAt:
//             new Date(),
//         })
//       );

//     const existingDocuments =
//       Array.isArray(existing)
//         ? existing
//         : [];

//     return [
//       ...existingDocuments,
//       ...bodyDocuments.filter(
//         (item) =>
//           item &&
//           typeof item ===
//           "object"
//       ),
//       ...fileDocuments,
//     ];
//   };

// /* ============================================================
//    IMAGE / LOGO NORMALIZATION
// ============================================================ */

// const normalizeLogo = (
//   value,
//   existing = null
// ) => {
//   const parsed =
//     parseMaybeJSON(
//       value,
//       null
//     );

//   if (
//     parsed &&
//     typeof parsed ===
//     "object" &&
//     !Array.isArray(parsed)
//   ) {
//     return parsed;
//   }

//   if (
//     typeof parsed ===
//     "string" &&
//     parsed.trim()
//   ) {
//     return {
//       url: parsed.trim(),
//     };
//   }

//   return existing || undefined;
// };

// const normalizeImages = (
//   value,
//   existing = []
// ) => {
//   if (
//     value === undefined
//   ) {
//     return existing;
//   }

//   const parsed =
//     parseArray(value);

//   return parsed
//     .map((item) => {
//       if (
//         typeof item ===
//         "object" &&
//         item !== null
//       ) {
//         return item;
//       }

//       if (
//         typeof item ===
//         "string" &&
//         item.trim()
//       ) {
//         return {
//           url: item.trim(),
//         };
//       }

//       return null;
//     })
//     .filter(Boolean);
// };

// /* ============================================================
//    AUDITOR RESTAURANT ACCESS
// ============================================================ */

// const getAuditorRestaurantIds =
//   async (userId) => {
//     if (
//       !userId ||
//       !validObjectId(userId)
//     ) {
//       return [];
//     }

//     const [
//       restaurants,
//       assignments,
//       audits,
//     ] = await Promise.all([
//       Restaurant.find({
//         assignedAuditor:
//           userId,
//         isDeleted: {
//           $ne: true,
//         },
//       })
//         .select("_id")
//         .lean(),

//       AuditAssignment.find({
//         auditor:
//           userId,
//         status: {
//           $nin: [
//             "cancelled",
//             "expired",
//           ],
//         },
//       })
//         .select(
//           "restaurant"
//         )
//         .lean(),

//       Audit.find({
//         auditor:
//           userId,
//         restaurant: {
//           $ne: null,
//         },
//         status: {
//           $nin: [
//             "cancelled",
//           ],
//         },
//       })
//         .select(
//           "restaurant"
//         )
//         .lean(),
//     ]);

//     const ids =
//       new Map();

//     restaurants.forEach(
//       (item) => {
//         if (item._id) {
//           ids.set(
//             String(item._id),
//             item._id
//           );
//         }
//       }
//     );

//     assignments.forEach(
//       (item) => {
//         if (item.restaurant) {
//           ids.set(
//             String(item.restaurant),
//             item.restaurant
//           );
//         }
//       }
//     );

//     audits.forEach(
//       (item) => {
//         if (item.restaurant) {
//           ids.set(
//             String(item.restaurant),
//             item.restaurant
//           );
//         }
//       }
//     );

//     return [
//       ...ids.values(),
//     ];
//   };

// const auditorCanAccessRestaurant =
//   async (
//     restaurantId,
//     userId
//   ) => {
//     if (
//       !restaurantId ||
//       !userId
//     ) {
//       return false;
//     }

//     const assignedDirectly =
//       await Restaurant.exists({
//         _id:
//           restaurantId,

//         assignedAuditor:
//           userId,

//         isDeleted: {
//           $ne: true,
//         },
//       });

//     if (assignedDirectly) {
//       return true;
//     }

//     const assignment =
//       await AuditAssignment.exists({
//         restaurant:
//           restaurantId,

//         auditor:
//           userId,

//         status: {
//           $nin: [
//             "cancelled",
//             "expired",
//           ],
//         },
//       });

//     if (assignment) {
//       return true;
//     }

//     const audit =
//       await Audit.exists({
//         restaurant:
//           restaurantId,

//         auditor:
//           userId,

//         status: {
//           $nin: [
//             "cancelled",
//           ],
//         },
//       });

//     return Boolean(audit);
//   };

// /* ============================================================
//    CREATE RESTAURANT
// ============================================================ */

// /* ============================================================
//    CREATE RESTAURANT
// ============================================================ */

// export const createRestaurant = async (req, res) => {
//   try {
//     const user = getAuthUser(req);
//     const userId = getAuthUserId(req);
//     const role = getUserRole(req);

//     console.log(
//       "Create restaurant request by user:",
//       userId,
//       "role:",
//       role
//     );

//     /* ========================================================
//        AUTHORIZATION
//     ======================================================== */

//     if (!isAdminRole(role)) {
//       return res.status(403).json({
//         success: false,
//         message:
//           "Only administrators can create restaurants.",
//       });
//     }

//     if (!userId || !validObjectId(userId)) {
//       return res.status(401).json({
//         success: false,
//         message:
//           "Authenticated user not found.",
//       });
//     }

//     /* ========================================================
//        REQUEST BODY
//     ======================================================== */

//     const body = req.body || {};

//     console.log(
//       "Restaurant request body:",
//       body
//     );

//     /* ========================================================
//        RESTAURANT NAME
//     ======================================================== */

//     const finalName = String(
//       body.restaurantName ||
//       body.name ||
//       body.businessName ||
//       body.kitchenName ||
//       ""
//     ).trim();

//     console.log(
//       "Creating restaurant with name:",
//       finalName
//     );

//     if (!finalName) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Restaurant name is required.",
//       });
//     }

//     /* ========================================================
//        CONTACT PERSON

//        Supports BOTH:

//        1. Flat FormData fields
//           contactPersonName
//           contactPersonEmail
//           contactPhone

//        2. JSON contactPerson object
//     ======================================================== */

//     let incomingContactPerson =
//       parseMaybeJSON(
//         body.contactPerson,
//         {}
//       );

//     if (
//       !incomingContactPerson ||
//       typeof incomingContactPerson !== "object" ||
//       Array.isArray(incomingContactPerson)
//     ) {
//       incomingContactPerson = {};
//     }

//     /* ========================================================
//        EMAIL

//        IMPORTANT:
//        Email is NOT required by the Restaurant model.

//        We accept every common frontend format.
//        If no email is supplied, save an empty string.
//     ======================================================== */

//     const email = normalizeEmail(
//       body.email ||
//       body.contactEmail ||
//       body.contactPersonEmail ||
//       incomingContactPerson.email ||
//       incomingContactPerson.emailAddress ||
//       ""
//     );

//     /* ========================================================
//        PHONE
//     ======================================================== */

//     const phone = String(
//       body.phone ||
//       body.contactPhone ||
//       incomingContactPerson.phone ||
//       incomingContactPerson.mobile ||
//       incomingContactPerson.phoneNumber ||
//       ""
//     ).trim();

//     const alternatePhone = String(
//       body.alternatePhone ||
//       body.contactAlternatePhone ||
//       incomingContactPerson.alternatePhone ||
//       incomingContactPerson.alternatePhoneNumber ||
//       ""
//     ).trim();

//     /* ========================================================
//        CONTACT PERSON
//     ======================================================== */

//     const contactPerson = {
//       name: String(
//         body.contactPersonName ||
//         body.ownerName ||
//         incomingContactPerson.name ||
//         incomingContactPerson.fullName ||
//         ""
//       ).trim(),

//       designation: String(
//         body.contactPersonDesignation ||
//         incomingContactPerson.designation ||
//         incomingContactPerson.position ||
//         ""
//       ).trim(),

//       email,

//       phone,

//       alternatePhone,
//     };

//     /* ========================================================
//        DUPLICATE EMAIL CHECK

//        Only perform this check when an email actually exists.
//     ======================================================== */

//     if (email) {
//       const existingByEmail =
//         await Restaurant.findOne({
//           email,
//           isDeleted: {
//             $ne: true,
//           },
//         }).lean();

//       if (existingByEmail) {
//         return res.status(409).json({
//           success: false,
//           message:
//             "A restaurant with this email already exists.",
//           data: {
//             id: existingByEmail._id,
//             restaurantNumber:
//               existingByEmail.restaurantNumber,
//           },
//         });
//       }
//     }

//     /* ========================================================
//        RESTAURANT NUMBER
//     ======================================================== */

//     const restaurantNumber =
//       await generateRestaurantNumber();

//     /* ========================================================
//        SLUG
//     ======================================================== */

//     const slug =
//       await createUniqueSlug(
//         finalName
//       );

//     /* ========================================================
//        ADDRESS
//     ======================================================== */

//     const address =
//       buildAddress(body);

//     /* ========================================================
//        RESTAURANT TYPE
//     ======================================================== */

//     const rawRestaurantType =
//       body.businessType ||
//       body.restaurantType ||
//       "restaurant";

//     const restaurantTypeAliases = {
//       "cloud-kitchen":
//         "cloud_kitchen",

//       "cloud kitchen":
//         "cloud_kitchen",

//       "fast-food":
//         "fast_food",

//       "fast food":
//         "fast_food",

//       "sweet-shop":
//         "sweet_shop",

//       "sweet shop":
//         "sweet_shop",

//       "food-truck":
//         "food_truck",

//       "food truck":
//         "food_truck",
//     };

//     const normalizedRestaurantType =
//       String(rawRestaurantType)
//         .trim()
//         .toLowerCase();

//     const restaurantType =
//       restaurantTypeAliases[
//       normalizedRestaurantType
//       ] ||
//       normalizedRestaurantType;

//     const allowedRestaurantTypes = [
//       "restaurant",
//       "cafe",
//       "bakery",
//       "cloud_kitchen",
//       "food_truck",
//       "hotel",
//       "catering",
//       "canteen",
//       "bar",
//       "fast_food",
//       "sweet_shop",
//       "takeaway",
//       "other",
//       "manufacturing",
//     ];

//     if (
//       !allowedRestaurantTypes.includes(
//         restaurantType
//       )
//     ) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Invalid restaurant type.",
//         received:
//           rawRestaurantType,
//         allowed:
//           allowedRestaurantTypes,
//       });
//     }

//     /* ========================================================
//        BUSINESS
//     ======================================================== */

//     const business =
//       buildBusiness(body);

//     /* ========================================================
//        BUSINESS DETAILS
//     ======================================================== */

//     const businessDetails =
//       buildBusinessDetails(body);

//     /* ========================================================
//        REGISTRATIONS
//     ======================================================== */

//     const registrations =
//       buildRegistrations(body);

//     /* ========================================================
//        AUDIT REQUIREMENTS
//     ======================================================== */

//     const auditRequirements =
//       buildAuditRequirements(body);

//     /* ========================================================
//        AUDIT REQUEST
//     ======================================================== */

//     const auditRequest =
//       buildAuditRequest(body);

//     /* ========================================================
//        SERVICES
//     ======================================================== */

//     const requestedServices =
//       parseArray(
//         body.requestedServices ??
//         body.services ??
//         auditRequest.services
//       );

//     /* ========================================================
//        PRICING
//     ======================================================== */

//     const estimatedAuditAmount =
//       toNumber(
//         body.estimatedAuditAmount ??
//         body.estimatedTotal ??
//         body.totalAmount ??
//         body.auditAmount,
//         0
//       );

//     /* ========================================================
//        DOCUMENTS
//     ======================================================== */

//     const uploadedDocuments =
//       buildUploadedDocuments(
//         req,
//         body
//       );

//     const documentTypes =
//       parseArray(
//         body.documentTypes
//       );

//     /* ========================================================
//        NORMALIZE STATUS VALUES

//        Prevent invalid frontend values from reaching
//        Mongoose enum validation.
//     ======================================================== */

//     const allowedStatuses = [
//       "prospect",
//       "active",
//       "audit_pending",
//       "audit_in_progress",
//       "certified",
//       "inactive",
//       "suspended",
//       "blacklisted",
//     ];

//     const allowedAuditStatuses = [
//       "not_started",
//       "pending",
//       "assigned",
//       "in_progress",
//       "submitted",
//       "under_review",
//       "approved",
//       "completed",
//     ];

//     const allowedPriorities = [
//       "low",
//       "normal",
//       "high",
//       "urgent",
//     ];

//     const allowedSources = [
//       "website",
//       "referral",
//       "social_media",
//       "advertisement",
//       "direct",
//       "admin",
//       "other",
//       "manufacturing",
//     ];

//     const status =
//       allowedStatuses.includes(
//         String(body.status || "").trim()
//       )
//         ? String(body.status).trim()
//         : "prospect";

//     const auditStatus =
//       allowedAuditStatuses.includes(
//         String(body.auditStatus || "").trim()
//       )
//         ? String(body.auditStatus).trim()
//         : "pending";

//     const priority =
//       allowedPriorities.includes(
//         String(
//           body.priority ||
//           auditRequest.priority ||
//           ""
//         ).trim()
//       )
//         ? String(
//           body.priority ||
//           auditRequest.priority
//         ).trim()
//         : "normal";

//     const source =
//       allowedSources.includes(
//         String(
//           body.source ||
//           auditRequest.source ||
//           ""
//         ).trim()
//       )
//         ? String(
//           body.source ||
//           auditRequest.source
//         ).trim()
//         : "admin";

//     /* ========================================================
//        RESTAURANT DATA
//     ======================================================== */

//     const restaurantData = {
//       restaurantNumber,

//       name: finalName,

//       restaurantName: finalName,

//       legalName: String(
//         body.legalName || ""
//       ).trim(),

//       slug,

//       restaurantType,

//       cuisine:
//         parseArray(body.cuisine),

//       cuisineType: String(
//         body.cuisineType || ""
//       ).trim(),

//       foodCategory:
//         parseArray(
//           body.foodCategory
//         ),

//       description: String(
//         body.description ||
//         body.additionalInformation ||
//         ""
//       ).trim(),

//       ownerName: String(
//         body.ownerName ||
//         body.contactPersonName ||
//         incomingContactPerson.name ||
//         ""
//       ).trim(),

//       restaurantAddress:
//         address.fullAddress ||
//         address.line1 ||
//         "",

//       contactPerson,

//       /*
//        * Email is now optional.
//        */
//       email,

//       phone,

//       alternatePhone,

//       website: String(
//         body.website || ""
//       ).trim(),

//       address,

//       business,

//       businessDetails,

//       registrations,

//       requestedServices,

//       otherService: String(
//         body.otherService ||
//         ""
//       ).trim(),

//       pricingAcknowledged:
//         toBoolean(
//           body.pricingAcknowledged,
//           false
//         ),

//       estimatedAuditAmount,

//       estimatedTotal:
//         estimatedAuditAmount,

//       currency: String(
//         body.currency ||
//         "INR"
//       )
//         .trim()
//         .toUpperCase(),

//       uploadedDocuments,

//       documentTypes,

//       auditRequirements,

//       auditRequest: {
//         ...auditRequest,

//         services:
//           requestedServices,

//         status:
//           auditRequest.status ||
//           "converted",

//         requestedAt:
//           auditRequest.requestedAt ||
//           new Date(),
//       },

//       status,

//       auditStatus,

//       priority,

//       clientPortalEnabled:
//         toBoolean(
//           body.clientPortalEnabled,
//           false
//         ),

//       notes: String(
//         body.notes || ""
//       ).trim(),

//       internalNotes: String(
//         body.internalNotes || ""
//       ).trim(),

//       source,

//       referralName: String(
//         body.referralName || ""
//       ).trim(),

//       isActive: true,

//       isDeleted: false,

//       deletedAt: null,

//       createdBy: userId,

//       createdByName:
//         getUserName(user),

//       createdByRole: role,

//       updatedBy: userId,

//       updatedByName:
//         getUserName(user),
//     };

//     /* ========================================================
//        LOGO
//     ======================================================== */

//     const logo =
//       normalizeLogo(
//         body.logo
//       );

//     if (logo) {
//       restaurantData.logo =
//         logo;
//     }

//     /* ========================================================
//        IMAGES
//     ======================================================== */

//     if (
//       body.images !==
//       undefined
//     ) {
//       restaurantData.images =
//         normalizeImages(
//           body.images
//         );
//     }

//     /* ========================================================
//        CLIENT USER
//     ======================================================== */

//     if (
//       body.clientUser &&
//       validObjectId(
//         body.clientUser
//       )
//     ) {
//       restaurantData.clientUser =
//         body.clientUser;
//     }

//     /* ========================================================
//        DEBUG LOG
//     ======================================================== */

//     console.log(
//       "Final restaurant data:",
//       JSON.stringify(
//         {
//           restaurantNumber:
//             restaurantData.restaurantNumber,

//           name:
//             restaurantData.name,

//           email:
//             restaurantData.email,

//           phone:
//             restaurantData.phone,

//           restaurantType:
//             restaurantData.restaurantType,

//           status:
//             restaurantData.status,

//           auditStatus:
//             restaurantData.auditStatus,

//           createdBy:
//             restaurantData.createdBy,

//           createdByRole:
//             restaurantData.createdByRole,
//         },
//         null,
//         2
//       )
//     );

//     /* ========================================================
//        MONGOOSE VALIDATION BEFORE CREATE

//        This gives us the exact validation error.
//     ======================================================== */

//     const restaurantDocument =
//       new Restaurant(
//         restaurantData
//       );

//     await restaurantDocument.validate();

//     /* ========================================================
//        SAVE
//     ======================================================== */

//     const restaurant =
//       await restaurantDocument.save();

//     /* ========================================================
//        ACTIVITY LOG
//     ======================================================== */

//     await createActivityLog({
//       req,

//       action:
//         "restaurant_created",

//       description:
//         `Restaurant ${restaurantDisplayName(
//           restaurant
//         )} was created.`,

//       targetId:
//         restaurant._id,

//       targetName:
//         restaurantDisplayName(
//           restaurant
//         ),

//       metadata: {
//         restaurantNumber:
//           restaurant.restaurantNumber,

//         email:
//           restaurant.email,

//         restaurantType:
//           restaurant.restaurantType,

//         requestedServices:
//           restaurant.requestedServices ||
//           [],

//         estimatedTotal:
//           restaurant.estimatedTotal ||
//           0,
//       },
//     });

//     /* ========================================================
//        SUCCESS
//     ======================================================== */

//     console.log(
//       "Restaurant created successfully:",
//       restaurant._id
//     );

//     return res.status(201).json({
//       success: true,

//       message:
//         "Restaurant created successfully.",

//       data: restaurant,
//     });
//   } catch (error) {
//     console.error(
//       "Create restaurant error:",
//       error
//     );

//     /* ========================================================
//        ACTIVITY LOG
//     ======================================================== */

//     await createActivityLog({
//       req,

//       action:
//         "restaurant_create_failed",

//       description:
//         "Failed to create restaurant.",

//       status:
//         "failed",

//       metadata: {
//         error:
//           error?.message ||
//           "Unknown error",

//         name:
//           error?.name ||
//           "Error",

//         code:
//           error?.code ||
//           null,
//       },
//     });

//     /* ========================================================
//        DUPLICATE KEY
//     ======================================================== */

//     if (
//       error?.code ===
//       11000
//     ) {
//       const duplicateFields =
//         Object.keys(
//           error.keyPattern ||
//           {}
//         );

//       return res.status(409).json({
//         success: false,

//         message:
//           "A restaurant with the same unique information already exists.",

//         duplicateFields,

//         error:
//           process.env.NODE_ENV ===
//             "development"
//             ? error.message
//             : undefined,
//       });
//     }

//     /* ========================================================
//        MONGOOSE VALIDATION
//     ======================================================== */

//     if (
//       error?.name ===
//       "ValidationError"
//     ) {
//       const errors =
//         Object.values(
//           error.errors ||
//           {}
//         ).map(
//           (item) => ({
//             field:
//               item.path,

//             message:
//               item.message,

//             value:
//               item.value,

//             kind:
//               item.kind,
//           })
//         );

//       console.error(
//         "Restaurant validation errors:",
//         errors
//       );

//       return res.status(400).json({
//         success: false,

//         message:
//           "Restaurant validation failed.",

//         errors,

//         error:
//           process.env.NODE_ENV ===
//             "development"
//             ? error.message
//             : undefined,
//       });
//     }

//     /* ========================================================
//        CAST ERROR
//     ======================================================== */

//     if (
//       error?.name ===
//       "CastError"
//     ) {
//       return res.status(400).json({
//         success: false,

//         message:
//           `Invalid value for ${error.path}.`,

//         field:
//           error.path,

//         value:
//           error.value,

//         error:
//           process.env.NODE_ENV ===
//             "development"
//             ? error.message
//             : undefined,
//       });
//     }

//     /* ========================================================
//        BAD REQUEST
//     ======================================================== */

//     if (
//       error?.statusCode >=
//       400 &&
//       error?.statusCode < 500
//     ) {
//       return res.status(
//         error.statusCode
//       ).json({
//         success: false,

//         message:
//           error.message ||
//           "Invalid restaurant request.",

//         error:
//           process.env.NODE_ENV ===
//             "development"
//             ? error.message
//             : undefined,
//       });
//     }

//     /* ========================================================
//        INTERNAL ERROR
//     ======================================================== */

//     return res.status(500).json({
//       success: false,

//       message:
//         "Unable to create restaurant.",

//       error:
//         process.env.NODE_ENV ===
//           "development"
//           ? error.message
//           : undefined,
//     });
//   }
// };

// /* ============================================================
//    GET RESTAURANTS
// ============================================================ */

// export const getRestaurants =
//   async (req, res) => {
//     try {
//       const role =
//         getUserRole(req);

//       const userId =
//         getAuthUserId(req);

//       const {
//         page = 1,
//         limit = 20,
//         search = "",
//         status,
//         auditStatus,
//         restaurantType,
//         cuisineType,
//         assignedAuditor,
//         isDeleted = "false",
//         sortBy = "createdAt",
//         sortOrder = "desc",
//       } = req.query;

//       const pageNumber =
//         Math.max(
//           Number(page) || 1,
//           1
//         );

//       const limitNumber =
//         Math.min(
//           Math.max(
//             Number(limit) || 20,
//             1
//           ),
//           100
//         );

//       const skip =
//         (pageNumber - 1) *
//         limitNumber;

//       const query = {};

//       if (
//         String(isDeleted) ===
//         "true"
//       ) {
//         query.isDeleted = true;
//       } else {
//         query.isDeleted = {
//           $ne: true,
//         };
//       }

//       if (
//         role === "auditor"
//       ) {
//         const restaurantIds =
//           await getAuditorRestaurantIds(
//             userId
//           );

//         query._id = {
//           $in:
//             restaurantIds,
//         };
//       }

//       if (
//         search &&
//         String(search).trim()
//       ) {
//         const searchValue =
//           String(search).trim();

//         query.$or = [
//           {
//             restaurantName: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             name: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             restaurantNumber: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             ownerName: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             email: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             phone: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             "address.city": {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             "address.state": {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             restaurantType: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             cuisineType: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },
//         ];
//       }

//       if (status) {
//         query.status =
//           status;
//       }

//       if (auditStatus) {
//         query.auditStatus =
//           auditStatus;
//       }

//       if (restaurantType) {
//         query.restaurantType =
//           restaurantType;
//       }

//       if (cuisineType) {
//         query.cuisineType =
//           cuisineType;
//       }

//       if (
//         assignedAuditor &&
//         validObjectId(
//           assignedAuditor
//         )
//       ) {
//         query.assignedAuditor =
//           assignedAuditor;
//       }

//       const allowedSortFields = [
//         "createdAt",
//         "updatedAt",
//         "restaurantName",
//         "name",
//         "restaurantNumber",
//         "status",
//         "auditStatus",
//         "priority",
//       ];

//       const safeSortBy =
//         allowedSortFields.includes(
//           sortBy
//         )
//           ? sortBy
//           : "createdAt";

//       const sort = {
//         [safeSortBy]:
//           String(
//             sortOrder
//           ).toLowerCase() ===
//             "asc"
//             ? 1
//             : -1,
//       };

//       const [
//         restaurants,
//         total,
//       ] = await Promise.all([
//         populateRestaurant(
//           Restaurant.find(query)
//             .sort(sort)
//             .skip(skip)
//             .limit(limitNumber)
//         ).lean(),

//         Restaurant.countDocuments(
//           query
//         ),
//       ]);

//       const pages =
//         Math.ceil(
//           total /
//           limitNumber
//         );

//       return res.json({
//         success: true,

//         data:
//           restaurants,

//         pagination: {
//           page:
//             pageNumber,

//           limit:
//             limitNumber,

//           total,

//           pages,

//           hasNextPage:
//             pageNumber < pages,

//           hasPrevPage:
//             pageNumber > 1,
//         },
//       });
//     } catch (error) {
//       console.error(
//         "Get restaurants error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to fetch restaurants.",
//       });
//     }
//   };

// /* ============================================================
//    GET RESTAURANT BY ID
// ============================================================ */

// export const getRestaurantById =
//   async (req, res) => {
//     try {
//       const {
//         id,
//       } = req.params;

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid restaurant ID.",
//         });
//       }

//       const restaurant =
//         await populateRestaurant(
//           Restaurant.findById(id)
//         );

//       if (!restaurant) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Restaurant not found.",
//         });
//       }

//       const role =
//         getUserRole(req);

//       const userId =
//         getAuthUserId(req);

//       if (
//         restaurant.isDeleted &&
//         !isAdminRole(role)
//       ) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Restaurant not found.",
//         });
//       }

//       if (
//         role === "auditor"
//       ) {
//         const allowed =
//           await auditorCanAccessRestaurant(
//             id,
//             userId
//           );

//         if (!allowed) {
//           return res.status(403).json({
//             success: false,
//             message:
//               "You are not authorized to view this restaurant.",
//           });
//         }
//       }

//       return res.json({
//         success: true,
//         data:
//           restaurant,
//       });
//     } catch (error) {
//       console.error(
//         "Get restaurant error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to fetch restaurant.",
//       });
//     }
//   };

// /* ============================================================
//    UPDATE RESTAURANT
// ============================================================ */

// export const updateRestaurant =
//   async (req, res) => {
//     try {
//       const {
//         id,
//       } = req.params;

//       const role =
//         getUserRole(req);

//       const user =
//         getAuthUser(req);

//       const userId =
//         getAuthUserId(req);

//       /* ========================================================
//          AUTHORIZATION
//       ======================================================== */

//       if (
//         !isAdminRole(role)
//       ) {
//         return res.status(403).json({
//           success: false,
//           message:
//             "Only administrators can update restaurants.",
//         });
//       }

//       /* ========================================================
//          VALIDATE RESTAURANT ID
//       ======================================================== */

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid restaurant ID.",
//         });
//       }

//       /* ========================================================
//          FIND RESTAURANT
//       ======================================================== */

//       const restaurant =
//         await Restaurant.findById(
//           id
//         );

//       if (!restaurant) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Restaurant not found.",
//         });
//       }

//       const body =
//         req.body || {};

//       /* ========================================================
//          BASIC INFORMATION
//       ======================================================== */

//       if (
//         body.restaurantName !==
//         undefined
//       ) {
//         restaurant.restaurantName =
//           String(
//             body.restaurantName
//           ).trim();

//         restaurant.name =
//           restaurant.restaurantName;
//       } else if (
//         body.name !==
//         undefined
//       ) {
//         restaurant.name =
//           String(
//             body.name
//           ).trim();

//         restaurant.restaurantName =
//           restaurant.name;
//       }

//       if (
//         body.legalName !==
//         undefined
//       ) {
//         restaurant.legalName =
//           body.legalName;
//       }

//       if (
//         body.ownerName !==
//         undefined
//       ) {
//         restaurant.ownerName =
//           body.ownerName;
//       }

//       if (
//         body.email !==
//         undefined
//       ) {
//         restaurant.email =
//           normalizeEmail(
//             body.email
//           );
//       }

//       if (
//         body.phone !==
//         undefined
//       ) {
//         restaurant.phone =
//           body.phone;
//       }

//       if (
//         body.alternatePhone !==
//         undefined
//       ) {
//         restaurant.alternatePhone =
//           body.alternatePhone;
//       }

//       if (
//         body.website !==
//         undefined
//       ) {
//         restaurant.website =
//           body.website;
//       }

//       /* ========================================================
//          RESTAURANT TYPE

//          Frontend can send:

//          restaurant
//          cafe
//          bakery
//          cloud-kitchen
//          cloud_kitchen
//          food-truck
//          food_truck
//          hotel
//          catering
//          canteen
//          bar
//          fast-food
//          fast_food
//          sweet-shop
//          sweet_shop
//          takeaway
//          other

//          Database stores:

//          cloud_kitchen
//          food_truck
//          fast_food
//          sweet_shop
//       ======================================================== */

//       if (
//         body.restaurantType !==
//         undefined ||
//         body.businessType !==
//         undefined
//       ) {
//         const rawRestaurantType =
//           body.restaurantType ??
//           body.businessType;

//         const restaurantTypeAliases = {
//           "cloud-kitchen":
//             "cloud_kitchen",

//           "cloud_kitchen":
//             "cloud_kitchen",

//           "fast-food":
//             "fast_food",

//           "fast_food":
//             "fast_food",

//           "sweet-shop":
//             "sweet_shop",

//           "sweet_shop":
//             "sweet_shop",

//           "food-truck":
//             "food_truck",

//           "food_truck":
//             "food_truck",
//         };

//         const normalizedRestaurantType =
//           restaurantTypeAliases[
//           String(
//             rawRestaurantType
//           )
//             .trim()
//             .toLowerCase()
//           ] ||
//           String(
//             rawRestaurantType
//           )
//             .trim()
//             .toLowerCase();

//         const allowedRestaurantTypes = [
//           "restaurant",
//           "cafe",
//           "bakery",
//           "cloud_kitchen",
//           "food_truck",
//           "hotel",
//           "catering",
//           "canteen",
//           "bar",
//           "fast_food",
//           "sweet_shop",
//           "takeaway",
//           "other",
//           "manufacturing",
//         ];

//         if (
//           !allowedRestaurantTypes.includes(
//             normalizedRestaurantType
//           )
//         ) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "Invalid restaurant type.",
//             error:
//               `Received: ${rawRestaurantType}`,
//           });
//         }

//         restaurant.restaurantType =
//           normalizedRestaurantType;
//       }

//       /* ========================================================
//          CUISINE
//       ======================================================== */

//       if (
//         body.cuisine !==
//         undefined
//       ) {
//         restaurant.cuisine =
//           parseArray(
//             body.cuisine
//           );
//       }

//       if (
//         body.cuisineType !==
//         undefined
//       ) {
//         restaurant.cuisineType =
//           body.cuisineType;
//       }

//       /* ========================================================
//          FOOD CATEGORY
//       ======================================================== */

//       if (
//         body.foodCategory !==
//         undefined
//       ) {
//         restaurant.foodCategory =
//           parseArray(
//             body.foodCategory
//           );
//       }

//       /* ========================================================
//          DESCRIPTION
//       ======================================================== */

//       if (
//         body.description !==
//         undefined
//       ) {
//         restaurant.description =
//           body.description;
//       }

//       /* ========================================================
//          CONTACT PERSON
//       ======================================================== */

//       if (
//         body.contactPerson !==
//         undefined ||
//         body.contactPersonName !==
//         undefined ||
//         body.contactPersonEmail !==
//         undefined ||
//         body.contactPhone !==
//         undefined ||
//         body.contactPersonDesignation !==
//         undefined
//       ) {
//         const existing =
//           restaurant.contactPerson
//             ? restaurant.contactPerson.toObject
//               ? restaurant.contactPerson.toObject()
//               : restaurant.contactPerson
//             : {};

//         restaurant.contactPerson =
//           buildContactPerson(
//             body,
//             existing
//           );
//       }

//       /* ========================================================
//          ADDRESS
//       ======================================================== */

//       if (
//         body.address !==
//         undefined ||
//         body.restaurantAddress !==
//         undefined ||
//         body.city !==
//         undefined ||
//         body.state !==
//         undefined ||
//         body.pincode !==
//         undefined
//       ) {
//         const currentAddress =
//           restaurant.address
//             ? restaurant.address.toObject
//               ? restaurant.address.toObject()
//               : restaurant.address
//             : {};

//         const addressBody = {
//           ...body,

//           address:
//             body.address !==
//               undefined
//               ? body.address
//               : currentAddress,

//           restaurantAddress:
//             body.restaurantAddress !==
//               undefined
//               ? body.restaurantAddress
//               : currentAddress.line1,

//           city:
//             body.city !==
//               undefined
//               ? body.city
//               : currentAddress.city,

//           state:
//             body.state !==
//               undefined
//               ? body.state
//               : currentAddress.state,

//           pincode:
//             body.pincode !==
//               undefined
//               ? body.pincode
//               : currentAddress.pincode,
//         };

//         restaurant.address =
//           buildAddress(
//             addressBody
//           );

//         restaurant.restaurantAddress =
//           restaurant.address.fullAddress ||
//           restaurant.address.line1 ||
//           "";
//       }

//       /* ========================================================
//          BUSINESS
//       ======================================================== */

//       if (
//         body.business !==
//         undefined ||
//         body.establishedYear !==
//         undefined ||
//         body.numberOfBranches !==
//         undefined ||
//         body.seatingCapacity !==
//         undefined ||
//         body.employeeCount !==
//         undefined ||
//         body.operatingHours !==
//         undefined
//       ) {
//         const existing =
//           restaurant.business
//             ? restaurant.business.toObject
//               ? restaurant.business.toObject()
//               : restaurant.business
//             : {};

//         restaurant.business =
//           buildBusiness(
//             body,
//             existing
//           );
//       }

//       /* ========================================================
//          BUSINESS DETAILS
//       ======================================================== */

//       if (
//         body.businessDetails !==
//         undefined ||
//         body.restaurantDetails !==
//         undefined ||
//         body.cloudKitchenDetails !==
//         undefined ||
//         body.cafeDetails !==
//         undefined ||
//         body.hotelDetails !==
//         undefined
//       ) {
//         const existing =
//           restaurant.businessDetails
//             ? restaurant.businessDetails.toObject
//               ? restaurant.businessDetails.toObject()
//               : restaurant.businessDetails
//             : {};

//         restaurant.businessDetails =
//           buildBusinessDetails(
//             body,
//             existing
//           );
//       }

//       /* ========================================================
//          REGISTRATIONS
//       ======================================================== */

//       if (
//         body.registrations !==
//         undefined ||
//         body.fssai !==
//         undefined ||
//         body.gst !==
//         undefined ||
//         body.gstNumber !==
//         undefined ||
//         body.shopLicense !==
//         undefined ||
//         body.tradeLicense !==
//         undefined ||
//         body.fireSafety !==
//         undefined
//       ) {
//         const existing =
//           restaurant.registrations
//             ? restaurant.registrations.toObject
//               ? restaurant.registrations.toObject()
//               : restaurant.registrations
//             : {};

//         restaurant.registrations =
//           buildRegistrations(
//             body,
//             existing
//           );
//       }

//       /* ========================================================
//          SERVICES / PRICING
//       ======================================================== */

//       if (
//         body.requestedServices !==
//         undefined ||
//         body.services !==
//         undefined
//       ) {
//         const services =
//           parseArray(
//             body.requestedServices ??
//             body.services
//           );

//         restaurant.requestedServices =
//           services;

//         if (
//           restaurant.auditRequest
//         ) {
//           restaurant.auditRequest.services =
//             services;
//         }
//       }

//       if (
//         body.otherService !==
//         undefined
//       ) {
//         restaurant.otherService =
//           body.otherService || "";

//         if (
//           restaurant.auditRequest
//         ) {
//           restaurant.auditRequest.otherService =
//             body.otherService || "";
//         }
//       }

//       if (
//         body.pricingAcknowledged !==
//         undefined
//       ) {
//         restaurant.pricingAcknowledged =
//           toBoolean(
//             body.pricingAcknowledged
//           );
//       }

//       if (
//         body.estimatedAuditAmount !==
//         undefined ||
//         body.estimatedTotal !==
//         undefined
//       ) {
//         const amount =
//           toNumber(
//             body.estimatedAuditAmount ??
//             body.estimatedTotal,
//             0
//           );

//         restaurant.estimatedAuditAmount =
//           amount;

//         restaurant.estimatedTotal =
//           amount;
//       }

//       if (
//         body.currency !==
//         undefined
//       ) {
//         restaurant.currency =
//           body.currency;
//       }

//       /* ========================================================
//          AUDIT REQUIREMENTS
//       ======================================================== */

//       if (
//         body.auditRequirements !==
//         undefined ||
//         body.requireAuditReport !==
//         undefined ||
//         body.requireCapa !==
//         undefined ||
//         body.preferredAuditDate !==
//         undefined ||
//         body.preferredTime !==
//         undefined ||
//         body.numberOfLocations !==
//         undefined ||
//         body.locationsSimilar !==
//         undefined
//       ) {
//         const existing =
//           restaurant.auditRequirements
//             ? restaurant.auditRequirements.toObject
//               ? restaurant.auditRequirements.toObject()
//               : restaurant.auditRequirements
//             : {};

//         restaurant.auditRequirements =
//           buildAuditRequirements(
//             body,
//             existing
//           );
//       }

//       /* ========================================================
//          AUDIT REQUEST
//       ======================================================== */

//       if (
//         body.auditRequest !==
//         undefined ||
//         body.requestNumber !==
//         undefined ||
//         body.auditRequestStatus !==
//         undefined ||
//         body.auditRequestPriority !==
//         undefined ||
//         body.hearAboutUs !==
//         undefined ||
//         body.hearAboutOther !==
//         undefined ||
//         body.finalConfirmation !==
//         undefined ||
//         body.allowContact !==
//         undefined ||
//         body.adminNotes !==
//         undefined
//       ) {
//         const existing =
//           restaurant.auditRequest
//             ? restaurant.auditRequest.toObject
//               ? restaurant.auditRequest.toObject()
//               : restaurant.auditRequest
//             : {};

//         restaurant.auditRequest =
//           buildAuditRequest(
//             body,
//             existing
//           );
//       }

//       /* ========================================================
//          DOCUMENTS
//       ======================================================== */

//       if (
//         body.uploadedDocuments !==
//         undefined ||
//         (
//           req.files &&
//           Object.keys(req.files)
//             .length > 0
//         )
//       ) {
//         restaurant.uploadedDocuments =
//           buildUploadedDocuments(
//             req,
//             body,
//             restaurant.uploadedDocuments
//           );
//       }

//       if (
//         body.documentTypes !==
//         undefined
//       ) {
//         restaurant.documentTypes =
//           parseArray(
//             body.documentTypes
//           );
//       }

//       /* ========================================================
//          RESTAURANT STATUS
//       ======================================================== */

//       const allowedStatuses = [
//         "prospect",
//         "active",
//         "audit_pending",
//         "audit_in_progress",
//         "certified",
//         "inactive",
//         "suspended",
//         "blacklisted",
//       ];

//       if (
//         body.status !==
//         undefined
//       ) {
//         const normalizedStatus =
//           String(
//             body.status
//           )
//             .trim()
//             .toLowerCase();

//         if (
//           !allowedStatuses.includes(
//             normalizedStatus
//           )
//         ) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "Invalid restaurant status.",
//             error:
//               `Received: ${body.status}`,
//           });
//         }

//         restaurant.status =
//           normalizedStatus;
//       }

//       /* ========================================================
//          AUDIT STATUS
//       ======================================================== */

//       const allowedAuditStatuses = [
//         "not_started",
//         "pending",
//         "assigned",
//         "in_progress",
//         "submitted",
//         "under_review",
//         "approved",
//         "completed",
//       ];

//       if (
//         body.auditStatus !==
//         undefined
//       ) {
//         const normalizedAuditStatus =
//           String(
//             body.auditStatus
//           )
//             .trim()
//             .toLowerCase();

//         if (
//           !allowedAuditStatuses.includes(
//             normalizedAuditStatus
//           )
//         ) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "Invalid audit status.",
//             error:
//               `Received: ${body.auditStatus}`,
//           });
//         }

//         restaurant.auditStatus =
//           normalizedAuditStatus;
//       }

//       /* ========================================================
//          PRIORITY
//       ======================================================== */

//       if (
//         body.priority !==
//         undefined
//       ) {
//         restaurant.priority =
//           body.priority;
//       }

//       /* ========================================================
//          NOTES
//       ======================================================== */

//       if (
//         body.notes !==
//         undefined
//       ) {
//         restaurant.notes =
//           body.notes;
//       }

//       if (
//         body.internalNotes !==
//         undefined
//       ) {
//         restaurant.internalNotes =
//           body.internalNotes;
//       }

//       /* ========================================================
//          LOGO
//       ======================================================== */

//       if (
//         body.logo !==
//         undefined
//       ) {
//         const logo =
//           normalizeLogo(
//             body.logo,
//             restaurant.logo
//           );

//         if (logo) {
//           restaurant.logo =
//             logo;
//         }
//       }

//       /* ========================================================
//          IMAGES
//       ======================================================== */

//       if (
//         body.images !==
//         undefined
//       ) {
//         restaurant.images =
//           normalizeImages(
//             body.images,
//             restaurant.images
//           );
//       }

//       /* ========================================================
//          CLIENT PORTAL
//       ======================================================== */

//       if (
//         body.clientPortalEnabled !==
//         undefined
//       ) {
//         restaurant.clientPortalEnabled =
//           toBoolean(
//             body.clientPortalEnabled
//           );
//       }

//       /* ========================================================
//          SOURCE
//       ======================================================== */

//       if (
//         body.source !==
//         undefined
//       ) {
//         restaurant.source =
//           body.source;
//       }

//       /* ========================================================
//          REFERRAL
//       ======================================================== */

//       if (
//         body.referralName !==
//         undefined
//       ) {
//         restaurant.referralName =
//           body.referralName;
//       }

//       /* ========================================================
//          SLUG
//       ======================================================== */

//       if (
//         restaurant.isModified(
//           "restaurantName"
//         ) ||
//         restaurant.isModified(
//           "name"
//         )
//       ) {
//         restaurant.slug =
//           await createUniqueSlug(
//             restaurantDisplayName(
//               restaurant
//             ),
//             restaurant._id
//           );
//       }

//       /* ========================================================
//          UPDATED BY
//       ======================================================== */

//       restaurant.updatedBy =
//         userId;

//       restaurant.updatedByName =
//         getUserName(user);

//       /* ========================================================
//          SAVE
//       ======================================================== */

//       await restaurant.save();

//       /* ========================================================
//          ACTIVITY LOG
//       ======================================================== */

//       await createActivityLog({
//         req,

//         action:
//           "restaurant_updated",

//         description:
//           `Restaurant ${restaurantDisplayName(
//             restaurant
//           )} was updated.`,

//         targetId:
//           restaurant._id,

//         targetName:
//           restaurantDisplayName(
//             restaurant
//           ),
//       });

//       /* ========================================================
//          RESPONSE
//       ======================================================== */

//       return res.json({
//         success: true,

//         message:
//           "Restaurant updated successfully.",

//         data:
//           restaurant,
//       });
//     } catch (error) {
//       console.error(
//         "Update restaurant error:",
//         error
//       );

//       /* ========================================================
//          DUPLICATE KEY
//       ======================================================== */

//       if (
//         error?.code ===
//         11000
//       ) {
//         return res.status(409).json({
//           success: false,

//           message:
//             "A restaurant with the same unique information already exists.",

//           error:
//             process.env.NODE_ENV ===
//               "development"
//               ? error.message
//               : undefined,
//         });
//       }

//       /* ========================================================
//          MONGOOSE VALIDATION ERROR
//       ======================================================== */

//       if (
//         error?.name ===
//         "ValidationError"
//       ) {
//         return res.status(400).json({
//           success: false,

//           message:
//             "Restaurant validation failed.",

//           errors:
//             Object.values(
//               error.errors || {}
//             ).map(
//               (item) => ({
//                 field:
//                   item.path,

//                 message:
//                   item.message,
//               })
//             ),
//         });
//       }

//       /* ========================================================
//          MONGOOSE CAST ERROR
//       ======================================================== */

//       if (
//         error?.name ===
//         "CastError"
//       ) {
//         return res.status(400).json({
//           success: false,

//           message:
//             `Invalid value for ${error.path}.`,

//           error:
//             process.env.NODE_ENV ===
//               "development"
//               ? error.message
//               : undefined,
//         });
//       }

//       /* ========================================================
//          GENERIC ERROR
//       ======================================================== */

//       return res.status(500).json({
//         success: false,

//         message:
//           "Unable to update restaurant.",

//         error:
//           process.env.NODE_ENV ===
//             "development"
//             ? error.message
//             : undefined,
//       });
//     }
//   };

// /* ============================================================
//    DELETE RESTAURANT
// ============================================================ */

// export const deleteRestaurant =
//   async (req, res) => {
//     try {
//       const {
//         id,
//       } = req.params;

//       const userId =
//         getAuthUserId(req);

//       const role =
//         getUserRole(req);

//       // Only SuperAdmin may delete.
//       if (!isSuperadmin(role)) {
//         return res.status(403).json({
//           success: false,
//           message:
//             "Only SuperAdmin can delete restaurants.",
//         });
//       }

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid restaurant ID.",
//         });
//       }

//       const restaurant =
//         await Restaurant.findById(
//           id
//         );

//       if (!restaurant) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Restaurant not found.",
//         });
//       }

//       if (
//         restaurant.isDeleted
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Restaurant is already deleted.",
//         });
//       }

//       const activeAudit =
//         await Audit.exists({
//           restaurant:
//             id,

//           status: {
//             $in: [
//               "assigned",
//               "accepted",
//               "in_progress",
//               "submitted",
//               "under_review",
//             ],
//           },
//         });

//       if (activeAudit) {
//         return res.status(409).json({
//           success: false,
//           message:
//             "This restaurant has an active audit and cannot be deleted.",
//         });
//       }

//       const activeAssignment =
//         await AuditAssignment.exists({
//           restaurant:
//             id,

//           status: {
//             $in: [
//               "assigned",
//               "accepted",
//               "in_progress",
//               "submitted",
//             ],
//           },
//         });

//       if (activeAssignment) {
//         return res.status(409).json({
//           success: false,
//           message:
//             "This restaurant has an active auditor assignment and cannot be deleted.",
//         });
//       }

//       restaurant.isDeleted =
//         true;

//       restaurant.deletedAt =
//         new Date();

//       restaurant.isActive =
//         false;

//       restaurant.status =
//         "inactive";

//       restaurant.updatedBy =
//         userId;

//       await restaurant.save();

//       await createActivityLog({
//         req,

//         action:
//           "restaurant_deleted",

//         description:
//           `Restaurant ${restaurantDisplayName(
//             restaurant
//           )} was deleted.`,

//         targetId:
//           restaurant._id,

//         targetName:
//           restaurantDisplayName(
//             restaurant
//           ),
//       });

//       return res.json({
//         success: true,

//         message:
//           "Restaurant deleted successfully.",
//       });
//     } catch (error) {
//       console.error(
//         "Delete restaurant error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to delete restaurant.",
//       });
//     }
//   };

// /* ============================================================
//    RESTORE
// ============================================================ */

// export const restoreRestaurant =
//   async (req, res) => {
//     try {
//       const {
//         id,
//       } = req.params;

//       const userId =
//         getAuthUserId(req);

//       const role =
//         getUserRole(req);

//       if (
//         !isAdminRole(role)
//       ) {
//         return res.status(403).json({
//           success: false,
//           message:
//             "Only administrators can restore restaurants.",
//         });
//       }

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid restaurant ID.",
//         });
//       }

//       const restaurant =
//         await Restaurant.findById(
//           id
//         );

//       if (!restaurant) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Restaurant not found.",
//         });
//       }

//       restaurant.isDeleted =
//         false;

//       restaurant.deletedAt =
//         null;

//       restaurant.isActive =
//         true;

//       if (
//         restaurant.status ===
//         "inactive"
//       ) {
//         restaurant.status =
//           "prospect";
//       }

//       restaurant.updatedBy =
//         userId;

//       await restaurant.save();

//       await createActivityLog({
//         req,

//         action:
//           "restaurant_restored",

//         description:
//           `Restaurant ${restaurantDisplayName(
//             restaurant
//           )} was restored.`,

//         targetId:
//           restaurant._id,

//         targetName:
//           restaurantDisplayName(
//             restaurant
//           ),
//       });

//       return res.json({
//         success: true,

//         message:
//           "Restaurant restored successfully.",

//         data:
//           restaurant,
//       });
//     } catch (error) {
//       console.error(
//         "Restore restaurant error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to restore restaurant.",
//       });
//     }
//   };

// /* ============================================================
//    ASSIGN / REASSIGN AUDITOR
// ============================================================ */

// export const assignAuditor =
//   async (req, res) => {
//     try {
//       const {
//         id,
//       } = req.params;

//       const auditorId =
//         req.body?.auditorId ||
//         req.body?.assignedAuditor ||
//         req.body?.userId;

//       const userId =
//         getAuthUserId(req);

//       const user =
//         getAuthUser(req);

//       const role =
//         getUserRole(req);

//       if (
//         !isAdminRole(role)
//       ) {
//         return res.status(403).json({
//           success: false,
//           message:
//             "Only administrators can assign auditors.",
//         });
//       }

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid restaurant ID.",
//         });
//       }

//       if (
//         !validObjectId(
//           auditorId
//         )
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Valid auditor ID is required.",
//         });
//       }

//       const [
//         restaurant,
//         auditor,
//       ] = await Promise.all([
//         Restaurant.findById(
//           id
//         ),

//         User.findOne({
//           _id:
//             auditorId,

//           role:
//             "auditor",

//           status:
//             "active",

//           isDeleted: {
//             $ne: true,
//           },
//         }),
//       ]);

//       if (!restaurant) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Restaurant not found.",
//         });
//       }

//       if (
//         restaurant.isDeleted
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Cannot assign an auditor to a deleted restaurant.",
//         });
//       }

//       if (!auditor) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Active auditor not found.",
//         });
//       }

//       const previousAuditorId =
//         restaurant.assignedAuditor
//           ? String(
//             restaurant.assignedAuditor
//           )
//           : null;

//       restaurant.assignedAuditor =
//         auditor._id;

//       restaurant.assignedAuditorName =
//         getUserName(
//           auditor
//         );

//       restaurant.assignedAuditorEmail =
//         auditor.email;

//       restaurant.assignedAuditorId =
//         auditor.auditorId ||
//         "";

//       restaurant.assignedBy =
//         userId;

//       restaurant.assignedByName =
//         getUserName(user);

//       restaurant.assignedAt =
//         new Date();

//       if (
//         [
//           "not_started",
//           "pending",
//         ].includes(
//           restaurant.auditStatus
//         )
//       ) {
//         restaurant.auditStatus =
//           "assigned";
//       }

//       if (
//         restaurant.status ===
//         "prospect"
//       ) {
//         restaurant.status =
//           "audit_pending";
//       }

//       restaurant.updatedBy =
//         userId;

//       restaurant.updatedByName =
//         getUserName(user);

//       await restaurant.save();

//       await createNotification({
//         recipient:
//           auditor._id,

//         type:
//           "system",

//         category:
//           "assignment",

//         priority:
//           "normal",

//         title:
//           previousAuditorId
//             ? "Restaurant Reassigned"
//             : "Restaurant Assigned",

//         message:
//           previousAuditorId
//             ? `Restaurant ${restaurantDisplayName(
//               restaurant
//             )} has been reassigned to you.`
//             : `Restaurant ${restaurantDisplayName(
//               restaurant
//             )} has been assigned to you.`,

//         actionUrl:
//           "/auditor/audits",

//         actionLabel:
//           "View Audits",

//         relatedType:
//           "Restaurant",

//         relatedId:
//           restaurant._id,

//         relatedName:
//           restaurantDisplayName(
//             restaurant
//           ),

//         createdBy:
//           userId,
//       });

//       if (
//         previousAuditorId &&
//         previousAuditorId !==
//         String(
//           auditor._id
//         ) &&
//         validObjectId(
//           previousAuditorId
//         )
//       ) {
//         await createNotification({
//           recipient:
//             previousAuditorId,

//           type:
//             "system",

//           category:
//             "assignment",

//           priority:
//             "normal",

//           title:
//             "Restaurant Reassigned",

//           message:
//             `Restaurant ${restaurantDisplayName(
//               restaurant
//             )} has been reassigned to another auditor.`,

//           actionUrl:
//             "/auditor/audits",

//           actionLabel:
//             "View Audits",

//           relatedType:
//             "Restaurant",

//           relatedId:
//             restaurant._id,

//           relatedName:
//             restaurantDisplayName(
//               restaurant
//             ),

//           createdBy:
//             userId,
//         });
//       }

//       await createActivityLog({
//         req,

//         action:
//           previousAuditorId
//             ? "restaurant_auditor_reassigned"
//             : "restaurant_auditor_assigned",

//         description:
//           `${previousAuditorId
//             ? "Auditor was reassigned"
//             : "Auditor was assigned"
//           } for restaurant ${restaurantDisplayName(
//             restaurant
//           )}.`,

//         targetId:
//           restaurant._id,

//         targetName:
//           restaurantDisplayName(
//             restaurant
//           ),

//         metadata: {
//           previousAuditorId,

//           auditorId:
//             auditor._id,

//           auditorName:
//             getUserName(
//               auditor
//             ),

//           auditorEmail:
//             auditor.email,

//           auditorCode:
//             auditor.auditorId ||
//             "",
//         },
//       });

//       return res.json({
//         success: true,

//         message:
//           previousAuditorId
//             ? "Auditor reassigned successfully."
//             : "Auditor assigned successfully.",

//         data:
//           restaurant,
//       });
//     } catch (error) {
//       console.error(
//         "Assign auditor error:",
//         error
//       );

//       if (
//         error?.name ===
//         "ValidationError"
//       ) {
//         return res.status(400).json({
//           success: false,

//           message:
//             "Auditor assignment validation failed.",

//           errors:
//             Object.values(
//               error.errors || {}
//             ).map(
//               (item) => ({
//                 field:
//                   item.path,
//                 message:
//                   item.message,
//               })
//             ),
//         });
//       }

//       return res.status(500).json({
//         success: false,

//         message:
//           "Unable to assign auditor.",

//         error:
//           process.env.NODE_ENV ===
//             "development"
//             ? error.message
//             : undefined,
//       });
//     }
//   };

// /* ============================================================
//    REMOVE AUDITOR
// ============================================================ */

// export const removeAuditor =
//   async (req, res) => {
//     try {
//       const {
//         id,
//       } = req.params;

//       const userId =
//         getAuthUserId(req);

//       const role =
//         getUserRole(req);

//       if (
//         !isAdminRole(role)
//       ) {
//         return res.status(403).json({
//           success: false,
//           message:
//             "Only administrators can remove auditors.",
//         });
//       }

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid restaurant ID.",
//         });
//       }

//       const restaurant =
//         await Restaurant.findById(
//           id
//         );

//       if (!restaurant) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Restaurant not found.",
//         });
//       }

//       const previousAuditor =
//         restaurant.assignedAuditor;

//       restaurant.assignedAuditor =
//         null;

//       restaurant.assignedAuditorName =
//         "";

//       restaurant.assignedAuditorEmail =
//         "";

//       restaurant.assignedAuditorId =
//         "";

//       restaurant.assignedBy =
//         null;

//       restaurant.assignedByName =
//         "";

//       restaurant.assignedAt =
//         null;

//       if (
//         restaurant.auditStatus ===
//         "assigned"
//       ) {
//         restaurant.auditStatus =
//           "pending";
//       }

//       restaurant.updatedBy =
//         userId;

//       await restaurant.save();

//       if (
//         previousAuditor &&
//         validObjectId(
//           previousAuditor
//         )
//       ) {
//         await createNotification({
//           recipient:
//             previousAuditor,

//           type:
//             "system",

//           category:
//             "assignment",

//           priority:
//             "normal",

//           title:
//             "Restaurant Assignment Removed",

//           message:
//             `Your restaurant assignment for ${restaurantDisplayName(
//               restaurant
//             )} has been removed.`,

//           actionUrl:
//             "/auditor/audits",

//           actionLabel:
//             "View Audits",

//           relatedType:
//             "Restaurant",

//           relatedId:
//             restaurant._id,

//           relatedName:
//             restaurantDisplayName(
//               restaurant
//             ),

//           createdBy:
//             userId,
//         });
//       }

//       await createActivityLog({
//         req,

//         action:
//           "restaurant_auditor_removed",

//         description:
//           `Auditor assignment was removed from restaurant ${restaurantDisplayName(
//             restaurant
//           )}.`,

//         targetId:
//           restaurant._id,

//         targetName:
//           restaurantDisplayName(
//             restaurant
//           ),

//         metadata: {
//           previousAuditor:
//             previousAuditor ||
//             null,
//         },
//       });

//       return res.json({
//         success: true,

//         message:
//           "Auditor removed successfully.",

//         data:
//           restaurant,
//       });
//     } catch (error) {
//       console.error(
//         "Remove auditor error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to remove auditor.",
//       });
//     }
//   };

// /* ============================================================
//    GET RESTAURANT AUDITS
// ============================================================ */

// export const getRestaurantAudits =
//   async (req, res) => {
//     try {
//       const {
//         id,
//       } = req.params;

//       const role =
//         getUserRole(req);

//       const userId =
//         getAuthUserId(req);

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid restaurant ID.",
//         });
//       }

//       const restaurant =
//         await Restaurant.findById(
//           id
//         )
//           .select(
//             "_id restaurantName name isDeleted assignedAuditor"
//           )
//           .lean();

//       if (!restaurant) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Restaurant not found.",
//         });
//       }

//       if (
//         role === "auditor"
//       ) {
//         const allowed =
//           await auditorCanAccessRestaurant(
//             id,
//             userId
//           );

//         if (!allowed) {
//           return res.status(403).json({
//             success: false,
//             message:
//               "You are not authorized to view this restaurant's audits.",
//           });
//         }
//       }

//       const {
//         page = 1,
//         limit = 20,
//         status,
//         result,
//       } = req.query;

//       const pageNumber =
//         Math.max(
//           Number(page) || 1,
//           1
//         );

//       const limitNumber =
//         Math.min(
//           Math.max(
//             Number(limit) || 20,
//             1
//           ),
//           100
//         );

//       const query = {
//         restaurant:
//           id,
//       };

//       if (status) {
//         query.status =
//           status;
//       }

//       if (result) {
//         query.result =
//           result;
//       }

//       if (
//         role === "auditor"
//       ) {
//         query.auditor =
//           userId;
//       }

//       const skip =
//         (pageNumber - 1) *
//         limitNumber;

//       const [
//         audits,
//         total,
//       ] = await Promise.all([
//         Audit.find(query)
//           .populate(
//             "auditor",
//             "firstName lastName email auditorId"
//           )
//           .populate(
//             "category",
//             "name code type"
//           )
//           .populate(
//             "createdBy",
//             "firstName lastName email role"
//           )
//           .sort({
//             createdAt: -1,
//           })
//           .skip(skip)
//           .limit(limitNumber)
//           .lean(),

//         Audit.countDocuments(
//           query
//         ),
//       ]);

//       const pages =
//         Math.ceil(
//           total /
//           limitNumber
//         );

//       return res.json({
//         success: true,

//         data:
//           audits,

//         pagination: {
//           page:
//             pageNumber,

//           limit:
//             limitNumber,

//           total,

//           pages,

//           hasNextPage:
//             pageNumber < pages,

//           hasPrevPage:
//             pageNumber > 1,
//         },
//       });
//     } catch (error) {
//       console.error(
//         "Get restaurant audits error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to fetch restaurant audits.",
//       });
//     }
//   };

// /* ============================================================
//    GET RESTAURANT STATS
// ============================================================ */

// export const getRestaurantStats =
//   async (req, res) => {
//     try {
//       const {
//         id,
//       } = req.params;

//       const role =
//         getUserRole(req);

//       const userId =
//         getAuthUserId(req);

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid restaurant ID.",
//         });
//       }

//       const restaurant =
//         await Restaurant.findById(
//           id
//         )
//           .select(
//             "_id restaurantName name status auditStatus assignedAuditor"
//           )
//           .lean();

//       if (!restaurant) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Restaurant not found.",
//         });
//       }

//       if (
//         role === "auditor"
//       ) {
//         const allowed =
//           await auditorCanAccessRestaurant(
//             id,
//             userId
//           );

//         if (!allowed) {
//           return res.status(403).json({
//             success: false,
//             message:
//               "You are not authorized to view this restaurant.",
//           });
//         }
//       }

//       const auditQuery = {
//         restaurant:
//           id,
//       };

//       if (
//         role === "auditor"
//       ) {
//         auditQuery.auditor =
//           userId;
//       }

//       const [
//         totalAudits,
//         pendingAudits,
//         assignedAudits,
//         acceptedAudits,
//         inProgressAudits,
//         submittedAudits,
//         underReviewAudits,
//         completedAudits,
//         cancelledAudits,
//         passedAudits,
//         failedAudits,
//         conditionalAudits,
//         certificates,
//         invoices,
//       ] = await Promise.all([
//         Audit.countDocuments(
//           auditQuery
//         ),

//         Audit.countDocuments({
//           ...auditQuery,

//           status: {
//             $in: [
//               "draft",
//               "pending",
//             ],
//           },
//         }),

//         Audit.countDocuments({
//           ...auditQuery,
//           status:
//             "assigned",
//         }),

//         Audit.countDocuments({
//           ...auditQuery,
//           status:
//             "accepted",
//         }),

//         Audit.countDocuments({
//           ...auditQuery,
//           status:
//             "in_progress",
//         }),

//         Audit.countDocuments({
//           ...auditQuery,
//           status:
//             "submitted",
//         }),

//         Audit.countDocuments({
//           ...auditQuery,
//           status:
//             "under_review",
//         }),

//         Audit.countDocuments({
//           ...auditQuery,

//           status: {
//             $in: [
//               "approved",
//               "completed",
//             ],
//           },
//         }),

//         Audit.countDocuments({
//           ...auditQuery,
//           status:
//             "cancelled",
//         }),

//         Audit.countDocuments({
//           ...auditQuery,
//           result:
//             "pass",
//         }),

//         Audit.countDocuments({
//           ...auditQuery,
//           result:
//             "fail",
//         }),

//         Audit.countDocuments({
//           ...auditQuery,
//           result:
//             "conditional",
//         }),

//         Certificate.countDocuments({
//           restaurant:
//             id,
//         }),

//         Invoice.countDocuments({
//           restaurant:
//             id,
//         }),
//       ]);

//       const scoreData =
//         await Audit.aggregate([
//           {
//             $match:
//               auditQuery,
//           },

//           {
//             $match: {
//               "score.percentage": {
//                 $gte: 0,
//               },
//             },
//           },

//           {
//             $group: {
//               _id:
//                 null,

//               averagePercentage: {
//                 $avg:
//                   "$score.percentage",
//               },

//               highestPercentage: {
//                 $max:
//                   "$score.percentage",
//               },

//               lowestPercentage: {
//                 $min:
//                   "$score.percentage",
//               },
//             },
//           },
//         ]);

//       const score =
//         scoreData[0] || {};

//       return res.json({
//         success: true,

//         data: {
//           restaurant,

//           totalAudits,

//           pendingAudits,

//           assignedAudits,

//           acceptedAudits,

//           inProgressAudits,

//           submittedAudits,

//           underReviewAudits,

//           completedAudits,

//           cancelledAudits,

//           passedAudits,

//           failedAudits,

//           conditionalAudits,

//           certificates,

//           invoices,

//           averagePercentage:
//             Number(
//               (
//                 score.averagePercentage ||
//                 0
//               ).toFixed(2)
//             ),

//           highestPercentage:
//             Number(
//               (
//                 score.highestPercentage ||
//                 0
//               ).toFixed(2)
//             ),

//           lowestPercentage:
//             Number(
//               (
//                 score.lowestPercentage ||
//                 0
//               ).toFixed(2)
//             ),
//         },
//       });
//     } catch (error) {
//       console.error(
//         "Restaurant stats error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to fetch restaurant statistics.",
//       });
//     }
//   };

// /* ============================================================
//    GET RESTAURANT DASHBOARD
// ============================================================ */

// export const getRestaurantDashboard =
//   async (req, res) => {
//     try {
//       const {
//         id,
//       } = req.params;

//       const role =
//         getUserRole(req);

//       const userId =
//         getAuthUserId(req);

//       if (
//         !validObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid restaurant ID.",
//         });
//       }

//       const restaurant =
//         await Restaurant.findById(
//           id
//         )
//           .populate(
//             "assignedAuditor",
//             "firstName lastName email auditorId role status"
//           )
//           .populate(
//             "assignedBy",
//             "firstName lastName email role"
//           )
//           .lean();

//       if (!restaurant) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Restaurant not found.",
//         });
//       }

//       if (
//         role === "auditor"
//       ) {
//         const allowed =
//           await auditorCanAccessRestaurant(
//             id,
//             userId
//           );

//         if (!allowed) {
//           return res.status(403).json({
//             success: false,
//             message:
//               "You are not authorized to view this restaurant.",
//           });
//         }
//       }

//       const auditQuery = {
//         restaurant:
//           id,
//       };

//       if (
//         role === "auditor"
//       ) {
//         auditQuery.auditor =
//           userId;
//       }

//       const [
//         recentAudits,
//         recentAssignments,
//         recentInvoices,
//         recentCertificates,
//       ] = await Promise.all([
//         Audit.find(auditQuery)
//           .populate(
//             "auditor",
//             "firstName lastName email auditorId"
//           )
//           .populate(
//             "category",
//             "name code type"
//           )
//           .sort({
//             createdAt: -1,
//           })
//           .limit(10)
//           .lean(),

//         AuditAssignment.find({
//           restaurant:
//             id,

//           ...(role === "auditor"
//             ? {
//               auditor:
//                 userId,
//             }
//             : {}),
//         })
//           .populate(
//             "auditor",
//             "firstName lastName email auditorId"
//           )
//           .populate(
//             "assignedBy",
//             "firstName lastName email role"
//           )
//           .sort({
//             createdAt: -1,
//           })
//           .limit(10)
//           .lean(),

//         Invoice.find({
//           restaurant:
//             id,
//         })
//           .sort({
//             createdAt: -1,
//           })
//           .limit(10)
//           .lean(),

//         Certificate.find({
//           restaurant:
//             id,
//         })
//           .sort({
//             createdAt: -1,
//           })
//           .limit(10)
//           .lean(),
//       ]);

//       return res.json({
//         success: true,

//         data: {
//           restaurant,

//           recentAudits,

//           recentAssignments,

//           recentInvoices,

//           recentCertificates,
//         },
//       });
//     } catch (error) {
//       console.error(
//         "Restaurant dashboard error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to fetch restaurant dashboard.",
//       });
//     }
//   };

// /* ============================================================
//    SEARCH RESTAURANTS
// ============================================================ */

// export const searchRestaurants =
//   async (req, res) => {
//     try {
//       const {
//         q = "",
//         limit = 10,
//       } = req.query;

//       const role =
//         getUserRole(req);

//       const userId =
//         getAuthUserId(req);

//       if (
//         !q ||
//         !String(q).trim()
//       ) {
//         return res.json({
//           success: true,
//           data: [],
//         });
//       }

//       const searchValue =
//         String(q).trim();

//       const query = {
//         isDeleted: {
//           $ne: true,
//         },

//         $or: [
//           {
//             restaurantName: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             name: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             restaurantNumber: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             ownerName: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             email: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             phone: {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             "address.city": {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },

//           {
//             "address.state": {
//               $regex:
//                 searchValue,
//               $options: "i",
//             },
//           },
//         ],
//       };

//       if (
//         role === "auditor"
//       ) {
//         const restaurantIds =
//           await getAuditorRestaurantIds(
//             userId
//           );

//         query._id = {
//           $in:
//             restaurantIds,
//         };
//       }

//       const safeLimit =
//         Math.min(
//           Math.max(
//             Number(limit) ||
//             10,
//             1
//           ),
//           50
//         );

//       const restaurants =
//         await Restaurant.find(
//           query
//         )
//           .select(
//             [
//               "restaurantNumber",
//               "restaurantName",
//               "name",
//               "ownerName",
//               "email",
//               "phone",
//               "restaurantType",
//               "cuisineType",
//               "status",
//               "auditStatus",
//               "assignedAuditor",
//               "assignedAuditorName",
//               "assignedAuditorEmail",
//               "address",
//             ].join(" ")
//           )
//           .sort({
//             restaurantName:
//               1,
//           })
//           .limit(
//             safeLimit
//           )
//           .lean();

//       return res.json({
//         success: true,

//         data:
//           restaurants,
//       });
//     } catch (error) {
//       console.error(
//         "Search restaurants error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to search restaurants.",
//       });
//     }
//   };

// /* ============================================================
//    RESTAURANT COUNT
// ============================================================ */

// export const getRestaurantCount =
//   async (req, res) => {
//     try {
//       const role =
//         getUserRole(req);

//       const userId =
//         getAuthUserId(req);

//       const query = {
//         isDeleted: {
//           $ne: true,
//         },
//       };

//       if (
//         role === "auditor"
//       ) {
//         const restaurantIds =
//           await getAuditorRestaurantIds(
//             userId
//           );

//         query._id = {
//           $in:
//             restaurantIds,
//         };
//       }

//       const [
//         total,
//         active,
//         inactive,
//         prospect,
//         auditPending,
//         auditInProgress,
//         certified,
//         assigned,
//       ] = await Promise.all([
//         Restaurant.countDocuments(
//           query
//         ),

//         Restaurant.countDocuments({
//           ...query,
//           status:
//             "active",
//         }),

//         Restaurant.countDocuments({
//           ...query,
//           status:
//             "inactive",
//         }),

//         Restaurant.countDocuments({
//           ...query,
//           status:
//             "prospect",
//         }),

//         Restaurant.countDocuments({
//           ...query,
//           auditStatus:
//             "pending",
//         }),

//         Restaurant.countDocuments({
//           ...query,
//           auditStatus:
//             "in_progress",
//         }),

//         Restaurant.countDocuments({
//           ...query,
//           status:
//             "certified",
//         }),

//         Restaurant.countDocuments({
//           ...query,

//           assignedAuditor: {
//             $ne: null,
//           },
//         }),
//       ]);

//       return res.json({
//         success: true,

//         data: {
//           total,

//           active,

//           inactive,

//           prospect,

//           auditPending,

//           auditInProgress,

//           certified,

//           assigned,
//         },
//       });
//     } catch (error) {
//       console.error(
//         "Restaurant count error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to fetch restaurant count.",
//       });
//     }
//   };

// /* ============================================================
//    EXPORT DEFAULT
// ============================================================ */

// export default {
//   createRestaurant,

//   getRestaurants,

//   getRestaurantById,

//   updateRestaurant,

//   deleteRestaurant,

//   restoreRestaurant,

//   assignAuditor,

//   removeAuditor,

//   getRestaurantAudits,

//   getRestaurantStats,

//   getRestaurantDashboard,

//   searchRestaurants,

//   getRestaurantCount,
// };
