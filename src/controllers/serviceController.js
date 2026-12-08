// backend/src/controllers/serviceController.js

import mongoose from "mongoose";

import Service from "../models/Service.js";
import ActivityLog from "../models/ActivityLog.js";

/* ================================================================
   HELPERS
================================================================ */

/**
 * Get authenticated user from request.
 */
const getAuthUser = (req) => {
  return req.user || req.auth || null;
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
 * Get authenticated user's role.
 */
const getAuthUserRole = (req) => {
  const user = getAuthUser(req);

  return user?.role || "";
};

/**
 * Get authenticated user's display name.
 */
const getAuthUserName = (req) => {
  const user = getAuthUser(req);

  if (!user) {
    return "";
  }

  if (user.fullName) {
    return user.fullName;
  }

  const firstName = user.firstName || "";
  const lastName = user.lastName || "";

  const fullName =
    `${firstName} ${lastName}`.trim();

  return (
    fullName ||
    user.name ||
    user.email ||
    ""
  );
};

/**
 * Check MongoDB ObjectId.
 */
const isValidObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

/**
 * Check admin permissions.
 */
const isAdmin = (req) => {
  const role = getAuthUserRole(req);

  return (
    role === "admin" ||
    role === "superadmin"
  );
};

/**
 * Check SuperAdmin.
 */
const isSuperAdmin = (req) => {
  return (
    ["superadmin", "admin"].includes(getAuthUserRole(req))
  );
};

/**
 * Create a URL-friendly slug.
 */
const slugify = (value = "") => {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
};

/**
 * Create a unique slug.
 *
 * This intentionally checks the database instead of relying only
 * on the unique index so the API can return a clean slug.
 */
const createUniqueSlug = async (
  value,
  excludeId = null
) => {
  const baseSlug =
    slugify(value) ||
    `service-${Date.now()}`;

  let slug = baseSlug;
  let counter = 1;

  while (true) {
    const query = {
      slug,
      isDeleted: {
        $ne: true,
      },
    };

    if (
      excludeId &&
      isValidObjectId(excludeId)
    ) {
      query._id = {
        $ne: excludeId,
      };
    }

    const existing =
      await Service.findOne(query)
        .select("_id")
        .lean();

    if (!existing) {
      return slug;
    }

    counter += 1;

    slug =
      `${baseSlug}-${counter}`;
  }
};

/**
 * Create ActivityLog.
 *
 * ActivityLog does not have a "service" category,
 * therefore "other" is used.
 */
const createActivityLog = async ({
  req,
  action,
  description,
  targetId = null,
  targetName = "",
  status = "success",
  oldValues = null,
  newValues = null,
  metadata = null,
}) => {
  try {
    const user = getAuthUser(req);

    await ActivityLog.create({
      user:
        getAuthUserId(req) || null,

      userName:
        getAuthUserName(req),

      userEmail:
        user?.email || "",

      userRole:
        getAuthUserRole(req) || "admin",

      action,

      category: "other",

      description,

      targetType: "Other",

      targetId,

      targetName,

      oldValues,

      newValues,

      metadata,

      ipAddress:
        req.ip ||
        req.headers?.["x-forwarded-for"] ||
        "",

      userAgent:
        req.headers?.["user-agent"] || "",

      method:
        ["GET", "POST", "PUT", "PATCH", "DELETE"].includes(
          req.method
        )
          ? req.method
          : "OTHER",

      endpoint:
        req.originalUrl ||
        req.url ||
        "",

      status,

      errorMessage:
        status === "failed"
          ? description
          : "",
    });
  } catch (error) {
    /**
     * Activity logging should never make the
     * main API request fail.
     */
    console.error(
      "Service ActivityLog Error:",
      error
    );
  }
};

/**
 * Get service display name.
 */
const getServiceName = (service) => {
  if (!service) {
    return "";
  }

  return (
    service.name ||
    service.title ||
    service.serviceName ||
    ""
  );
};

/**
 * Populate service references if they exist.
 *
 * Using populate() only for known User references.
 */
const populateService = (query) => {
  return query.populate(
    "createdBy",
    "firstName lastName fullName name email role"
  ).populate(
    "updatedBy",
    "firstName lastName fullName name email role"
  );
};

/* ================================================================
   CREATE SERVICE
================================================================ */

/**
 * POST /api/services
 *
 * Create a new service.
 *
 * Allowed:
 * - SuperAdmin
 * - Admin
 */
export const createService = async (
  req,
  res
) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to create services.",
      });
    }

    const body = req.body || {};

    const {
      name,
      title,
      serviceName,
      slug,

      shortDescription,
      description,

      category,
      type,

      price,
      originalPrice,

      currency,

      icon,
      image,
      thumbnail,
      bannerImage,

      features,
      benefits,
      includes,
      exclusions,

      duration,
      durationMinutes,

      priceType,

      isFeatured,
      isActive,

      displayOrder,
      order,

      status,

      metaTitle,
      metaDescription,
      keywords,

      availability,
      notes,

      metadata,
    } = body;

    const finalName =
      String(
        name ||
        title ||
        serviceName ||
        ""
      ).trim();

    if (!finalName) {
      return res.status(400).json({
        success: false,
        message:
          "Service name is required.",
      });
    }

    /* ------------------------------------------------------------
       Duplicate name
    ------------------------------------------------------------ */

    const duplicate =
      await Service.findOne({
        $or: [
          {
            name: finalName,
          },
          {
            title: finalName,
          },
          {
            serviceName: finalName,
          },
        ],
        isDeleted: {
          $ne: true,
        },
      });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message:
          "A service with this name already exists.",
      });
    }

    /* ------------------------------------------------------------
       Slug
    ------------------------------------------------------------ */

    const finalSlug =
      await createUniqueSlug(
        slug || finalName
      );

    /* ------------------------------------------------------------
       Numeric values
    ------------------------------------------------------------ */

    const numericPrice =
      price === undefined ||
      price === null ||
      price === ""
        ? 0
        : Number(price);

    const numericOriginalPrice =
      originalPrice === undefined ||
      originalPrice === null ||
      originalPrice === ""
        ? numericPrice
        : Number(originalPrice);

    const numericDuration =
      durationMinutes === undefined ||
      durationMinutes === null ||
      durationMinutes === ""
        ? undefined
        : Number(durationMinutes);

    const numericOrder =
      displayOrder !== undefined
        ? Number(displayOrder)
        : order !== undefined
        ? Number(order)
        : 0;

    if (
      Number.isNaN(numericPrice) ||
      numericPrice < 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Price must be a valid positive number.",
      });
    }

    if (
      Number.isNaN(numericOriginalPrice) ||
      numericOriginalPrice < 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Original price must be a valid positive number.",
      });
    }

    if (
      numericDuration !== undefined &&
      (
        Number.isNaN(numericDuration) ||
        numericDuration < 0
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Duration must be a valid positive number.",
      });
    }

    /* ------------------------------------------------------------
       Create
    ------------------------------------------------------------ */

    const createdBy =
      getAuthUserId(req);

    const createdByName =
      getAuthUserName(req);

    const serviceData = {
      name: finalName,

      title:
        title ||
        finalName,

      serviceName:
        serviceName ||
        finalName,

      slug: finalSlug,

      shortDescription:
        shortDescription || "",

      description:
        description || "",

      category:
        category || "",

      type:
        type || "",

      price:
        numericPrice,

      originalPrice:
        numericOriginalPrice,

      currency:
        currency || "INR",

      icon:
        icon || "",

      image:
        image || "",

      thumbnail:
        thumbnail || "",

      bannerImage:
        bannerImage || "",

      features:
        Array.isArray(features)
          ? features
          : [],

      benefits:
        Array.isArray(benefits)
          ? benefits
          : [],

      includes:
        Array.isArray(includes)
          ? includes
          : [],

      exclusions:
        Array.isArray(exclusions)
          ? exclusions
          : [],

      duration:
        duration || "",

      ...(numericDuration !== undefined
        ? {
            durationMinutes:
              numericDuration,
          }
        : {}),

      priceType:
        priceType || "fixed",

      isFeatured:
        Boolean(isFeatured),

      isActive:
        isActive !== undefined
          ? Boolean(isActive)
          : true,

      displayOrder:
        Number.isNaN(numericOrder)
          ? 0
          : numericOrder,

      order:
        Number.isNaN(numericOrder)
          ? 0
          : numericOrder,

      status:
        status || "active",

      metaTitle:
        metaTitle || "",

      metaDescription:
        metaDescription || "",

      keywords:
        Array.isArray(keywords)
          ? keywords
          : typeof keywords === "string"
          ? keywords
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean)
          : [],

      availability:
        availability || "",

      notes:
        notes || "",

      createdBy:
        createdBy || null,

      createdByName:
        createdByName || "",

      updatedBy:
        createdBy || null,

      updatedByName:
        createdByName || "",

      metadata:
        metadata || {},
    };

    const service =
      await Service.create(
        serviceData
      );

    const populatedService =
      await populateService(
        Service.findById(service._id)
      );

    await createActivityLog({
      req,

      action:
        "service_created",

      description:
        `Service "${getServiceName(service)}" was created.`,

      targetId:
        service._id,

      targetName:
        getServiceName(service),

      newValues:
        service.toObject(),
    });

    return res.status(201).json({
      success: true,
      message:
        "Service created successfully.",
      data:
        populatedService,
    });
  } catch (error) {
    console.error(
      "Create Service Error:",
      error
    );

    if (
      error?.code === 11000
    ) {
      return res.status(409).json({
        success: false,
        message:
          "A service with this name or slug already exists.",
        error:
          error.keyValue || null,
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Failed to create service.",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,
    });
  }
};

