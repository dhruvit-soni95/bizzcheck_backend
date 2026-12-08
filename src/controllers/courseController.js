// backend/controllers/courseController.js

import mongoose from "mongoose";

import Course from "../models/Course.js";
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

  return user?._id || user?.id || null;
};

const getUserRole = (req) => {
  const user = getAuthUser(req);

  return user?.role || user?.userRole || null;
};

const getUserName = (user) => {
  if (!user) return "System";

  return (
    user.name ||
    user.fullName ||
    `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
    user.email ||
    "User"
  );
};

const isAdminRole = (role) => {
  return role === "superadmin" || role === "admin";
};

const isSuperadmin = (role) => {
  // Admins have the same operational powers as SuperAdmin (except user management).
  return role === "superadmin" || role === "admin";
};

const validObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

/* =========================================================
   SLUG GENERATOR
========================================================= */

const slugify = (value = "") => {
  return value
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

const generateUniqueSlug = async (title, excludeId = null) => {
  const baseSlug = slugify(title);

  if (!baseSlug) {
    throw new Error("A valid course title is required to generate slug.");
  }

  let slug = baseSlug;
  let counter = 1;

  while (true) {
    const query = {
      slug,
    };

    if (excludeId && validObjectId(excludeId)) {
      query._id = { $ne: excludeId };
    }

    const existing = await Course.findOne(query).select("_id").lean();

    if (!existing) {
      return slug;
    }

    counter += 1;
    slug = `${baseSlug}-${counter}`;
  }
};

/* =========================================================
   COURSE NUMBER
========================================================= */

const generateCourseNumber = async () => {
  const year = new Date().getFullYear();

  const lastCourse = await Course.findOne({
    courseNumber: new RegExp(`^COURSE-${year}-`),
  })
    .sort({ createdAt: -1 })
    .select("courseNumber")
    .lean();

  let nextNumber = 1;

  if (lastCourse?.courseNumber) {
    const match = lastCourse.courseNumber.match(
      new RegExp(`^COURSE-${year}-(\\d+)$`)
    );

    if (match) {
      nextNumber = Number(match[1]) + 1;
    }
  }

  return `COURSE-${year}-${String(nextNumber).padStart(5, "0")}`;
};

/* =========================================================
   ACTIVITY LOG
========================================================= */

const createActivityLog = async ({
  req,
  action,
  description,
  category = "system",
  targetType = "Course",
  targetId = null,
  targetName = null,
  oldValues = null,
  newValues = null,
  status = "success",
  errorMessage = null,
  metadata = {},
}) => {
  try {
    const user = getAuthUser(req);
    const role = getUserRole(req);

    if (!user || !role) {
      return;
    }

    await ActivityLog.create({
      user: user._id || user.id,
      userName: getUserName(user),
      userEmail: user.email,
      userRole: role,

      action,
      category,

      description,

      targetType,
      targetId,
      targetName,

      oldValues,
      newValues,

      metadata,

      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        null,

      userAgent: req.headers["user-agent"] || null,

      method: req.method || "OTHER",
      endpoint: req.originalUrl || req.url || null,

      status,
      errorMessage,
    });
  } catch (error) {
    console.error("Activity log error:", error.message);
  }
};

/* =========================================================
   NOTIFICATION
========================================================= */

const createNotification = async ({
  recipient,
  type,
  category = "course",
  title,
  message,
  actionUrl = null,
  actionLabel = null,
  priority = "normal",
  relatedType = "Course",
  relatedId = null,
  relatedName = null,
  createdBy = null,
}) => {
  try {
    if (!recipient) return null;

    const recipientUser = await User.findById(recipient)
      .select("name firstName lastName email role")
      .lean();

    if (!recipientUser) return null;

    const notificationNumber = `NOT-${Date.now()}-${Math.floor(
      Math.random() * 10000
    )}`;

    return await Notification.create({
      notificationNumber,

      recipient: recipientUser._id,
      recipientName: getUserName(recipientUser),
      recipientRole: recipientUser.role,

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

      createdBy: createdBy || null,
    });
  } catch (error) {
    console.error("Notification creation error:", error.message);
    return null;
  }
};

/* =========================================================
   POPULATE COURSE
========================================================= */

const populateCourse = (query) => {
  return query
    .populate({
      path: "instructor",
      select: "name firstName lastName email role profileImage avatar",
    })
    .populate({
      path: "createdBy",
      select: "name firstName lastName email role",
    })
    .populate({
      path: "updatedBy",
      select: "name firstName lastName email role",
    });
};

/* =========================================================
   CREATE COURSE
========================================================= */

export const createCourse = async (req, res) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Only admins and superadmins can create courses.",
      });
    }

    const {
      title,
      slug,
      shortTitle,
      shortDescription,
      description,
      category,
      tags,
      level,
      type,
      price,
      originalPrice,
      currency,
      thumbnail,
      bannerImage,
      instructor,
      modules,
      requirements,
      learningOutcomes,
      certificateAvailable,
      certificateName,
      enrollmentEnabled,
      maxStudents,
      status,
      isFeatured,
      isActive,
      metaTitle,
      metaDescription,
      keywords,
      metadata,
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Course title is required.",
      });
    }

    let finalSlug;

    if (slug && slug.trim()) {
      finalSlug = await generateUniqueSlug(slug);
    } else {
      finalSlug = await generateUniqueSlug(title);
    }

    const courseNumber = await generateCourseNumber();

    let instructorData = {};

    if (instructor) {
      const instructorId =
        typeof instructor === "object"
          ? instructor._id || instructor.id
          : instructor;

      if (instructorId && validObjectId(instructorId)) {
        const instructorUser = await User.findById(instructorId)
          .select("name firstName lastName email profileImage avatar role")
          .lean();

        if (!instructorUser) {
          return res.status(400).json({
            success: false,
            message: "Selected instructor was not found.",
          });
        }

        instructorData = {
          instructor: instructorUser._id,
          instructorName: getUserName(instructorUser),
        };

        if (instructorUser.profileImage || instructorUser.avatar) {
          instructorData.instructorImage =
            instructorUser.profileImage || instructorUser.avatar;
        }
      }
    }

    const course = await Course.create({
      courseNumber,

      title: title.trim(),
      slug: finalSlug,

      shortTitle,
      shortDescription,
      description,

      category,
      tags: Array.isArray(tags) ? tags : [],

      level: level || "all",
      type: type || "free",

      price: type === "free" ? 0 : Number(price || 0),
      originalPrice:
        type === "free" ? 0 : Number(originalPrice || price || 0),

      currency: currency || "INR",

      thumbnail,
      bannerImage,

      ...instructorData,

      modules: Array.isArray(modules) ? modules : [],

      requirements: Array.isArray(requirements) ? requirements : [],
      learningOutcomes: Array.isArray(learningOutcomes)
        ? learningOutcomes
        : [],

      certificateAvailable:
        certificateAvailable !== undefined
          ? Boolean(certificateAvailable)
          : false,

      certificateName,

      enrollmentEnabled:
        enrollmentEnabled !== undefined
          ? Boolean(enrollmentEnabled)
          : true,

      maxStudents:
        maxStudents !== undefined && maxStudents !== null
          ? Number(maxStudents)
          : null,

      enrollmentCount: 0,

      status: status || "draft",

      isFeatured: Boolean(isFeatured),
      isActive: isActive !== undefined ? Boolean(isActive) : true,

      metaTitle,
      metaDescription,

      keywords: Array.isArray(keywords) ? keywords : [],

      createdBy: userId,

      createdByName: getUserName(getAuthUser(req)),

      metadata: metadata || {},
    });

    await createActivityLog({
      req,
      action: "course_created",
      description: `Created course "${course.title}".`,
      category: "system",
      targetType: "Course",
      targetId: course._id,
      targetName: course.title,
      newValues: {
        courseNumber: course.courseNumber,
        title: course.title,
        status: course.status,
        type: course.type,
      },
    });

    /*
     * Notify other admins/superadmins.
     */
    try {
      const users = await User.find({
        _id: { $ne: userId },
        role: { $in: ["superadmin", "admin"] },
        status: "active",
        isDeleted: false,
      })
        .select("_id")
        .lean();

      await Promise.all(
        users.map((user) =>
          createNotification({
            recipient: user._id,
            type: "course_published",
            category: "course",
            title: "New Course Created",
            message: `A new course "${course.title}" has been created.`,
            actionUrl: `/admin/courses/${course._id}`,
            actionLabel: "View Course",
            priority: "normal",
            relatedType: "Course",
            relatedId: course._id,
            relatedName: course.title,
            createdBy: userId,
          })
        )
      );
    } catch (notificationError) {
      console.error(
        "Course creation notification error:",
        notificationError.message
      );
    }

    const populatedCourse = await populateCourse(
      Course.findById(course._id)
    );

    return res.status(201).json({
      success: true,
      message: "Course created successfully.",
      data: populatedCourse,
    });
  } catch (error) {
    console.error("createCourse error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Course number or slug already exists.",
        error: error.keyValue,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create course.",
      error: error.message,
    });
  }
};

/* =========================================================
   GET ALL COURSES
========================================================= */

export const getCourses = async (req, res) => {
  try {
    const role = getUserRole(req);

    const {
      page = 1,
      limit = 10,
      search,
      category,
      level,
      type,
      status,
      isFeatured,
      isActive,
      instructor,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = req.query;

    const pageNumber = Math.max(Number(page), 1);
    const limitNumber = Math.min(Math.max(Number(limit), 1), 100);
    const skip = (pageNumber - 1) * limitNumber;

    const query = {};

    /*
     * Public users only see published + active courses.
     */
    if (!isAdminRole(role)) {
      query.status = "published";
      query.isActive = true;
    } else {
      if (status) query.status = status;

      if (isActive !== undefined) {
        query.isActive = isActive === "true";
      }
    }

    if (category) {
      query.category = category;
    }

    if (level) {
      query.level = level;
    }

    if (type) {
      query.type = type;
    }

    if (isFeatured !== undefined) {
      query.isFeatured = isFeatured === "true";
    }

    if (instructor && validObjectId(instructor)) {
      query.instructor = instructor;
    }

    if (search && search.trim()) {
      query.$or = [
        {
          title: {
            $regex: search.trim(),
            $options: "i",
          },
        },
        {
          shortTitle: {
            $regex: search.trim(),
            $options: "i",
          },
        },
        {
          shortDescription: {
            $regex: search.trim(),
            $options: "i",
          },
        },
        {
          courseNumber: {
            $regex: search.trim(),
            $options: "i",
          },
        },
        {
          category: {
            $regex: search.trim(),
            $options: "i",
          },
        },
        {
          tags: {
            $regex: search.trim(),
            $options: "i",
          },
        },
      ];
    }

    const sort = {};

    const allowedSortFields = [
      "createdAt",
      "updatedAt",
      "title",
      "courseNumber",
      "enrollmentCount",
      "price",
      "publishedAt",
    ];

    const safeSortField = allowedSortFields.includes(sortBy)
      ? sortBy
      : "createdAt";

    sort[safeSortField] = sortOrder === "asc" ? 1 : -1;

    const [courses, total] = await Promise.all([
      populateCourse(
        Course.find(query)
          .sort(sort)
          .skip(skip)
          .limit(limitNumber)
          .lean()
      ),
      Course.countDocuments(query),
    ]);

    return res.status(200).json({
      success: true,
      data: courses,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
        hasNextPage: pageNumber < Math.ceil(total / limitNumber),
        hasPreviousPage: pageNumber > 1,
      },
    });
  } catch (error) {
    console.error("getCourses error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch courses.",
      error: error.message,
    });
  }
};

/* =========================================================
   GET PUBLISHED COURSES
========================================================= */

export const getPublishedCourses = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 12,
      category,
      level,
      type,
      featured,
      search,
    } = req.query;

    const pageNumber = Math.max(Number(page), 1);
    const limitNumber = Math.min(Math.max(Number(limit), 1), 100);
    const skip = (pageNumber - 1) * limitNumber;

    const query = {
      status: "published",
      isActive: true,
    };

    if (category) {
      query.category = category;
    }

    if (level) {
      query.level = level;
    }

    if (type) {
      query.type = type;
    }

    if (featured !== undefined) {
      query.isFeatured = featured === "true";
    }

    if (search && search.trim()) {
      query.$or = [
        {
          title: {
            $regex: search.trim(),
            $options: "i",
          },
        },
        {
          shortTitle: {
            $regex: search.trim(),
            $options: "i",
          },
        },
        {
          shortDescription: {
            $regex: search.trim(),
            $options: "i",
          },
        },
        {
          tags: {
            $regex: search.trim(),
            $options: "i",
          },
        },
      ];
    }

    const [courses, total] = await Promise.all([
      populateCourse(
        Course.find(query)
          .sort({
            isFeatured: -1,
            publishedAt: -1,
            createdAt: -1,
          })
          .skip(skip)
          .limit(limitNumber)
          .lean()
      ),
      Course.countDocuments(query),
    ]);

    return res.status(200).json({
      success: true,
      data: courses,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
      },
    });
  } catch (error) {
    console.error("getPublishedCourses error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch published courses.",
      error: error.message,
    });
  }
};

/* =========================================================
   GET COURSE BY ID
========================================================= */

export const getCourseById = async (req, res) => {
  try {
    const { id } = req.params;
    const role = getUserRole(req);

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await populateCourse(
      Course.findById(id)
    );

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    /*
     * Public users cannot access drafts,
     * archived or inactive courses.
     */
    if (
      !isAdminRole(role) &&
      (course.status !== "published" || !course.isActive)
    ) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: course,
    });
  } catch (error) {
    console.error("getCourseById error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch course.",
      error: error.message,
    });
  }
};

/* =========================================================
   GET COURSE BY SLUG
========================================================= */

export const getCourseBySlug = async (req, res) => {
  try {
    const { slug } = req.params;
    const role = getUserRole(req);

    if (!slug) {
      return res.status(400).json({
        success: false,
        message: "Course slug is required.",
      });
    }

    const course = await populateCourse(
      Course.findOne({
        slug: slug.toLowerCase(),
      })
    );

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    if (
      !isAdminRole(role) &&
      (course.status !== "published" || !course.isActive)
    ) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: course,
    });
  } catch (error) {
    console.error("getCourseBySlug error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch course.",
      error: error.message,
    });
  }
};

/* =========================================================
   UPDATE COURSE
========================================================= */

export const updateCourse = async (req, res) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Only admins and superadmins can update courses.",
      });
    }

    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    const oldValues = {
      title: course.title,
      slug: course.slug,
      status: course.status,
      type: course.type,
      price: course.price,
      isFeatured: course.isFeatured,
      isActive: course.isActive,
      enrollmentEnabled: course.enrollmentEnabled,
    };

    const allowedFields = [
      "title",
      "shortTitle",
      "shortDescription",
      "description",
      "category",
      "tags",
      "level",
      "type",
      "price",
      "originalPrice",
      "currency",
      "thumbnail",
      "bannerImage",
      "modules",
      "requirements",
      "learningOutcomes",
      "certificateAvailable",
      "certificateName",
      "enrollmentEnabled",
      "maxStudents",
      "status",
      "isFeatured",
      "isActive",
      "metaTitle",
      "metaDescription",
      "keywords",
      "metadata",
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        course[field] = req.body[field];
      }
    }

    /*
     * Slug update.
     */
    if (req.body.slug !== undefined) {
      course.slug = await generateUniqueSlug(req.body.slug, id);
    } else if (
      req.body.title &&
      req.body.title.trim() !== course.title
    ) {
      course.slug = await generateUniqueSlug(req.body.title, id);
    }

    /*
     * Instructor update.
     */
    if (req.body.instructor !== undefined) {
      const instructorId =
        typeof req.body.instructor === "object"
          ? req.body.instructor._id || req.body.instructor.id
          : req.body.instructor;

      if (instructorId === null || instructorId === "") {
        course.instructor = undefined;
        course.instructorName = undefined;
        course.instructorBio = undefined;
        course.instructorImage = undefined;
      } else {
        if (!validObjectId(instructorId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid instructor ID.",
          });
        }

        const instructorUser = await User.findById(instructorId)
          .select("name firstName lastName email profileImage avatar")
          .lean();

        if (!instructorUser) {
          return res.status(404).json({
            success: false,
            message: "Instructor not found.",
          });
        }

        course.instructor = instructorUser._id;
        course.instructorName = getUserName(instructorUser);

        if (instructorUser.profileImage || instructorUser.avatar) {
          course.instructorImage =
            instructorUser.profileImage || instructorUser.avatar;
        }
      }
    }

    /*
     * Free courses cannot have a price.
     */
    if (course.type === "free") {
      course.price = 0;
      course.originalPrice = 0;
    } else {
      course.price = Number(course.price || 0);
      course.originalPrice = Number(
        course.originalPrice || course.price || 0
      );
    }

    course.updatedBy = userId;
    course.updatedByName = getUserName(getAuthUser(req));

    await course.save();

    await createActivityLog({
      req,
      action: "course_updated",
      description: `Updated course "${course.title}".`,
      category: "system",
      targetType: "Course",
      targetId: course._id,
      targetName: course.title,
      oldValues,
      newValues: {
        title: course.title,
        slug: course.slug,
        status: course.status,
        type: course.type,
        price: course.price,
        isFeatured: course.isFeatured,
        isActive: course.isActive,
        enrollmentEnabled: course.enrollmentEnabled,
      },
    });

    const populatedCourse = await populateCourse(
      Course.findById(course._id)
    );

    return res.status(200).json({
      success: true,
      message: "Course updated successfully.",
      data: populatedCourse,
    });
  } catch (error) {
    console.error("updateCourse error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Course slug or course number already exists.",
        error: error.keyValue,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update course.",
      error: error.message,
    });
  }
};

/* =========================================================
   PUBLISH COURSE
========================================================= */

export const publishCourse = async (req, res) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Only admins and superadmins can publish courses.",
      });
    }

    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    if (!course.title || !course.description) {
      return res.status(400).json({
        success: false,
        message:
          "Course must have a title and description before publishing.",
      });
    }

    if (!course.modules || course.modules.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Add at least one module before publishing the course.",
      });
    }

    course.status = "published";
    course.isActive = true;
    course.updatedBy = userId;
    course.updatedByName = getUserName(getAuthUser(req));

    await course.save();

    await createActivityLog({
      req,
      action: "course_published",
      description: `Published course "${course.title}".`,
      category: "system",
      targetType: "Course",
      targetId: course._id,
      targetName: course.title,
      newValues: {
        status: course.status,
        publishedAt: course.publishedAt,
      },
    });

    /*
     * Notify admins/superadmins except current user.
     */
    try {
      const users = await User.find({
        _id: { $ne: userId },
        role: { $in: ["superadmin", "admin"] },
        status: "active",
        isDeleted: false,
      })
        .select("_id")
        .lean();

      await Promise.all(
        users.map((user) =>
          createNotification({
            recipient: user._id,
            type: "course_published",
            category: "course",
            title: "Course Published",
            message: `Course "${course.title}" has been published.`,
            actionUrl: `/admin/courses/${course._id}`,
            actionLabel: "View Course",
            priority: "normal",
            relatedType: "Course",
            relatedId: course._id,
            relatedName: course.title,
            createdBy: userId,
          })
        )
      );
    } catch (notificationError) {
      console.error(
        "Course publish notification error:",
        notificationError.message
      );
    }

    return res.status(200).json({
      success: true,
      message: "Course published successfully.",
      data: course,
    });
  } catch (error) {
    console.error("publishCourse error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to publish course.",
      error: error.message,
    });
  }
};

/* =========================================================
   UNPUBLISH COURSE
========================================================= */

export const unpublishCourse = async (req, res) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Only admins and superadmins can unpublish courses.",
      });
    }

    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    course.status = "draft";
    course.updatedBy = userId;
    course.updatedByName = getUserName(getAuthUser(req));

    await course.save();

    await createActivityLog({
      req,
      action: "course_unpublished",
      description: `Unpublished course "${course.title}".`,
      category: "system",
      targetType: "Course",
      targetId: course._id,
      targetName: course.title,
    });

    return res.status(200).json({
      success: true,
      message: "Course unpublished successfully.",
      data: course,
    });
  } catch (error) {
    console.error("unpublishCourse error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to unpublish course.",
      error: error.message,
    });
  }
};

/* =========================================================
   ARCHIVE COURSE
========================================================= */

export const archiveCourse = async (req, res) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Only admins and superadmins can archive courses.",
      });
    }

    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    course.status = "archived";
    course.isActive = false;
    course.updatedBy = userId;
    course.updatedByName = getUserName(getAuthUser(req));

    await course.save();

    await createActivityLog({
      req,
      action: "course_archived",
      description: `Archived course "${course.title}".`,
      category: "system",
      targetType: "Course",
      targetId: course._id,
      targetName: course.title,
    });

    return res.status(200).json({
      success: true,
      message: "Course archived successfully.",
      data: course,
    });
  } catch (error) {
    console.error("archiveCourse error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to archive course.",
      error: error.message,
    });
  }
};

/* =========================================================
   RESTORE COURSE
========================================================= */

export const restoreCourse = async (req, res) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Only admins and superadmins can restore courses.",
      });
    }

    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    course.status = "draft";
    course.isActive = true;
    course.updatedBy = userId;
    course.updatedByName = getUserName(getAuthUser(req));

    await course.save();

    await createActivityLog({
      req,
      action: "course_restored",
      description: `Restored course "${course.title}".`,
      category: "system",
      targetType: "Course",
      targetId: course._id,
      targetName: course.title,
    });

    return res.status(200).json({
      success: true,
      message: "Course restored successfully.",
      data: course,
    });
  } catch (error) {
    console.error("restoreCourse error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to restore course.",
      error: error.message,
    });
  }
};

/* =========================================================
   FEATURE / UNFEATURE COURSE
========================================================= */

export const toggleFeaturedCourse = async (req, res) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Only admins and superadmins can feature courses.",
      });
    }

    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    course.isFeatured = !course.isFeatured;
    course.updatedBy = userId;
    course.updatedByName = getUserName(getAuthUser(req));

    await course.save();

    await createActivityLog({
      req,
      action: course.isFeatured
        ? "course_featured"
        : "course_unfeatured",
      description: `${
        course.isFeatured ? "Featured" : "Removed from featured"
      } course "${course.title}".`,
      category: "system",
      targetType: "Course",
      targetId: course._id,
      targetName: course.title,
      newValues: {
        isFeatured: course.isFeatured,
      },
    });

    return res.status(200).json({
      success: true,
      message: course.isFeatured
        ? "Course marked as featured."
        : "Course removed from featured.",
      data: course,
    });
  } catch (error) {
    console.error("toggleFeaturedCourse error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update featured status.",
      error: error.message,
    });
  }
};

/* =========================================================
   ACTIVATE / DEACTIVATE COURSE
========================================================= */

export const toggleCourseActive = async (req, res) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Only admins and superadmins can change course status.",
      });
    }

    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    course.isActive = !course.isActive;
    course.updatedBy = userId;
    course.updatedByName = getUserName(getAuthUser(req));

    await course.save();

    await createActivityLog({
      req,
      action: course.isActive
        ? "course_activated"
        : "course_deactivated",
      description: `${
        course.isActive ? "Activated" : "Deactivated"
      } course "${course.title}".`,
      category: "system",
      targetType: "Course",
      targetId: course._id,
      targetName: course.title,
    });

    return res.status(200).json({
      success: true,
      message: course.isActive
        ? "Course activated successfully."
        : "Course deactivated successfully.",
      data: course,
    });
  } catch (error) {
    console.error("toggleCourseActive error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update course active status.",
      error: error.message,
    });
  }
};

/* =========================================================
   INCREMENT ENROLLMENT
========================================================= */

export const incrementEnrollment = async (req, res) => {
  try {
    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    if (course.status !== "published" || !course.isActive) {
      return res.status(400).json({
        success: false,
        message: "This course is not currently available.",
      });
    }

    if (!course.enrollmentEnabled) {
      return res.status(400).json({
        success: false,
        message: "Enrollment is disabled for this course.",
      });
    }

    if (
      course.maxStudents &&
      course.enrollmentCount >= course.maxStudents
    ) {
      return res.status(400).json({
        success: false,
        message: "This course has reached its maximum enrollment.",
      });
    }

    course.enrollmentCount =
      Number(course.enrollmentCount || 0) + 1;

    await course.save();

    return res.status(200).json({
      success: true,
      message: "Enrollment count updated successfully.",
      data: {
        enrollmentCount: course.enrollmentCount,
        maxStudents: course.maxStudents,
      },
    });
  } catch (error) {
    console.error("incrementEnrollment error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update enrollment.",
      error: error.message,
    });
  }
};

/* =========================================================
   DECREMENT ENROLLMENT
========================================================= */

export const decrementEnrollment = async (req, res) => {
  try {
    const role = getUserRole(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Only admins and superadmins can modify enrollment.",
      });
    }

    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    course.enrollmentCount = Math.max(
      Number(course.enrollmentCount || 0) - 1,
      0
    );

    await course.save();

    return res.status(200).json({
      success: true,
      message: "Enrollment count updated successfully.",
      data: {
        enrollmentCount: course.enrollmentCount,
      },
    });
  } catch (error) {
    console.error("decrementEnrollment error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update enrollment.",
      error: error.message,
    });
  }
};

/* =========================================================
   COURSE STATS
========================================================= */

export const getCourseStats = async (req, res) => {
  try {
    const role = getUserRole(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Only admins and superadmins can view course statistics.",
      });
    }

    const [
      totalCourses,
      publishedCourses,
      draftCourses,
      archivedCourses,
      activeCourses,
      inactiveCourses,
      featuredCourses,
      freeCourses,
      paidCourses,
      enrollmentResult,
      categoryStats,
      levelStats,
      monthlyCourses,
    ] = await Promise.all([
      Course.countDocuments(),

      Course.countDocuments({
        status: "published",
      }),

      Course.countDocuments({
        status: "draft",
      }),

      Course.countDocuments({
        status: "archived",
      }),

      Course.countDocuments({
        isActive: true,
      }),

      Course.countDocuments({
        isActive: false,
      }),

      Course.countDocuments({
        isFeatured: true,
      }),

      Course.countDocuments({
        type: "free",
      }),

      Course.countDocuments({
        type: "paid",
      }),

      Course.aggregate([
        {
          $group: {
            _id: null,
            totalEnrollments: {
              $sum: {
                $ifNull: ["$enrollmentCount", 0],
              },
            },
            totalRevenuePotential: {
              $sum: {
                $multiply: [
                  {
                    $ifNull: ["$price", 0],
                  },
                  {
                    $ifNull: ["$enrollmentCount", 0],
                  },
                ],
              },
            },
          },
        },
      ]),

      Course.aggregate([
        {
          $group: {
            _id: {
              $ifNull: ["$category", "Uncategorized"],
            },
            count: {
              $sum: 1,
            },
            enrollments: {
              $sum: {
                $ifNull: ["$enrollmentCount", 0],
              },
            },
          },
        },
        {
          $sort: {
            count: -1,
          },
        },
      ]),

      Course.aggregate([
        {
          $group: {
            _id: {
              $ifNull: ["$level", "all"],
            },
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

      Course.aggregate([
        {
          $match: {
            createdAt: {
              $gte: new Date(
                new Date().setMonth(new Date().getMonth() - 11)
              ),
            },
          },
        },
        {
          $group: {
            _id: {
              year: {
                $year: "$createdAt",
              },
              month: {
                $month: "$createdAt",
              },
            },
            count: {
              $sum: 1,
            },
          },
        },
        {
          $sort: {
            "_id.year": 1,
            "_id.month": 1,
          },
        },
      ]),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        overview: {
          totalCourses,
          publishedCourses,
          draftCourses,
          archivedCourses,
          activeCourses,
          inactiveCourses,
          featuredCourses,
          freeCourses,
          paidCourses,
        },

        enrollment: {
          totalEnrollments:
            enrollmentResult[0]?.totalEnrollments || 0,

          totalRevenuePotential:
            enrollmentResult[0]?.totalRevenuePotential || 0,
        },

        categories: categoryStats,

        levels: levelStats,

        monthly: monthlyCourses,
      },
    });
  } catch (error) {
    console.error("getCourseStats error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch course statistics.",
      error: error.message,
    });
  }
};

/* =========================================================
   DELETE COURSE
========================================================= */

export const deleteCourse = async (req, res) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    /*
     * Only superadmin can permanently delete courses.
     */
    if (!isSuperadmin(role)) {
      return res.status(403).json({
        success: false,
        message: "Only superadmin can permanently delete courses.",
      });
    }

    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    const courseData = {
      courseNumber: course.courseNumber,
      title: course.title,
      slug: course.slug,
    };

    await Course.findByIdAndDelete(id);

    await createActivityLog({
      req,
      action: "course_deleted",
      description: `Permanently deleted course "${courseData.title}".`,
      category: "system",
      targetType: "Course",
      targetId: id,
      targetName: courseData.title,
      oldValues: courseData,
      newValues: null,
    });

    return res.status(200).json({
      success: true,
      message: "Course deleted permanently.",
    });
  } catch (error) {
    console.error("deleteCourse error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete course.",
      error: error.message,
    });
  }
};

/* =========================================================
   EXPORT
========================================================= */

export default {
  createCourse,
  getCourses,
  getPublishedCourses,
  getCourseById,
  getCourseBySlug,
  updateCourse,
  publishCourse,
  unpublishCourse,
  archiveCourse,
  restoreCourse,
  toggleFeaturedCourse,
  toggleCourseActive,
  incrementEnrollment,
  decrementEnrollment,
  getCourseStats,
  deleteCourse,
};