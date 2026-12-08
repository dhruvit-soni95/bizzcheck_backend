
import mongoose from "mongoose";
import crypto from "crypto";
import Razorpay from "razorpay";

import Course from "../models/Course.js";
import Payment from "../models/Payment.js";
import CourseEnrollment from "../models/CourseEnrollment.js";

const getAuthUser = (req) => req.user || req.admin || null;

const getAuthUserId = (req) => {
  const user = getAuthUser(req);
  return user?._id || user?.id || null;
};

const getUserName = (user) => {
  if (!user) return "";
  return (
    user.name ||
    user.fullName ||
    `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
    user.email ||
    ""
  );
};

const validObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const getRazorpay = () => {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error("Razorpay environment variables are not configured.");
  }

  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
};

const generatePaymentNumber = () =>
  `COURSE-PAY-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const findCourse = async (id) => {
  if (!validObjectId(id)) return null;
  return Course.findById(id);
};

const validateCourseAvailability = (course) => {
  if (!course || course.status !== "published" || !course.isActive) {
    return "This course is not currently available.";
  }

  if (!course.enrollmentEnabled) {
    return "Enrollment is disabled for this course.";
  }

  if (
    course.maxStudents &&
    Number(course.enrollmentCount || 0) >= Number(course.maxStudents)
  ) {
    return "This course has reached its maximum enrollment.";
  }

  return null;
};

export const createCourseOrder = async (req, res) => {
  let enrollment;

  try {
    const courseId = req.params.courseId || req.body.courseId;
    const course = await findCourse(courseId);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    const availabilityError = validateCourseAvailability(course);

    if (availabilityError) {
      return res.status(400).json({
        success: false,
        message: availabilityError,
      });
    }

    if (course.type !== "paid" || Number(course.price) <= 0) {
      return res.status(400).json({
        success: false,
        message: "This course does not require payment.",
      });
    }

    const user = getAuthUser(req);
    const studentName = String(
      req.body.studentName || getUserName(user)
    ).trim();
    const studentEmail = normalizeEmail(req.body.studentEmail || user?.email);
    const studentPhone = String(req.body.studentPhone || user?.phone || "").trim();

    if (!studentName || !studentEmail) {
      return res.status(400).json({
        success: false,
        message: "Student name and email address are required.",
      });
    }

    const existingEnrollment = await CourseEnrollment.findOne({
      course: course._id,
      studentEmail,
    });

    if (
      existingEnrollment &&
      ["active", "completed"].includes(existingEnrollment.status) &&
      ["successful", "not_required"].includes(existingEnrollment.paymentStatus)
    ) {
      return res.status(409).json({
        success: false,
        message: "You are already enrolled in this course.",
        data: {
          enrollmentId: existingEnrollment._id,
          status: existingEnrollment.status,
        },
      });
    }

    if (
      existingEnrollment &&
      existingEnrollment.paymentStatus === "pending" &&
      existingEnrollment.status === "pending"
    ) {
      await CourseEnrollment.deleteOne({
        _id: existingEnrollment._id,
        paymentStatus: "pending",
      });
    }

    const amount = Number(course.price);
    const currency = String(course.currency || "INR").toUpperCase();

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: "The course price is invalid.",
      });
    }

    const razorpay = getRazorpay();

    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100),
      currency,
      receipt: `course_${Date.now()}`,
      notes: {
        courseId: String(course._id),
        courseTitle: course.title,
        studentEmail,
      },
    });

    enrollment = await CourseEnrollment.create({
      course: course._id,
      user: getAuthUserId(req) || undefined,
      studentName,
      studentEmail,
      studentPhone,
      courseTitle: course.title,
      coursePrice: amount,
      currency,
      paymentStatus: "pending",
      status: "pending",
      progress: {
        completedLessons: 0,
        totalRequiredLessons: 0,
        percentage: 0,
      },
    });

    const payment = await Payment.create({
      paymentNumber: generatePaymentNumber(),
      paymentType: "course",
      course: course._id,
      courseEnrollment: enrollment._id,
      courseTitle: course.title,
      customerName: studentName,
      customerEmail: studentEmail,
      customerPhone: studentPhone,
      amount,
      baseAmount: amount,
      currency,
      paymentMethod: "razorpay",
      gateway: "razorpay",
      razorpayOrderId: order.id,
      orderId: order.id,
      status: "pending",
      source: "website",
      metadata: {
        courseId: String(course._id),
        courseEnrollmentId: String(enrollment._id),
      },
    });

    enrollment.payment = payment._id;
    await enrollment.save();

    return res.status(201).json({
      success: true,
      message: "Payment order created successfully.",
      data: {
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        key: process.env.RAZORPAY_KEY_ID,
        paymentId: payment._id,
        enrollmentId: enrollment._id,
        course: {
          id: course._id,
          title: course.title,
          price: amount,
          currency,
        },
        student: {
          name: studentName,
          email: studentEmail,
          phone: studentPhone,
        },
      },
    });
  } catch (error) {
    console.error("createCourseOrder error:", error);

    if (enrollment?._id) {
      await CourseEnrollment.deleteOne({
        _id: enrollment._id,
        paymentStatus: "pending",
      }).catch(() => {});
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create course payment order.",
      error: error.message,
    });
  }
};

