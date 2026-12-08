
import mongoose from "mongoose";

import Course from "../models/Course.js";
import CourseEnrollment from "../models/CourseEnrollment.js";

const getAuthUser = (req) => req.user || req.admin || null;

const getAuthUserId = (req) => {
  const user = getAuthUser(req);
  return user?._id || user?.id || null;
};

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const validObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const getStudentEmail = (req) =>
  normalizeEmail(req.body.studentEmail || req.query.studentEmail || getAuthUser(req)?.email);

const getEnrollmentForStudent = async (req, courseId) => {
  const email = getStudentEmail(req);
  const userId = getAuthUserId(req);

  if (!email && !userId) return null;

  const query = {
    course: courseId,
    status: { $in: ["active", "completed"] },
    paymentStatus: { $in: ["successful", "not_required"] },
  };

  if (email && userId) {
    query.$or = [{ studentEmail: email }, { user: userId }];
  } else if (email) {
    query.studentEmail = email;
  } else {
    query.user = userId;
  }

  return CourseEnrollment.findOne(query);
};

const getAllLessons = (course) => {
  const lessons = [];

  for (const module of course.modules || []) {
    for (const lesson of module.lessons || []) {
      lessons.push({
        moduleId: module._id,
        lessonId: lesson._id,
        lessonTitle: lesson.title,
        isRequired: lesson.isRequired !== false,
        durationMinutes: Number(lesson.durationMinutes || 0),
        video: lesson.video || null,
        videoUrl: lesson.videoUrl || null,
        content: lesson.content || "",
        fileUrl: lesson.fileUrl || "",
        order: lesson.order || 0,
      });
    }
  }

  return lessons;
};

const getLessonProgress = (enrollment, lessonId) =>
  enrollment.lessonProgress.find(
    (item) => String(item.lessonId) === String(lessonId)
  );

const recalculateProgress = (course, enrollment) => {
  const requiredLessons = getAllLessons(course).filter(
    (lesson) => lesson.isRequired
  );

  const completedLessons = requiredLessons.filter((lesson) =>
    enrollment.lessonProgress.some(
      (progress) =>
        String(progress.lessonId) === String(lesson.lessonId) &&
        progress.completed
    )
  ).length;

  enrollment.progress.totalRequiredLessons = requiredLessons.length;
  enrollment.progress.completedLessons = completedLessons;
  enrollment.progress.percentage = requiredLessons.length
    ? Math.round((completedLessons / requiredLessons.length) * 100)
    : 0;

  return {
    totalRequiredLessons: requiredLessons.length,
    completedLessons,
    percentage: enrollment.progress.percentage,
  };
};

const buildAccessibleCourse = (course, enrollment) => {
  const data = course.toObject ? course.toObject() : course;

  data.modules = (data.modules || []).map((module) => ({
    ...module,
    lessons: (module.lessons || []).map((lesson) => {
      const progress = enrollment.lessonProgress.find(
        (item) => String(item.lessonId) === String(lesson._id)
      );

      return {
        ...lesson,
        progress: progress
          ? {
              completed: progress.completed,
              completedAt: progress.completedAt,
              watchedSeconds: progress.watchedSeconds,
              lastPositionSeconds: progress.lastPositionSeconds,
            }
          : {
              completed: false,
              watchedSeconds: 0,
              lastPositionSeconds: 0,
            },
      };
    }),
  }));

  return data;
};