/* ================================================================
   GET SERVICES
================================================================ */

/**
 * GET /api/services
 *
 * Admin/SuperAdmin service list.
 */
export const getServices = async (
  req,
  res
) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to view services.",
      });
    }

    const {
      page = 1,
      limit = 20,
      search = "",
      category = "",
      type = "",
      status = "",
      isActive,
      isFeatured,
      includeDeleted = "false",
      sortBy = "displayOrder",
      sortOrder = "asc",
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

    /* ------------------------------------------------------------
       Deleted
    ------------------------------------------------------------ */

    if (
      includeDeleted !== "true"
    ) {
      query.isDeleted = {
        $ne: true,
      };
    }

    /* ------------------------------------------------------------
       Search
    ------------------------------------------------------------ */

    if (
      String(search).trim()
    ) {
      const searchRegex =
        new RegExp(
          String(search).trim(),
          "i"
        );

      query.$or = [
        {
          name: searchRegex,
        },
        {
          title: searchRegex,
        },
        {
          serviceName: searchRegex,
        },
        {
          slug: searchRegex,
        },
        {
          description: searchRegex,
        },
        {
          shortDescription:
            searchRegex,
        },
      ];
    }

    /* ------------------------------------------------------------
       Filters
    ------------------------------------------------------------ */

    if (category) {
      query.category =
        category;
    }

    if (type) {
      query.type = type;
    }

    if (status) {
      query.status = status;
    }

    if (
      isActive !== undefined &&
      isActive !== ""
    ) {
      query.isActive =
        isActive === "true";
    }

    if (
      isFeatured !== undefined &&
      isFeatured !== ""
    ) {
      query.isFeatured =
        isFeatured === "true";
    }

    /* ------------------------------------------------------------
       Sorting
    ------------------------------------------------------------ */

    const allowedSortFields = [
      "createdAt",
      "updatedAt",
      "name",
      "title",
      "price",
      "displayOrder",
      "order",
      "status",
    ];

    const safeSortBy =
      allowedSortFields.includes(
        sortBy
      )
        ? sortBy
        : "displayOrder";

    const safeSortOrder =
      String(sortOrder)
        .toLowerCase() === "desc"
        ? -1
        : 1;

    const sort = {
      [safeSortBy]:
        safeSortOrder,
    };

    /* ------------------------------------------------------------
       Query
    ------------------------------------------------------------ */

    const [
      services,
      total,
    ] = await Promise.all([
      populateService(
        Service.find(query)
          .sort(sort)
          .skip(skip)
          .limit(limitNumber)
          .lean()
      ),

      Service.countDocuments(
        query
      ),
    ]);

    const totalPages =
      Math.ceil(
        total / limitNumber
      );

    return res.status(200).json({
      success: true,

      data: services,

      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages,
        hasNextPage:
          pageNumber <
          totalPages,
        hasPreviousPage:
          pageNumber > 1,
      },
    });
  } catch (error) {
    console.error(
      "Get Services Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch services.",
    });
  }
};