export const verifyCoursePayment = async (req, res) => {
  try {
    const {
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
    } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({
        success: false,
        message: "Razorpay payment details are incomplete.",
      });
    }

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");

    const signatureBuffer = Buffer.from(expectedSignature, "hex");
    const receivedBuffer = Buffer.from(razorpaySignature, "hex");

    if (
      signatureBuffer.length !== receivedBuffer.length ||
      !crypto.timingSafeEqual(signatureBuffer, receivedBuffer)
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment signature verification failed.",
      });
    }

    const payment = await Payment.findOne({
      paymentType: "course",
      $or: [
        { razorpayOrderId },
        { orderId: razorpayOrderId },
      ],
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Course payment record not found.",
      });
    }

    if (payment.status === "successful") {
      const existingEnrollment = await CourseEnrollment.findById(
        payment.courseEnrollment
      );

      return res.status(200).json({
        success: true,
        message: "Payment has already been verified.",
        data: {
          enrollmentId: existingEnrollment?._id,
          status: existingEnrollment?.status,
        },
      });
    }

    const razorpay = getRazorpay();
    const razorpayPayment = await razorpay.payments.fetch(razorpayPaymentId);

    if (
      razorpayPayment.order_id !== razorpayOrderId ||
      razorpayPayment.status !== "captured"
    ) {
      return res.status(400).json({
        success: false,
        message: "The payment has not been captured successfully.",
      });
    }

    const enrollment = await CourseEnrollment.findById(
      payment.courseEnrollment
    );

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: "Course enrollment record not found.",
      });
    }

    const course = await Course.findById(payment.course);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    payment.status = "successful";
    payment.transactionId = razorpayPaymentId;
    payment.razorpayPaymentId = razorpayPaymentId;
    payment.razorpaySignature = razorpaySignature;
    payment.paymentDate = new Date();
    payment.processedAt = new Date();
    payment.verification = {
      ...(payment.verification?.toObject?.() || payment.verification || {}),
      isVerified: true,
      verifiedAt: new Date(),
      verificationMethod: "razorpay_signature",
    };

    await payment.save();

    const wasAlreadyActive = ["active", "completed"].includes(enrollment.status);

    enrollment.paymentStatus = "successful";
    enrollment.paymentVerifiedAt = new Date();
    enrollment.status = enrollment.status === "completed" ? "completed" : "active";
    enrollment.startedAt = enrollment.startedAt || new Date();
    enrollment.payment = payment._id;

    await enrollment.save();

    if (!wasAlreadyActive) {
      await Course.updateOne(
        { _id: course._id },
        { $inc: { enrollmentCount: 1 } }
      );
    }

    return res.status(200).json({
      success: true,
      message: "Payment verified. Course access is now active.",
      data: {
        paymentId: payment._id,
        enrollmentId: enrollment._id,
        courseId: course._id,
        status: enrollment.status,
      },
    });
  } catch (error) {
    console.error("verifyCoursePayment error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to verify course payment.",
      error: error.message,
    });
  }
};

export const getCoursePaymentStatus = async (req, res) => {
  try {
    const paymentId = req.params.paymentId;

    if (!validObjectId(paymentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment ID.",
      });
    }

    const payment = await Payment.findOne({
      _id: paymentId,
      paymentType: "course",
    }).select(
      "paymentNumber course courseEnrollment courseTitle amount currency status paymentDate"
    );

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Course payment not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: payment,
    });
  } catch (error) {
    console.error("getCoursePaymentStatus error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch payment status.",
      error: error.message,
    });
  }
};

export default {
  createCourseOrder,
  verifyCoursePayment,
  getCoursePaymentStatus,
};