export const enrollInFreeCourse = async (req, res) => {
  try {
    const courseId = req.params.courseId || req.body.courseId;

    if (!validObjectId(courseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(courseId);

    if (!course || course.status !== "published" || !course.isActive) {
      return res.status(404).json({
        success: false,
        message: "Course is not available.",
      });
    }

    if (course.type !== "free" || Number(course.price || 0) > 0) {
      return res.status(400).json({
        success: false,
        message: "This course requires payment.",
      });
    }

    if (!course.enrollmentEnabled) {
      return res.status(400).json({
        success: false,
        message: "Enrollment is disabled for this course.",
      });
    }

    const user = getAuthUser(req);
    const studentName = String(
      req.body.studentName ||
      user?.name ||
      user?.fullName ||
      `${user?.firstName || ""} ${user?.lastName || ""}`.trim()
    ).trim();
    const studentEmail = normalizeEmail(req.body.studentEmail || user?.email);

    if (!studentName || !studentEmail) {
      return res.status(400).json({
        success: false,
        message: "Student name and email are required.",
      });
    }

    const existing = await CourseEnrollment.findOne({
      course: course._id,
      studentEmail,
    });

    if (existing && ["active", "completed"].includes(existing.status)) {
      return res.status(200).json({
        success: true,
        message: "You are already enrolled in this course.",
        data: existing,
      });
    }

    if (
      course.maxStudents &&
      Number(course.enrollmentCount || 0) >= Number(course.maxStudents)
    ) {
      return res.status(400).json({
        success: false,
        message: "This course has reached its maximum enrollment.",
      });
    }

    let enrollment;

    if (existing) {
      existing.studentName = studentName;
      existing.studentEmail = studentEmail;
      existing.studentPhone = req.body.studentPhone || existing.studentPhone;
      existing.user = getAuthUserId(req) || existing.user;
      existing.courseTitle = course.title;
      existing.coursePrice = 0;
      existing.currency = course.currency || "INR";
      existing.paymentStatus = "not_required";
      existing.status = "active";
      existing.startedAt = existing.startedAt || new Date();
      enrollment = await existing.save();
    } else {
      enrollment = await CourseEnrollment.create({
        course: course._id,
        user: getAuthUserId(req) || undefined,
        studentName,
        studentEmail,
        studentPhone: req.body.studentPhone || "",
        courseTitle: course.title,
        coursePrice: 0,
        currency: course.currency || "INR",
        paymentStatus: "not_required",
        status: "active",
        startedAt: new Date(),
      });
    }

    await Course.updateOne(
      { _id: course._id },
      { $inc: { enrollmentCount: 1 } }
    );

    return res.status(201).json({
      success: true,
      message: "You are enrolled in this course.",
      data: {
        enrollmentId: enrollment._id,
        courseId: course._id,
        status: enrollment.status,
      },
    });
  } catch (error) {
    console.error("enrollInFreeCourse error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to enroll in this course.",
      error: error.message,
    });
  }
};

/* ---------------------------------------------------------------------------
 * TEST MODE: open any published course without payment.
 * On by default outside production. Set COURSE_TEST_MODE=true to allow it in
 * production, or COURSE_TEST_MODE=false to turn it off everywhere.
 * ------------------------------------------------------------------------- */
export const isCourseTestModeEnabled = () => {
  const flag = String(process.env.COURSE_TEST_MODE || "").trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV !== "production";
};

export const getCourseTestMode = (req, res) =>
  res.status(200).json({ success: true, data: { enabled: isCourseTestModeEnabled() } });

export const testEnrollInCourse = async (req, res) => {
  try {
    if (!isCourseTestModeEnabled()) {
      return res.status(403).json({
        success: false,
        message: "Test enrolment is turned off.",
      });
    }

    const courseId = req.params.courseId;

    if (!validObjectId(courseId)) {
      return res.status(400).json({ success: false, message: "Invalid course ID." });
    }

    const course = await Course.findById(courseId);

    if (!course || course.status !== "published" || !course.isActive) {
      return res.status(404).json({ success: false, message: "Course is not available." });
    }

    const user = getAuthUser(req);
    const studentName = String(
      user?.name ||
      user?.fullName ||
      `${user?.firstName || ""} ${user?.lastName || ""}`.trim()
    ).trim();
    const studentEmail = normalizeEmail(user?.email);

    if (!studentName || !studentEmail) {
      return res.status(400).json({
        success: false,
        message: "Your account needs a name and email to enrol.",
      });
    }

    const existing = await CourseEnrollment.findOne({ course: course._id, studentEmail });

    if (
      existing &&
      ["active", "completed"].includes(existing.status) &&
      ["successful", "not_required"].includes(existing.paymentStatus)
    ) {
      return res.status(200).json({
        success: true,
        message: "You already have access to this course.",
        data: { enrollmentId: existing._id, courseId: course._id, status: existing.status },
      });
    }

    const values = {
      user: getAuthUserId(req) || undefined,
      studentName,
      studentEmail,
      studentPhone: user?.phone || "",
      courseTitle: course.title,
      coursePrice: Number(course.price || 0),
      currency: course.currency || "INR",
      paymentStatus: "not_required",
      isTestEnrollment: true,
      status: "active",
    };

    let enrollment;
    if (existing) {
      Object.assign(existing, values);
      existing.startedAt = existing.startedAt || new Date();
      enrollment = await existing.save();
    } else {
      enrollment = await CourseEnrollment.create({
        ...values,
        course: course._id,
        startedAt: new Date(),
      });
    }

    return res.status(201).json({
      success: true,
      message: "Test access granted. No payment was taken.",
      data: { enrollmentId: enrollment._id, courseId: course._id, status: enrollment.status },
    });
  } catch (error) {
    console.error("testEnrollInCourse error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to open this course.",
      error: error.message,
    });
  }
};