/* ================================================================
   GET PUBLIC / ACTIVE SERVICES
================================================================ */

/**
 * GET /api/services/public
 *
 * Used by the public website / audit form.
 *
 * Does not require admin role.
 */
export const getPublicServices = async (
  req,
  res
) => {
  try {
    const {
      category = "",
      type = "",
      featured,
      search = "",
    } = req.query;

    const query = {
      isDeleted: {
        $ne: true,
      },

      isActive: true,
    };

    /**
     * Support both common status styles.
     *
     * If the Service schema has status,
     * active services will normally use "active".
     */
    query.$or = [
      {
        status: "active",
      },
      {
        status: {
          $exists: false,
        },
      },
    ];

    if (category) {
      query.category =
        category;
    }

    if (type) {
      query.type =
        type;
    }

    if (
      featured !== undefined &&
      featured !== ""
    ) {
      query.isFeatured =
        featured === "true";
    }

    if (
      String(search).trim()
    ) {
      const regex =
        new RegExp(
          String(search).trim(),
          "i"
        );

      query.$and = [
        {
          $or: [
            {
              name: regex,
            },
            {
              title: regex,
            },
            {
              serviceName: regex,
            },
            {
              description:
                regex,
            },
            {
              shortDescription:
                regex,
            },
          ],
        },
      ];
    }

    const services =
      await Service.find(query)
        .sort({
          displayOrder: 1,
          order: 1,
          createdAt: -1,
        })
        .lean();

    return res.status(200).json({
      success: true,
      data: services,
    });
  } catch (error) {
    console.error(
      "Get Public Services Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch public services.",
    });
  }
};

/* ================================================================
   GET SERVICE BY ID
================================================================ */

/**
 * GET /api/services/:id
 */
export const getServiceById = async (
  req,
  res
) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to view this service.",
      });
    }

    const { id } =
      req.params;

    if (
      !isValidObjectId(id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid service ID.",
      });
    }

    const service =
      await populateService(
        Service.findOne({
          _id: id,
        })
      );

    if (!service) {
      return res.status(404).json({
        success: false,
        message:
          "Service not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: service,
    });
  } catch (error) {
    console.error(
      "Get Service By ID Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch service.",
    });
  }
};

/* ================================================================
   GET SERVICE BY SLUG
================================================================ */

/**
 * GET /api/services/slug/:slug
 */
export const getServiceBySlug = async (
  req,
  res
) => {
  try {
    const {
      slug,
    } = req.params;

    if (!slug) {
      return res.status(400).json({
        success: false,
        message:
          "Service slug is required.",
      });
    }

    const service =
      await Service.findOne({
        slug: String(
          slug
        )
          .trim()
          .toLowerCase(),

        isDeleted: {
          $ne: true,
        },
      }).lean();

    if (!service) {
      return res.status(404).json({
        success: false,
        message:
          "Service not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: service,
    });
  } catch (error) {
    console.error(
      "Get Service By Slug Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch service.",
    });
  }
};

/* ================================================================
   UPDATE SERVICE
================================================================ */

/**
 * PUT /api/services/:id
 */