export const getMyCourse = async (req, res) => {
  try {
    const courseId = req.params.courseId;

    if (!validObjectId(courseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(courseId);

    if (!course || course.status !== "published" || !course.isActive) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    const enrollment = await getEnrollmentForStudent(req, courseId);

    if (!enrollment) {
      return res.status(403).json({
        success: false,
        message: "You must enroll in this course before accessing lessons.",
        data: {
          courseId: course._id,
          courseType: course.type,
          price: course.price,
          currency: course.currency,
        },
      });
    }

    const progress = recalculateProgress(course, enrollment);
    enrollment.progress.lastAccessedAt = new Date();
    enrollment.lastVideoActivityAt = new Date();
    await enrollment.save();

    return res.status(200).json({
      success: true,
      data: {
        course: buildAccessibleCourse(course, enrollment),
        enrollment: {
          id: enrollment._id,
          status: enrollment.status,
          studentName: enrollment.studentName,
          studentEmail: enrollment.studentEmail,
          progress,
          completedAt: enrollment.completedAt,
          certificateIssued: enrollment.certificateIssued,
        },
      },
    });
  } catch (error) {
    console.error("getMyCourse error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load your course.",
      error: error.message,
    });
  }
};

export const updateLessonProgress = async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;

    if (!validObjectId(courseId) || !validObjectId(lessonId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course or lesson ID.",
      });
    }

    const course = await Course.findById(courseId);

    if (!course || course.status !== "published" || !course.isActive) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    const enrollment = await getEnrollmentForStudent(req, courseId);

    if (!enrollment) {
      return res.status(403).json({
        success: false,
        message: "You are not enrolled in this course.",
      });
    }

    let selectedModule = null;
    let selectedLesson = null;

    for (const module of course.modules || []) {
      const lesson = (module.lessons || []).find(
        (item) => String(item._id) === String(lessonId)
      );

      if (lesson) {
        selectedModule = module;
        selectedLesson = lesson;
        break;
      }
    }

    if (!selectedLesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found in this course.",
      });
    }

    const watchedSeconds = Math.max(
      0,
      Math.floor(Number(req.body.watchedSeconds || 0))
    );
    const lastPositionSeconds = Math.max(
      0,
      Math.floor(Number(req.body.lastPositionSeconds || 0))
    );
    const completed = req.body.completed === true;

    let progress = getLessonProgress(enrollment, lessonId);

    if (!progress) {
      enrollment.lessonProgress.push({
        moduleId: selectedModule._id,
        lessonId: selectedLesson._id,
        lessonTitle: selectedLesson.title,
        completed: false,
        watchedSeconds: 0,
        lastPositionSeconds: 0,
      });

      progress = getLessonProgress(enrollment, lessonId);
    }

    progress.moduleId = selectedModule._id;
    progress.lessonTitle = selectedLesson.title;
    progress.watchedSeconds = Math.max(
      Number(progress.watchedSeconds || 0),
      watchedSeconds
    );
    progress.lastPositionSeconds = lastPositionSeconds;
    progress.lastWatchedAt = new Date();

    if (completed) {
      progress.completed = true;
      progress.completedAt = progress.completedAt || new Date();
    }

    enrollment.progress.lastLessonId = selectedLesson._id;
    enrollment.progress.lastAccessedAt = new Date();
    enrollment.lastVideoActivityAt = new Date();

    const calculated = recalculateProgress(course, enrollment);

    if (
      calculated.totalRequiredLessons > 0 &&
      calculated.completedLessons === calculated.totalRequiredLessons
    ) {
      enrollment.status = "completed";
      enrollment.completedAt = enrollment.completedAt || new Date();
    }

    await enrollment.save();

    return res.status(200).json({
      success: true,
      message: completed
        ? "Lesson marked as completed."
        : "Lesson progress saved.",
      data: {
        lessonId,
        completed: progress.completed,
        watchedSeconds: progress.watchedSeconds,
        lastPositionSeconds: progress.lastPositionSeconds,
        progress: calculated,
        courseCompleted: enrollment.status === "completed",
      },
    });
  } catch (error) {
    console.error("updateLessonProgress error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update lesson progress.",
      error: error.message,
    });
  }
};

export const markLessonComplete = async (req, res) => {
  req.body = {
    ...(req.body || {}),
    completed: true,
  };

  return updateLessonProgress(req, res);
};

export const getMyEnrollments = async (req, res) => {
  try {
    const email = getStudentEmail(req);
    const userId = getAuthUserId(req);

    if (!email && !userId) {
      return res.status(400).json({
        success: false,
        message: "Student email or authenticated user is required.",
      });
    }

    const query = {};

    if (email && userId) {
      query.$or = [{ studentEmail: email }, { user: userId }];
    } else if (email) {
      query.studentEmail = email;
    } else {
      query.user = userId;
    }

    const enrollments = await CourseEnrollment.find(query)
      .populate({
        path: "course",
        select: "title slug thumbnail bannerImage shortDescription category level type price currency status isActive",
      })
      .sort({ enrolledAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: enrollments,
    });
  } catch (error) {
    console.error("getMyEnrollments error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch your enrolled courses.",
      error: error.message,
    });
  }
};

export default {
  enrollInFreeCourse,
  getMyCourse,
  updateLessonProgress,
  markLessonComplete,
  getMyEnrollments,
};