export const updateService = async (
  req,
  res
) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to update services.",
      });
    }

    const { id } =
      req.params;

    if (
      !isValidObjectId(id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid service ID.",
      });
    }

    const service =
      await Service.findById(id);

    if (!service) {
      return res.status(404).json({
        success: false,
        message:
          "Service not found.",
      });
    }

    const oldValues =
      service.toObject();

    const body =
      req.body || {};

    /* ------------------------------------------------------------
       Name
    ------------------------------------------------------------ */

    const incomingName =
      body.name ??
      body.title ??
      body.serviceName;

    if (
      incomingName !== undefined
    ) {
      const cleanName =
        String(
          incomingName
        ).trim();

      if (!cleanName) {
        return res.status(400).json({
          success: false,
          message:
            "Service name cannot be empty.",
        });
      }

      const duplicate =
        await Service.findOne({
          _id: {
            $ne: id,
          },

          $or: [
            {
              name: cleanName,
            },
            {
              title: cleanName,
            },
            {
              serviceName:
                cleanName,
            },
          ],

          isDeleted: {
            $ne: true,
          },
        });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message:
            "Another service with this name already exists.",
        });
      }

      service.name =
        cleanName;

      if (
        body.title === undefined
      ) {
        service.title =
          cleanName;
      }

      if (
        body.serviceName ===
        undefined
      ) {
        service.serviceName =
          cleanName;
      }
    }

    /* ------------------------------------------------------------
       Slug
    ------------------------------------------------------------ */

    if (
      body.slug !== undefined
    ) {
      service.slug =
        await createUniqueSlug(
          body.slug,
          id
        );
    } else if (
      incomingName !== undefined
    ) {
      service.slug =
        await createUniqueSlug(
          incomingName,
          id
        );
    }

    /* ------------------------------------------------------------
       Allowed fields
    ------------------------------------------------------------ */

    const stringFields = [
      "title",
      "serviceName",
      "shortDescription",
      "description",
      "category",
      "type",
      "currency",
      "icon",
      "image",
      "thumbnail",
      "bannerImage",
      "duration",
      "priceType",
      "status",
      "metaTitle",
      "metaDescription",
      "availability",
      "notes",
    ];

    stringFields.forEach(
      (field) => {
        if (
          body[field] !==
          undefined
        ) {
          service[field] =
            body[field];
        }
      }
    );

    /* ------------------------------------------------------------
       Numeric fields
    ------------------------------------------------------------ */

    if (
      body.price !==
      undefined
    ) {
      const value =
        Number(
          body.price
        );

      if (
        Number.isNaN(value) ||
        value < 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Price must be a valid positive number.",
        });
      }

      service.price =
        value;
    }

    if (
      body.originalPrice !==
      undefined
    ) {
      const value =
        Number(
          body.originalPrice
        );

      if (
        Number.isNaN(value) ||
        value < 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Original price must be a valid positive number.",
        });
      }

      service.originalPrice =
        value;
    }

    if (
      body.durationMinutes !==
      undefined
    ) {
      const value =
        Number(
          body.durationMinutes
        );

      if (
        Number.isNaN(value) ||
        value < 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Duration must be a valid positive number.",
        });
      }

      service.durationMinutes =
        value;
    }

    if (
      body.displayOrder !==
      undefined
    ) {
      service.displayOrder =
        Number(
          body.displayOrder
        );
    }

    if (
      body.order !==
      undefined
    ) {
      service.order =
        Number(
          body.order
        );
    }

    /* ------------------------------------------------------------
       Boolean fields
    ------------------------------------------------------------ */

    if (
      body.isActive !==
      undefined
    ) {
      service.isActive =
        Boolean(
          body.isActive
        );
    }

    if (
      body.isFeatured !==
      undefined
    ) {
      service.isFeatured =
        Boolean(
          body.isFeatured
        );
    }

    /* ------------------------------------------------------------
       Array fields
    ------------------------------------------------------------ */

    const arrayFields = [
      "features",
      "benefits",
      "includes",
      "exclusions",
    ];

    arrayFields.forEach(
      (field) => {
        if (
          body[field] !==
          undefined
        ) {
          service[field] =
            Array.isArray(
              body[field]
            )
              ? body[field]
              : [];
        }
      }
    );

    /* ------------------------------------------------------------
       Keywords
    ------------------------------------------------------------ */

    if (
      body.keywords !==
      undefined
    ) {
      if (
        Array.isArray(
          body.keywords
        )
      ) {
        service.keywords =
          body.keywords;
      } else if (
        typeof body.keywords ===
        "string"
      ) {
        service.keywords =
          body.keywords
            .split(",")
            .map(
              (item) =>
                item.trim()
            )
            .filter(Boolean);
      }
    }

    /* ------------------------------------------------------------
       Metadata
    ------------------------------------------------------------ */

    if (
      body.metadata !==
      undefined
    ) {
      service.metadata =
        body.metadata;
    }

    /* ------------------------------------------------------------
       Updated By
    ------------------------------------------------------------ */

    service.updatedBy =
      getAuthUserId(req) ||
      service.updatedBy ||
      null;

    service.updatedByName =
      getAuthUserName(req);

    await service.save();

    const updatedService =
      await populateService(
        Service.findById(
          service._id
        )
      );

    await createActivityLog({
      req,

      action:
        "service_updated",

      description:
        `Service "${getServiceName(service)}" was updated.`,

      targetId:
        service._id,

      targetName:
        getServiceName(service),

      oldValues,

      newValues:
        service.toObject(),
    });

    return res.status(200).json({
      success: true,
      message:
        "Service updated successfully.",
      data:
        updatedService,
    });
  } catch (error) {
    console.error(
      "Update Service Error:",
      error
    );

    if (
      error?.code === 11000
    ) {
      return res.status(409).json({
        success: false,
        message:
          "A service with this name or slug already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Failed to update service.",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,
    });
  }
};

/* ================================================================
   TOGGLE ACTIVE
================================================================ */

/**
 * PATCH /api/services/:id/toggle-active
 */
export const toggleServiceActive = async (
  req,
  res
) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to modify services.",
      });
    }

    const { id } =
      req.params;

    if (
      !isValidObjectId(id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid service ID.",
      });
    }

    const service =
      await Service.findById(id);

    if (!service) {
      return res.status(404).json({
        success: false,
        message:
          "Service not found.",
      });
    }

    const previousStatus =
      service.isActive;

    service.isActive =
      !Boolean(
        service.isActive
      );

    /**
     * Keep status synchronized where
     * the schema supports it.
     */
    if (
      service.schema.path(
        "status"
      )
    ) {
      service.status =
        service.isActive
          ? "active"
          : "inactive";
    }

    service.updatedBy =
      getAuthUserId(req) ||
      null;

    service.updatedByName =
      getAuthUserName(req);

    await service.save();

    await createActivityLog({
      req,

      action:
        "service_status_changed",

      description:
        `Service "${getServiceName(service)}" was ${
          service.isActive
            ? "activated"
            : "deactivated"
        }.`,

      targetId:
        service._id,

      targetName:
        getServiceName(service),

      oldValues: {
        isActive:
          previousStatus,
      },

      newValues: {
        isActive:
          service.isActive,
      },
    });

    return res.status(200).json({
      success: true,

      message:
        service.isActive
          ? "Service activated successfully."
          : "Service deactivated successfully.",

      data: service,
    });
  } catch (error) {
    console.error(
      "Toggle Service Active Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to update service status.",
    });
  }
};

/* ================================================================
   TOGGLE FEATURED
================================================================ */

/**
 * PATCH /api/services/:id/toggle-featured
 */
export const toggleServiceFeatured =
  async (
    req,
    res
  ) => {
    try {
      if (!isAdmin(req)) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to modify services.",
        });
      }

      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid service ID.",
        });
      }

      const service =
        await Service.findById(
          id
        );

      if (!service) {
        return res.status(404).json({
          success: false,
          message:
            "Service not found.",
        });
      }

      const previous =
        Boolean(
          service.isFeatured
        );

      service.isFeatured =
        !previous;

      service.updatedBy =
        getAuthUserId(req) ||
        null;

      service.updatedByName =
        getAuthUserName(req);

      await service.save();

      await createActivityLog({
        req,

        action:
          "service_featured_changed",

        description:
          `Service "${getServiceName(service)}" was ${
            service.isFeatured
              ? "marked as featured"
              : "removed from featured services"
          }. `,

        targetId:
          service._id,

        targetName:
          getServiceName(service),

        oldValues: {
          isFeatured:
            previous,
        },

        newValues: {
          isFeatured:
            service.isFeatured,
        },
      });

      return res.status(200).json({
        success: true,

        message:
          service.isFeatured
            ? "Service marked as featured."
            : "Service removed from featured services.",

        data: service,
      });
    } catch (error) {
      console.error(
        "Toggle Service Featured Error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to update featured status.",
      });
    }
  };

/* ================================================================
   DELETE SERVICE
================================================================ */

/**
 * DELETE /api/services/:id
 *
 * Soft delete.
 *
 * Only SuperAdmin can permanently/administratively remove
 * a service from the active service list.
 */
export const deleteService = async (
  req,
  res
) => {
  try {
    if (!isSuperAdmin(req)) {
      return res.status(403).json({
        success: false,
        message:
          "Only SuperAdmin can delete services.",
      });
    }

    const { id } =
      req.params;

    if (
      !isValidObjectId(id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid service ID.",
      });
    }

    const service =
      await Service.findById(id);

    if (!service) {
      return res.status(404).json({
        success: false,
        message:
          "Service not found.",
      });
    }

    if (
      service.isDeleted
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Service is already deleted.",
      });
    }

    service.isDeleted =
      true;

    service.deletedAt =
      new Date();

    service.isActive =
      false;

    if (
      service.schema.path(
        "status"
      )
    ) {
      service.status =
        "deleted";
    }

    service.updatedBy =
      getAuthUserId(req) ||
      null;

    service.updatedByName =
      getAuthUserName(req);

    await service.save();

    await createActivityLog({
      req,

      action:
        "service_deleted",

      description:
        `Service "${getServiceName(service)}" was deleted.`,

      targetId:
        service._id,

      targetName:
        getServiceName(service),

      oldValues: {
        isDeleted: false,
      },

      newValues: {
        isDeleted: true,
        deletedAt:
          service.deletedAt,
      },
    });

    return res.status(200).json({
      success: true,
      message:
        "Service deleted successfully.",
      data: service,
    });
  } catch (error) {
    console.error(
      "Delete Service Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to delete service.",
    });
  }
};

/* ================================================================
   RESTORE SERVICE
================================================================ */

/**
 * PATCH /api/services/:id/restore
 */
export const restoreService = async (
  req,
  res
) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to restore services.",
      });
    }

    const { id } =
      req.params;

    if (
      !isValidObjectId(id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid service ID.",
      });
    }

    const service =
      await Service.findById(id);

    if (!service) {
      return res.status(404).json({
        success: false,
        message:
          "Service not found.",
      });
    }

    if (
      !service.isDeleted
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Service is not deleted.",
      });
    }

    service.isDeleted =
      false;

    service.deletedAt =
      null;

    service.isActive =
      true;

    if (
      service.schema.path(
        "status"
      )
    ) {
      service.status =
        "active";
    }

    service.updatedBy =
      getAuthUserId(req) ||
      null;

    service.updatedByName =
      getAuthUserName(req);

    await service.save();

    await createActivityLog({
      req,

      action:
        "service_restored",

      description:
        `Service "${getServiceName(service)}" was restored.`,

      targetId:
        service._id,

      targetName:
        getServiceName(service),

      oldValues: {
        isDeleted: true,
      },

      newValues: {
        isDeleted: false,
      },
    });

    return res.status(200).json({
      success: true,
      message:
        "Service restored successfully.",
      data: service,
    });
  } catch (error) {
    console.error(
      "Restore Service Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to restore service.",
    });
  }
};

/* ================================================================
   SEARCH SERVICES
================================================================ */

/**
 * GET /api/services/search?q=
 */
export const searchServices = async (
  req,
  res
) => {
  try {
    const {
      q = "",
      limit = 10,
    } = req.query;

    const search =
      String(q).trim();

    if (!search) {
      return res.status(200).json({
        success: true,
        data: [],
      });
    }

    const limitNumber =
      Math.min(
        Math.max(
          Number(limit) || 10,
          1
        ),
        50
      );

    const regex =
      new RegExp(
        search,
        "i"
      );

    const services =
      await Service.find({
        isDeleted: {
          $ne: true,
        },

        $or: [
          {
            name: regex,
          },
          {
            title: regex,
          },
          {
            serviceName: regex,
          },
          {
            slug: regex,
          },
          {
            description:
              regex,
          },
        ],
      })
        .sort({
          isActive: -1,
          isFeatured: -1,
          displayOrder: 1,
          createdAt: -1,
        })
        .limit(limitNumber)
        .lean();

    return res.status(200).json({
      success: true,
      data: services,
    });
  } catch (error) {
    console.error(
      "Search Services Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to search services.",
    });
  }
};

/* ================================================================
   SERVICE STATS
================================================================ */

/**
 * GET /api/services/stats
 */
export const getServiceStats = async (
  req,
  res
) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to view service statistics.",
      });
    }

    const baseQuery = {
      isDeleted: {
        $ne: true,
      },
    };

    const [
      total,
      active,
      inactive,
      featured,
      deleted,
      categories,
      types,
      pricing,
    ] = await Promise.all([
      Service.countDocuments(
        baseQuery
      ),

      Service.countDocuments({
        ...baseQuery,
        isActive: true,
      }),

      Service.countDocuments({
        ...baseQuery,
        isActive: false,
      }),

      Service.countDocuments({
        ...baseQuery,
        isFeatured: true,
      }),

      Service.countDocuments({
        isDeleted: true,
      }),

      Service.aggregate([
        {
          $match:
            baseQuery,
        },

        {
          $group: {
            _id:
              "$category",

            count: {
              $sum: 1,
            },
          },
        },

        {
          $sort: {
            count: -1,
          },
        },
      ]),

      Service.aggregate([
        {
          $match:
            baseQuery,
        },

        {
          $group: {
            _id:
              "$type",

            count: {
              $sum: 1,
            },
          },
        },

        {
          $sort: {
            count: -1,
          },
        },
      ]),

      Service.aggregate([
        {
          $match:
            baseQuery,
        },

        {
          $group: {
            _id: null,

            averagePrice: {
              $avg: "$price",
            },

            minimumPrice: {
              $min: "$price",
            },

            maximumPrice: {
              $max: "$price",
            },
          },
        },
      ]),
    ]);

    return res.status(200).json({
      success: true,

      data: {
        total,
        active,
        inactive,
        featured,
        deleted,

        categories,

        types,

        pricing:
          pricing?.[0] || {
            averagePrice: 0,
            minimumPrice: 0,
            maximumPrice: 0,
          },
      },
    });
  } catch (error) {
    console.error(
      "Get Service Stats Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch service statistics.",
    });
  }
};

/* ================================================================
   UPDATE SERVICE ORDER
================================================================ */

/**
 * PATCH /api/services/:id/order
 *
 * Useful for drag/drop service ordering.
 */
export const updateServiceOrder =
  async (
    req,
    res
  ) => {
    try {
      if (!isAdmin(req)) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to reorder services.",
        });
      }

      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid service ID.",
        });
      }

      const {
        displayOrder,
        order,
      } = req.body || {};

      const finalOrder =
        displayOrder !==
        undefined
          ? Number(
              displayOrder
            )
          : Number(order);

      if (
        Number.isNaN(
          finalOrder
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "A valid order number is required.",
        });
      }

      const service =
        await Service.findById(id);

      if (!service) {
        return res.status(404).json({
          success: false,
          message:
            "Service not found.",
        });
      }

      const oldOrder =
        service.displayOrder;

      service.displayOrder =
        finalOrder;

      service.order =
        finalOrder;

      service.updatedBy =
        getAuthUserId(req) ||
        null;

      service.updatedByName =
        getAuthUserName(req);

      await service.save();

      await createActivityLog({
        req,

        action:
          "service_order_updated",

        description:
          `Display order for "${getServiceName(service)}" was changed.`,

        targetId:
          service._id,

        targetName:
          getServiceName(service),

        oldValues: {
          displayOrder:
            oldOrder,
        },

        newValues: {
          displayOrder:
            finalOrder,
        },
      });

      return res.status(200).json({
        success: true,

        message:
          "Service order updated successfully.",

        data: service,
      });
    } catch (error) {
      console.error(
        "Update Service Order Error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to update service order.",
      });
    }
  };

/* ================================================================
   BULK UPDATE STATUS
================================================================ */

/**
 * PATCH /api/services/bulk-status
 *
 * Body:
 * {
 *   ids: ["id1", "id2"],
 *   isActive: true
 * }
 */
export const bulkUpdateServiceStatus =
  async (
    req,
    res
  ) => {
    try {
      if (!isAdmin(req)) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to modify services.",
        });
      }

      const {
        ids,
        isActive,
      } =
        req.body || {};

      if (
        !Array.isArray(ids) ||
        ids.length === 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Please provide at least one service ID.",
        });
      }

      if (
        typeof isActive !==
        "boolean"
      ) {
        return res.status(400).json({
          success: false,
          message:
            "isActive must be true or false.",
        });
      }

      const validIds =
        ids.filter(
          (id) =>
            isValidObjectId(
              id
            )
        );

      if (
        validIds.length === 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "No valid service IDs were provided.",
        });
      }

      const update = {
        isActive,

        updatedBy:
          getAuthUserId(req) ||
          null,

        updatedByName:
          getAuthUserName(req),
      };

      /**
       * Only update status when that field exists.
       */
      if (
        Service.schema.path(
          "status"
        )
      ) {
        update.status =
          isActive
            ? "active"
            : "inactive";
      }

      const result =
        await Service.updateMany(
          {
            _id: {
              $in: validIds,
            },

            isDeleted: {
              $ne: true,
            },
          },
          {
            $set: update,
          }
        );

      await createActivityLog({
        req,

        action:
          "services_bulk_status_updated",

        description:
          `${result.modifiedCount} service(s) were ${
            isActive
              ? "activated"
              : "deactivated"
          }. `,

        metadata: {
          serviceIds:
            validIds,

          isActive,

          modifiedCount:
            result.modifiedCount,
        },
      });

      return res.status(200).json({
        success: true,

        message:
          `${result.modifiedCount} service(s) updated successfully.`,

        data: {
          matchedCount:
            result.matchedCount,

          modifiedCount:
            result.modifiedCount,
        },
      });
    } catch (error) {
      console.error(
        "Bulk Update Service Status Error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to update services.",
      });
    }
  };

/* ================================================================
   EXPORT DEFAULT
================================================================ */

export default {
  createService,
  getServices,
  getPublicServices,
  getServiceById,
  getServiceBySlug,
  updateService,
  toggleServiceActive,
  toggleServiceFeatured,
  deleteService,
  restoreService,
  searchServices,
  getServiceStats,
  updateServiceOrder,
  bulkUpdateServiceStatus,
};