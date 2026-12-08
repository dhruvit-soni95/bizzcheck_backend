import mongoose from "mongoose";

import AuditRequest from "../models/AuditRequest.js";
import Restaurant from "../models/Restaurant.js";
import Audit from "../models/Audit.js";
import AuditQuestion from "../models/AuditQuestion.js";
import User from "../models/User.js";
import ActivityLog from "../models/ActivityLog.js";

/*
|--------------------------------------------------------------------------
| REQUEST NUMBER
|--------------------------------------------------------------------------
*/

const generateRequestNumber = async () => {
  const year = new Date().getFullYear();

  for (let attempt = 0; attempt < 20; attempt++) {
    const random = Math.floor(
      100000 + Math.random() * 900000
    );

    const requestNumber =
      `REQ-${year}-${random}`;

    const exists =
      await AuditRequest.exists({
        requestNumber,
      });

    if (!exists) {
      return requestNumber;
    }
  }

  throw new Error(
    "Unable to generate unique request number."
  );
};

/*
|--------------------------------------------------------------------------
| SERVICE PRICES
|--------------------------------------------------------------------------
|
| IMPORTANT:
| Keep this list synchronized with the public Audits.tsx pricing.
|
|--------------------------------------------------------------------------
*/

const servicePrices = {
  "Food Safety / Hygiene Audit": 8000,
  "Restaurant Audit": 6000,
  "HACCP / Food Safety Consultation": 10000,
  "FSSAI Compliance Assistance": 5000,
  "Food Safety Documentation": 7000,
  "Staff Food Safety Training": 1500,
  "HACCP Training": 4000,
  "PCQI / Preventive Controls Support": 8000,
  "Pest Control Coordination": 3000,
  "Facility / Kitchen Hygiene Inspection": 5000,
  "Food Testing / Laboratory Coordination": 6000,
};

/*
|--------------------------------------------------------------------------
| CALCULATE ESTIMATED TOTAL
|--------------------------------------------------------------------------
*/

const calculateEstimatedTotal = (
  services = []
) => {
  if (!Array.isArray(services)) {
    return 0;
  }

  return services.reduce(
    (total, service) => {
      const normalizedService =
        String(service || "").trim();

      const price =
        servicePrices[normalizedService];

      return typeof price === "number"
        ? total + price
        : total;
    },
    0
  );
};

/*
|--------------------------------------------------------------------------
| NORMALIZE ARRAY
|--------------------------------------------------------------------------
|
| FormData sends arrays as JSON strings.
|
| Example:
|
| '["Restaurant Audit","HACCP Training"]'
|
|--------------------------------------------------------------------------
*/

const normalizeArray = (value) => {
  if (Array.isArray(value)) {
    return value
      .map((item) =>
        String(item || "").trim()
      )
      .filter(Boolean);
  }

  if (
    typeof value === "string" &&
    value.trim()
  ) {
    try {
      const parsed =
        JSON.parse(value);

      if (Array.isArray(parsed)) {
        return parsed
          .map((item) =>
            String(item || "").trim()
          )
          .filter(Boolean);
      }
    } catch {
      return value
        .split(",")
        .map((item) =>
          item.trim()
        )
        .filter(Boolean);
    }
  }

  return [];
};

/*
|--------------------------------------------------------------------------
| BOOLEAN HELPER
|--------------------------------------------------------------------------
*/

const toBoolean = (
  value,
  defaultValue = false
) => {
  if (
    value === true ||
    value === "true" ||
    value === 1 ||
    value === "1"
  ) {
    return true;
  }

  if (
    value === false ||
    value === "false" ||
    value === 0 ||
    value === "0"
  ) {
    return false;
  }

  return defaultValue;
};

/*
|--------------------------------------------------------------------------
| STRING HELPER
|--------------------------------------------------------------------------
*/

const cleanString = (value) => {
  if (
    value === undefined ||
    value === null
  ) {
    return "";
  }

  return String(value).trim();
};

/*
|--------------------------------------------------------------------------
| CURRENT USER NAME
|--------------------------------------------------------------------------
*/

const getUserName = (user) => {
  if (!user) {
    return "";
  }

  if (user.fullName) {
    return String(
      user.fullName
    ).trim();
  }

  return `${user.firstName || ""} ${
    user.lastName || ""
  }`.trim();
};

/*
|--------------------------------------------------------------------------
| VALID OBJECT ID
|--------------------------------------------------------------------------
*/

const isValidObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(
    id
  );
};

/*
|--------------------------------------------------------------------------
| CLIENT IP
|--------------------------------------------------------------------------
*/

const getClientIp = (req) => {
  return (
    req.headers["x-forwarded-for"]
      ?.split(",")[0]
      ?.trim() ||
    req.socket?.remoteAddress ||
    req.ip ||
    ""
  );
};

/*
|--------------------------------------------------------------------------
| ACTIVITY LOG
|--------------------------------------------------------------------------
|
| ActivityLog does not have an "auditRequest" target type.
|
| Therefore:
|
| category: "audit"
| targetType: "Other"
|
|--------------------------------------------------------------------------
*/

const createActivityLog = async ({
  req,
  action,
  description,
  request,
  status = "success",
  errorMessage = "",
  metadata = {},
}) => {
  try {
    if (!req?.user) {
      return;
    }

    await ActivityLog.create({
      user: req.user._id,

      userName:
        getUserName(req.user),

      userEmail:
        req.user.email || "",

      userRole:
        req.user.role,

      action,

      category: "audit",

      description,

      targetType: "Other",

      targetId:
        request?._id || null,

      targetName:
        request?.requestNumber || "",

      metadata,

      ipAddress:
        getClientIp(req),

      userAgent:
        req.headers["user-agent"] ||
        "",

      method:
        req.method || "OTHER",

      endpoint:
        req.originalUrl || "",

      status,

      errorMessage,
    });
  } catch (error) {
    /*
    | Activity logging should NEVER break the
    | main request.
    */
    console.error(
      "Audit request activity log error:",
      error
    );
  }
};

/*
|--------------------------------------------------------------------------
| AUTOMATIC RESTAURANT + AUDIT CREATION
|--------------------------------------------------------------------------
| A website submission immediately becomes an operational Audit.
| The Audit starts as pending and is intentionally NOT assigned to an
| auditor. Admin/SuperAdmin assigns it from the normal Audits dashboard.
|--------------------------------------------------------------------------
*/
const nextRestaurantNumber = async () => {
  const year = new Date().getFullYear();
  const prefix = `RES-${year}-`;
  const latest = await Restaurant.findOne({ restaurantNumber: { $regex: `^${prefix}\\d+$` } })
    .sort({ restaurantNumber: -1 }).select("restaurantNumber").lean();
  const match = latest?.restaurantNumber?.match(/(\d+)$/);
  return `${prefix}${String(match ? Number(match[1]) + 1 : 1).padStart(5, "0")}`;
};

const nextAuditNumber = async () => {
  const year = new Date().getFullYear();
  const latest = await Audit.findOne({ auditNumber: new RegExp(`^AUD-${year}-`) })
    .sort({ createdAt: -1 }).select("auditNumber").lean();
  const parts = latest?.auditNumber?.split("-") || [];
  const last = Number(parts[parts.length - 1] || 0);
  return `AUD-${year}-${String((Number.isFinite(last) ? last : 0) + 1).padStart(5, "0")}`;
};

const createOperationalRecordsForRequest = async (request) => {
  if (request.convertedToAudit && request.convertedToRestaurant) {
    return { restaurantId: request.convertedToRestaurant, auditId: request.convertedToAudit };
  }

  // Audit.createdBy is required by the existing Audit model. Use an active
  // administrator as the system creator for this public, unauthenticated flow.
  const creator = await User.findOne({
    role: { $in: ["superadmin", "admin"] },
    status: "active",
    isDeleted: { $ne: true },
  }).sort({ role: 1, createdAt: 1 });

  if (!creator) {
    throw new Error("No active admin/superadmin account is available to create the audit.");
  }

  let restaurant = request.convertedToRestaurant
    ? await Restaurant.findById(request.convertedToRestaurant)
    : null;

  if (!restaurant) {
    // Avoid creating a duplicate restaurant when the same business has
    // already been entered through the admin system.
    restaurant = await Restaurant.findOne({
      email: request.email,
      restaurantName: request.businessName,
      isDeleted: { $ne: true },
    });
  }

  let createdRestaurantHere = false;
  if (!restaurant) {
    const restaurantNumber = await nextRestaurantNumber();
    const fullAddress = [request.businessAddress, request.city, request.district, request.state, request.pincode]
      .filter(Boolean).join(", ");
    const typeMap = { "cloud-kitchen": "cloud_kitchen" };
    const restaurantType = typeMap[request.businessType] || request.businessType || "restaurant";
    restaurant = await Restaurant.create({
      restaurantNumber,
      name: request.businessName,
      restaurantName: request.businessName,
      legalName: request.brandName || "",
      restaurantType,
      ownerName: request.ownerName,
      contactPerson: request.contactPerson,
      email: request.email,
      phone: request.mobileNumber,
      restaurantAddress: fullAddress,
      address: {
        line1: request.businessAddress,
        fullAddress,
        city: request.city || "",
        district: request.district || "",
        state: request.state || "",
        pincode: request.pincode || "",
      },
      cuisine: request.restaurantCuisine ? [request.restaurantCuisine] : [],
      cuisineType: request.restaurantCuisine || "",
      requestedServices: request.services || [],
      otherService: request.otherService || "",
      estimatedAuditAmount: request.estimatedTotal || 0,
      estimatedTotal: request.estimatedTotal || 0,
      currency: "INR",
      uploadedDocuments: request.uploadedDocuments || [],
      documentTypes: request.documentTypes || [],
      auditRequest: {
        requestNumber: request.requestNumber,
        services: request.services || [],
        status: "converted",
        requestedAt: request.createdAt || new Date(),
      },
      status: "audit_pending",
      auditStatus: "pending",
      priority: request.priority || "normal",
      source: "website",
      isActive: true,
      isDeleted: false,
      deletedAt: null,
      createdBy: creator._id,
      createdByName: getUserName(creator),
      createdByRole: creator.role,
      updatedBy: creator._id,
      updatedByName: getUserName(creator),
    });
    createdRestaurantHere = true;
  }

  let audit;
  try {
    audit = request.convertedToAudit ? await Audit.findById(request.convertedToAudit) : null;
    if (!audit) {
      const preferredDate = request.preferredAuditDate ? new Date(request.preferredAuditDate) : null;
      const scheduledDate = preferredDate && !Number.isNaN(preferredDate.getTime()) ? preferredDate : null;
      // Snapshot the active audit questions just like the existing
      // createAudit controller does, so this automatically-created Audit
      // is immediately usable by the auditor workflow.
      const activeQuestions = await AuditQuestion.find({ isActive: true })
        .sort({ order: 1, createdAt: 1 })
        .populate("category", "name");
      const questionSnapshot = activeQuestions.map((question) => ({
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
      }));
      const maximumScore = questionSnapshot.reduce((sum, question) => sum + Number(question.maxScore || 0), 0);

      audit = await Audit.create({
        auditNumber: await nextAuditNumber(),
        title: `${request.businessName} - ${request.services?.[0] || "Restaurant Audit"}`,
        restaurant: restaurant._id,
        restaurantName: request.businessName,
        auditType: request.services?.[0] || "Restaurant Audit",
        description: `Automatically created from website request ${request.requestNumber}. Services: ${(request.services || []).join(", ")}`,
        notes: request.requirementDescription || "",
        createdBy: creator._id,
        createdByName: getUserName(creator),
        createdByRole: creator.role,
        auditor: null,
        auditorName: "",
        auditorEmail: "",
        assignedAt: null,
        assignedBy: null,
        scheduledDate,
        startDate: scheduledDate,
        dueDate: null,
        durationDays: 7,
        status: "pending",
        questions: questionSnapshot,
        totalQuestions: questionSnapshot.length,
        answeredQuestions: 0,
        passedQuestions: 0,
        failedQuestions: 0,
        notApplicableQuestions: 0,
        totalScore: 0,
        maximumScore,
        percentage: 0,
        progress: 0,
        completionPercentage: 0,
        paymentStatus: "pending",
        basePrice: Number(request.estimatedTotal || 0),
        additionalCharges: 0,
        discount: 0,
        tax: 0,
        totalAmount: Number(request.estimatedTotal || 0),
        currency: "INR",
        source: "website_audit_request",
        auditRequest: request._id,
        metadata: {
          requestNumber: request.requestNumber,
          services: request.services || [],
          uploadedDocuments: request.uploadedDocuments || [],
          preferredTime: request.preferredTime || "",
          requestedAuditDate: request.preferredAuditDate || "",
          requireAuditReport: request.requireAuditReport || "",
          requireCapa: request.requireCapa || "",
        },
      });
    }
  } catch (error) {
    if (createdRestaurantHere && restaurant?._id) {
      await Restaurant.findByIdAndDelete(restaurant._id).catch(() => {});
    }
    throw error;
  }

  request.convertedToRestaurant = restaurant._id;
  request.convertedToAudit = audit._id;
  request.status = "converted";
  request.convertedAt = new Date();
  request.convertedBy = creator._id;
  request.convertedByName = getUserName(creator);
  await request.save();

  return { restaurantId: restaurant._id, auditId: audit._id, restaurantNumber: restaurant.restaurantNumber, auditNumber: audit.auditNumber };
};

/*
|--------------------------------------------------------------------------
| PUBLIC CREATE REQUEST
|--------------------------------------------------------------------------
|
| POST /api/audit-requests
|
| NO LOGIN REQUIRED.
|
| Supports:
|
| - Normal JSON
| - multipart/form-data
| - uploaded documents
|
|--------------------------------------------------------------------------
*/

export const createAuditRequest = async (
  req,
  res
) => {
  let createdRequest = null;

  try {
    const body = req.body || {};

    const {
      services,
      otherService,
      businessType,
      businessName,
      brandName,
      ownerName,
      contactPerson,
      designation,
      mobileNumber,
      email,
      businessAddress,
      city,
      district,
      state,
      pincode,

      manufacturingStatus,
      manufacturingType,
      manufacturedProducts,
      manufacturingCapacity,
      manufacturingUnits,
      manufacturingArea,
      manufacturingEmployees,
      manufacturingFoodHandlers,
      manufacturingOperatingSince,

      restaurantType,
      restaurantOutlets,
      restaurantSeating,
      restaurantKitchens,
      restaurantDailyCustomers,
      restaurantOperatingSince,
      restaurantCuisine,
      restaurantEmployees,
      restaurantFoodHandlers,

      cloudKitchenModel,
      cloudNumberOfBrands,
      cloudKitchenArea,
      cloudNumberOfKitchens,
      cloudDailyOrders,
      cloudOperatingSince,
      cloudCuisine,
      cloudEmployees,
      cloudFoodHandlers,
      cloudPlatforms,

      cafeType,
      cafeSeating,
      cafeOutlets,
      cafeDailyCustomers,
      cafeOperatingSince,
      cafeCuisine,
      cafeEmployees,
      cafeFoodHandlers,
      cafePreparationArea,

      hotelCategory,
      hotelRooms,
      hotelRestaurants,
      hotelKitchens,
      hotelDailyCovers,
      hotelOperatingSince,
      hotelCuisine,
      hotelFoodOperations,
      hotelEmployees,
      hotelFoodHandlers,
      hotelBanquetCapacity,

      fssaiLicense,
      fssaiNumber,
      haccpSystem,
      haccpDetails,
      sopAvailable,
      foodSafetyAudit,
      previousAuditDetails,
      lastAuditDate,
      auditConductedBy,
      majorFindings,

      certifications,
      requirements,
      requirementDescription,
      expectedTimeline,

      documentTypes,
      pricingAcknowledged,

      preferredAuditDate,
      preferredTime,
      numberOfLocations,
      locationsSimilar,
      requireAuditReport,
      requireCapa,

      hearAboutUs,
      hearAboutOther,

      finalConfirmation,
      allowContact,
    } = body;

    /*
    |--------------------------------------------------------------------------
    | REQUIRED FIELDS
    |--------------------------------------------------------------------------
    */

    if (
      !businessType ||
      !businessName?.trim() ||
      !ownerName?.trim() ||
      !contactPerson?.trim() ||
      !mobileNumber?.trim() ||
      !email?.trim() ||
      !businessAddress?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Please complete all required business and contact information.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | BUSINESS TYPE VALIDATION
    |--------------------------------------------------------------------------
    */

    const allowedBusinessTypes = [
      "restaurant",
      "cloud-kitchen",
      "cafe",
      "hotel",
    ];

    if (
      !allowedBusinessTypes.includes(
        businessType
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid business type.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | EMAIL VALIDATION
    |--------------------------------------------------------------------------
    */

    const normalizedEmail =
      cleanString(email).toLowerCase();

    const emailRegex =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message:
          "Please provide a valid email address.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | SERVICES
    |--------------------------------------------------------------------------
    */

    const normalizedServices =
      normalizeArray(services);

    if (
      normalizedServices.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Please select at least one service.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | FINAL CONFIRMATION
    |--------------------------------------------------------------------------
    */

    const confirmed =
      toBoolean(
        finalConfirmation,
        false
      );

    if (!confirmed) {
      return res.status(400).json({
        success: false,
        message:
          "Please confirm that the information provided is accurate.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | ARRAYS
    |--------------------------------------------------------------------------
    */

    const normalizedCertifications =
      normalizeArray(
        certifications
      );

    const normalizedRequirements =
      normalizeArray(
        requirements
      );

    const normalizedDocumentTypes =
      normalizeArray(
        documentTypes
      );

    /*
    |--------------------------------------------------------------------------
    | PRICING
    |--------------------------------------------------------------------------
    |
    | Never trust the amount sent by the frontend.
    | Calculate it again on the backend.
    |
    |--------------------------------------------------------------------------
    */

    const estimatedTotal =
      calculateEstimatedTotal(
        normalizedServices
      );

    const acknowledged =
      toBoolean(
        pricingAcknowledged,
        false
      );

    /*
    |--------------------------------------------------------------------------
    | DOCUMENT FILES
    |--------------------------------------------------------------------------
    |
    | Multer may provide:
    |
    | req.files = []
    |
    | OR:
    |
    | req.files.documents = []
    |
    |--------------------------------------------------------------------------
    */

    let uploadedFiles = [];

    if (Array.isArray(req.files)) {
      uploadedFiles = req.files;
    } else if (
      req.files &&
      Array.isArray(
        req.files.documents
      )
    ) {
      uploadedFiles =
        req.files.documents;
    }

    /*
    |--------------------------------------------------------------------------
    | BUILD DOCUMENT RECORDS
    |--------------------------------------------------------------------------
    */

    const uploadedDocuments =
      uploadedFiles.map(
        (file, index) => {
          const originalName =
            file.originalname ||
            file.filename ||
            "";

          const fileName =
            file.filename ||
            "";

          const extension =
            originalName.includes(".")
              ? originalName
                  .split(".")
                  .pop()
                  .toLowerCase()
              : "";

          return {
            originalFileName:
              originalName,

            fileName,

            mimeType:
              file.mimetype || "",

            fileSize:
              Number(file.size || 0),

            fileExtension:
              extension,

            fileUrl:
              file.path
                ? file.path
                : file.filename
                ? `/uploads/${file.filename}`
                : "",

            storagePath:
              file.path ||
              file.destination ||
              "",

            documentType:
              normalizedDocumentTypes[
                index
              ] || "",

            storageProvider:
              "local",

            uploadedAt:
              new Date(),

            notes: "",
          };
        }
      );

    /*
    |--------------------------------------------------------------------------
    | REQUEST NUMBER
    |--------------------------------------------------------------------------
    */

    const requestNumber =
      await generateRequestNumber();

    /*
    |--------------------------------------------------------------------------
    | CREATE REQUEST
    |--------------------------------------------------------------------------
    */

    createdRequest =
      await AuditRequest.create({
        requestNumber,

        status: "new",

        priority: "normal",

        services:
          normalizedServices,

        otherService:
          cleanString(otherService),

        estimatedTotal,

        pricingAcknowledged:
          acknowledged,

        businessType:

          cleanString(
            businessType
          ),

        businessName:
          cleanString(
            businessName
          ),

        brandName:
          cleanString(
            brandName
          ),

        ownerName:
          cleanString(
            ownerName
          ),

        contactPerson:
          cleanString(
            contactPerson
          ),

        designation:
          cleanString(
            designation
          ),

        mobileNumber:
          cleanString(
            mobileNumber
          ),

        email:
          normalizedEmail,

        businessAddress:
          cleanString(
            businessAddress
          ),

        city:
          cleanString(city),

        district:
          cleanString(
            district
          ),

        state:
          cleanString(state),

        pincode:
          cleanString(
            pincode
          ),

        /*
        | Manufacturing
        */

        manufacturingStatus:
          cleanString(
            manufacturingStatus
          ),

        manufacturingType:
          cleanString(
            manufacturingType
          ),

        manufacturedProducts:
          cleanString(
            manufacturedProducts
          ),

        manufacturingCapacity:
          cleanString(
            manufacturingCapacity
          ),

        manufacturingUnits:
          cleanString(
            manufacturingUnits
          ),

        manufacturingArea:
          cleanString(
            manufacturingArea
          ),

        manufacturingEmployees:
          cleanString(
            manufacturingEmployees
          ),

        manufacturingFoodHandlers:
          cleanString(
            manufacturingFoodHandlers
          ),

        manufacturingOperatingSince:
          cleanString(
            manufacturingOperatingSince
          ),

        /*
        | Restaurant
        */

        restaurantType:
          cleanString(
            restaurantType
          ),

        restaurantOutlets:
          cleanString(
            restaurantOutlets
          ),

        restaurantSeating:
          cleanString(
            restaurantSeating
          ),

        restaurantKitchens:
          cleanString(
            restaurantKitchens
          ),

        restaurantDailyCustomers:
          cleanString(
            restaurantDailyCustomers
          ),

        restaurantOperatingSince:
          cleanString(
            restaurantOperatingSince
          ),

        restaurantCuisine:
          cleanString(
            restaurantCuisine
          ),

        restaurantEmployees:
          cleanString(
            restaurantEmployees
          ),

        restaurantFoodHandlers:
          cleanString(
            restaurantFoodHandlers
          ),

        /*
        | Cloud Kitchen
        */

        cloudKitchenModel:
          cleanString(
            cloudKitchenModel
          ),

        cloudNumberOfBrands:
          cleanString(
            cloudNumberOfBrands
          ),

        cloudKitchenArea:
          cleanString(
            cloudKitchenArea
          ),

        cloudNumberOfKitchens:
          cleanString(
            cloudNumberOfKitchens
          ),

        cloudDailyOrders:
          cleanString(
            cloudDailyOrders
          ),

        cloudOperatingSince:
          cleanString(
            cloudOperatingSince
          ),

        cloudCuisine:
          cleanString(
            cloudCuisine
          ),

        cloudEmployees:
          cleanString(
            cloudEmployees
          ),

        cloudFoodHandlers:
          cleanString(
            cloudFoodHandlers
          ),

        cloudPlatforms:
          cleanString(
            cloudPlatforms
          ),

        /*
        | Cafe
        */

        cafeType:
          cleanString(
            cafeType
          ),

        cafeSeating:
          cleanString(
            cafeSeating
          ),

        cafeOutlets:
          cleanString(
            cafeOutlets
          ),

        cafeDailyCustomers:
          cleanString(
            cafeDailyCustomers
          ),

        cafeOperatingSince:
          cleanString(
            cafeOperatingSince
          ),

        cafeCuisine:
          cleanString(
            cafeCuisine
          ),

        cafeEmployees:
          cleanString(
            cafeEmployees
          ),

        cafeFoodHandlers:
          cleanString(
            cafeFoodHandlers
          ),

        cafePreparationArea:
          cleanString(
            cafePreparationArea
          ),

        /*
        | Hotel
        */

        hotelCategory:
          cleanString(
            hotelCategory
          ),

        hotelRooms:
          cleanString(
            hotelRooms
          ),

        hotelRestaurants:
          cleanString(
            hotelRestaurants
          ),

        hotelKitchens:
          cleanString(
            hotelKitchens
          ),

        hotelDailyCovers:
          cleanString(
            hotelDailyCovers
          ),

        hotelOperatingSince:
          cleanString(
            hotelOperatingSince
          ),

        hotelCuisine:
          cleanString(
            hotelCuisine
          ),

        hotelFoodOperations:
          cleanString(
            hotelFoodOperations
          ),

        hotelEmployees:
          cleanString(
            hotelEmployees
          ),

        hotelFoodHandlers:
          cleanString(
            hotelFoodHandlers
          ),

        hotelBanquetCapacity:
          cleanString(
            hotelBanquetCapacity
          ),

        /*
        | Compliance
        */

        fssaiLicense:
          cleanString(
            fssaiLicense
          ),

        fssaiNumber:
          cleanString(
            fssaiNumber
          ),

        haccpSystem:
          cleanString(
            haccpSystem
          ),

        haccpDetails:
          cleanString(
            haccpDetails
          ),

        sopAvailable:
          cleanString(
            sopAvailable
          ),

        foodSafetyAudit:
          cleanString(
            foodSafetyAudit
          ),

        previousAuditDetails:
          cleanString(
            previousAuditDetails
          ),

        lastAuditDate:
          cleanString(
            lastAuditDate
          ),

        auditConductedBy:
          cleanString(
            auditConductedBy
          ),

        majorFindings:
          cleanString(
            majorFindings
          ),

        certifications:
          normalizedCertifications,

        /*
        | Requirements
        */

        requirements:
          normalizedRequirements,

        requirementDescription:
          cleanString(
            requirementDescription
          ),

        expectedTimeline:
          cleanString(
            expectedTimeline
          ),

        /*
        | Documents
        */

        documentTypes:
          normalizedDocumentTypes,

        uploadedDocuments,

        /*
        | Scheduling
        */

        preferredAuditDate:
          cleanString(
            preferredAuditDate
          ),

        preferredTime:
          cleanString(
            preferredTime
          ),

        numberOfLocations:
          cleanString(
            numberOfLocations
          ) || "1",

        locationsSimilar:
          cleanString(
            locationsSimilar
          ),

        requireAuditReport:
          cleanString(
            requireAuditReport
          ),

        requireCapa:
          cleanString(
            requireCapa
          ),

        /*
        | Marketing
        */

        hearAboutUs:
          cleanString(
            hearAboutUs
          ),

        hearAboutOther:
          cleanString(
            hearAboutOther
          ),

        /*
        | Confirmation
        */

        finalConfirmation:
          confirmed,

        allowContact:
          toBoolean(
            allowContact,
            true
          ),

        /*
        | Request source information
        */

        ipAddress:
          getClientIp(req),

        userAgent:
          req.headers[
            "user-agent"
          ] || "",

        source: "website",

        metadata: {
          submittedWithFiles:
            uploadedFiles.length > 0,

          uploadedFileCount:
            uploadedFiles.length,

          servicePricesAtSubmission:
            normalizedServices.reduce(
              (result, service) => {
                if (
                  typeof servicePrices[
                    service
                  ] === "number"
                ) {
                  result[service] =
                    servicePrices[
                      service
                    ];
                }

                return result;
              },
              {}
            ),
        },
      });

    /*
    |--------------------------------------------------------------------------
    | AUTOMATIC OPERATIONAL AUDIT
    |--------------------------------------------------------------------------
    */
    let operationalRecords = null;
    try {
      operationalRecords = await createOperationalRecordsForRequest(createdRequest);
    } catch (automationError) {
      console.error("Automatic audit creation failed:", automationError);
      // Keep the original enquiry safely saved. The response clearly reports
      // that admin intervention is required rather than losing the submission.
    }

    /*
    |--------------------------------------------------------------------------
    | RESPONSE
    |--------------------------------------------------------------------------
    */

    return res.status(201).json({
      success: true,

      message: operationalRecords
        ? "Your audit request has been submitted and an audit has been created successfully."
        : "Your audit request was received. Automatic audit creation needs admin attention.",

      auditCreated: Boolean(operationalRecords),
      audit: operationalRecords ? {
        id: operationalRecords.auditId,
        auditNumber: operationalRecords.auditNumber,
        restaurantId: operationalRecords.restaurantId,
        restaurantNumber: operationalRecords.restaurantNumber,
        status: "pending",
      } : null,

      request: {
        id:
          createdRequest._id,

        requestNumber:
          createdRequest.requestNumber,

        status:
          createdRequest.status,

        businessName:
          createdRequest.businessName,

        estimatedTotal:
          createdRequest.estimatedTotal,

        documentCount:
          createdRequest.uploadedDocuments
            ?.length || 0,

        createdAt:
          createdRequest.createdAt,
      },
    });
  } catch (error) {
    console.error(
      "Create audit request error:",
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
      const validationErrors =
        Object.values(
          error.errors || {}
        ).map(
          (item) => item.message
        );

      return res.status(400).json({
        success: false,
        message:
          validationErrors.join(
            ", "
          ) ||
          "Please check the submitted information.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | DUPLICATE REQUEST NUMBER
    |--------------------------------------------------------------------------
    */

    if (
      error?.code === 11000
    ) {
      return res.status(409).json({
        success: false,
        message:
          "A request with this number already exists. Please submit again.",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Unable to submit your request. Please try again later.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| GET REQUESTS
|--------------------------------------------------------------------------
|
| GET /api/audit-requests
|
| SuperAdmin / Admin only.
|
|--------------------------------------------------------------------------
*/

export const getAuditRequests = async (
  req,
  res
) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      priority,
      businessType,
      search,
      sort = "newest",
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

    const filter = {};

    /*
    |--------------------------------------------------------------------------
    | FILTERS
    |--------------------------------------------------------------------------
    */

    if (status) {
      filter.status = status;
    }

    if (priority) {
      filter.priority = priority;
    }

    if (businessType) {
      filter.businessType =
        businessType;
    }

    /*
    |--------------------------------------------------------------------------
    | SEARCH
    |--------------------------------------------------------------------------
    */

    if (
      search &&
      String(search).trim()
    ) {
      const searchRegex =
        new RegExp(
          String(search).trim(),
          "i"
        );

      filter.$or = [
        {
          requestNumber:
            searchRegex,
        },
        {
          businessName:
            searchRegex,
        },
        {
          brandName:
            searchRegex,
        },
        {
          ownerName:
            searchRegex,
        },
        {
          contactPerson:
            searchRegex,
        },
        {
          email:
            searchRegex,
        },
        {
          mobileNumber:
            searchRegex,
        },
        {
          city:
            searchRegex,
        },
      ];
    }

    /*
    |--------------------------------------------------------------------------
    | SORT
    |--------------------------------------------------------------------------
    */

    let sortObject = {
      createdAt: -1,
    };

    if (sort === "oldest") {
      sortObject = {
        createdAt: 1,
      };
    }

    if (sort === "priority") {
      sortObject = {
        priority: -1,
        createdAt: -1,
      };
    }

    if (sort === "status") {
      sortObject = {
        status: 1,
        createdAt: -1,
      };
    }

    /*
    |--------------------------------------------------------------------------
    | PAGINATION
    |--------------------------------------------------------------------------
    */

    const skip =
      (pageNumber - 1) *
      limitNumber;

    const [
      requests,
      total,
    ] = await Promise.all([
      AuditRequest.find(filter)
        .populate(
          "assignedTo",
          "firstName lastName email role designation"
        )
        .populate(
          "reviewedBy",
          "firstName lastName email role"
        )
        .sort(sortObject)
        .skip(skip)
        .limit(limitNumber)
        .lean(),

      AuditRequest.countDocuments(
        filter
      ),
    ]);

    return res.status(200).json({
      success: true,

      requests,

      pagination: {
        page: pageNumber,

        limit: limitNumber,

        total,

        pages:
          Math.ceil(
            total /
              limitNumber
          ),
      },
    });
  } catch (error) {
    console.error(
      "Get audit requests error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to fetch audit requests.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| GET SINGLE REQUEST
|--------------------------------------------------------------------------
|
| GET /api/audit-requests/:id
|
|--------------------------------------------------------------------------
*/

export const getAuditRequestById =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit request ID.",
        });
      }

      const request =
        await AuditRequest.findById(
          id
        )
          .populate(
            "assignedTo",
            "firstName lastName email role designation specialization"
          )
          .populate(
            "reviewedBy",
            "firstName lastName email role"
          )
          .populate(
            "convertedBy",
            "firstName lastName email role"
          )
          .populate(
            "convertedToRestaurant"
          )
          .populate(
            "convertedToAudit"
          );

      if (!request) {
        return res.status(404).json({
          success: false,
          message:
            "Audit request not found.",
        });
      }

      return res.status(200).json({
        success: true,
        request,
      });
    } catch (error) {
      console.error(
        "Get audit request error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch audit request.",
      });
    }
  };

/*
|--------------------------------------------------------------------------
| UPDATE REQUEST
|--------------------------------------------------------------------------
|
| PUT /api/audit-requests/:id
|
| Admin / SuperAdmin.
|
|--------------------------------------------------------------------------
*/

export const updateAuditRequest =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit request ID.",
        });
      }

      const request =
        await AuditRequest.findById(
          id
        );

      if (!request) {
        return res.status(404).json({
          success: false,
          message:
            "Audit request not found.",
        });
      }

      const {
        status,
        priority,
        adminNotes,
        rejectionReason,
        cancellationReason,
      } = req.body;

      /*
      |--------------------------------------------------------------------------
      | STATUS
      |--------------------------------------------------------------------------
      */

      if (
        status !== undefined
      ) {
        const allowedStatuses = [
          "new",
          "under_review",
          "contacted",
          "quoted",
          "approved",
          "scheduled",
          "converted",
          "rejected",
          "cancelled",
        ];

        if (
          !allowedStatuses.includes(
            status
          )
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid request status.",
          });
        }

        request.status =
          status;
      }

      /*
      |--------------------------------------------------------------------------
      | PRIORITY
      |--------------------------------------------------------------------------
      */

      if (
        priority !== undefined
      ) {
        const allowedPriorities = [
          "low",
          "normal",
          "high",
          "urgent",
        ];

        if (
          !allowedPriorities.includes(
            priority
          )
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid request priority.",
          });
        }

        request.priority =
          priority;
      }

      /*
      |--------------------------------------------------------------------------
      | NOTES
      |--------------------------------------------------------------------------
      */

      if (
        adminNotes !== undefined
      ) {
        request.adminNotes =
          cleanString(
            adminNotes
          );
      }

      if (
        rejectionReason !==
        undefined
      ) {
        request.rejectionReason =
          cleanString(
            rejectionReason
          );
      }

      if (
        cancellationReason !==
        undefined
      ) {
        request.cancellationReason =
          cleanString(
            cancellationReason
          );
      }

      /*
      |--------------------------------------------------------------------------
      | REVIEW INFORMATION
      |--------------------------------------------------------------------------
      */

      if (req.user) {
        request.reviewedBy =
          req.user._id;

        request.reviewedByName =
          getUserName(
            req.user
          );

        request.reviewedAt =
          new Date();
      }

      await request.save();

      await createActivityLog({
        req,

        action:
          "UPDATE_AUDIT_REQUEST",

        description:
          `Updated audit request ${request.requestNumber}.`,

        request,

        metadata: {
          status:
            request.status,

          priority:
            request.priority,
        },
      });

      return res.status(200).json({
        success: true,

        message:
          "Audit request updated successfully.",

        request,
      });
    } catch (error) {
      console.error(
        "Update audit request error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to update audit request.",
      });
    }
  };

/*
|--------------------------------------------------------------------------
| ASSIGN REQUEST
|--------------------------------------------------------------------------
|
| PUT /api/audit-requests/:id/assign
|
| Assigns the incoming request to an Admin.
|
|--------------------------------------------------------------------------
*/

export const assignAuditRequest =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      const {
        assignedTo,
      } = req.body;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit request ID.",
        });
      }

      if (
        !isValidObjectId(
          assignedTo
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Valid admin user ID is required.",
        });
      }

      const request =
        await AuditRequest.findById(
          id
        );

      if (!request) {
        return res.status(404).json({
          success: false,
          message:
            "Audit request not found.",
        });
      }

      const assignedUser =
        await User.findOne({
          _id: assignedTo,

          role: {
            $in: [
              "admin",
              "superadmin",
            ],
          },

          isDeleted: false,
        });

      if (!assignedUser) {
        return res.status(404).json({
          success: false,
          message:
            "Admin or SuperAdmin user not found.",
        });
      }

      request.assignedTo =
        assignedUser._id;

      request.assignedToName =
        getUserName(
          assignedUser
        );

      request.assignedAt =
        new Date();

      if (
        request.status ===
        "new"
      ) {
        request.status =
          "under_review";
      }

      await request.save();

      await createActivityLog({
        req,

        action:
          "ASSIGN_AUDIT_REQUEST",

        description:
          `Assigned audit request ${request.requestNumber} to ${getUserName(
            assignedUser
          )}.`,

        request,

        metadata: {
          assignedTo:
            assignedUser._id,

          assignedToName:
            getUserName(
              assignedUser
            ),
        },
      });

      return res.status(200).json({
        success: true,

        message:
          "Audit request assigned successfully.",

        request,
      });
    } catch (error) {
      console.error(
        "Assign audit request error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to assign audit request.",
      });
    }
  };

/*
|--------------------------------------------------------------------------
| ADD CONTACT HISTORY
|--------------------------------------------------------------------------
|
| POST /api/audit-requests/:id/contact
|
|--------------------------------------------------------------------------
*/

export const addContactHistory =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      const {
        type = "note",
        note = "",
      } = req.body;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit request ID.",
        });
      }

      if (
        !cleanString(note)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Contact note is required.",
        });
      }

      const allowedTypes = [
        "call",
        "email",
        "whatsapp",
        "meeting",
        "note",
        "other",
      ];

      if (
        !allowedTypes.includes(
          type
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid contact history type.",
        });
      }

      const request =
        await AuditRequest.findById(
          id
        );

      if (!request) {
        return res.status(404).json({
          success: false,
          message:
            "Audit request not found.",
        });
      }

      request.contactHistory.push({
        type,

        note:
          cleanString(note),

        contactedBy:
          req.user?._id ||
          null,

        contactedByName:
          getUserName(
            req.user
          ),

        contactedAt:
          new Date(),
      });

      if (
        request.status ===
        "new" ||
        request.status ===
        "under_review"
      ) {
        request.status =
          "contacted";
      }

      request.reviewedBy =
        req.user?._id ||
        null;

      request.reviewedByName =
        getUserName(
          req.user
        );

      request.reviewedAt =
        new Date();

      await request.save();

      await createActivityLog({
        req,

        action:
          "CONTACT_AUDIT_REQUEST",

        description:
          `Added contact history to audit request ${request.requestNumber}.`,

        request,

        metadata: {
          contactType:
            type,
        },
      });

      return res.status(200).json({
        success: true,

        message:
          "Contact history added successfully.",

        request,
      });
    } catch (error) {
      console.error(
        "Add contact history error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to add contact history.",
      });
    }
  };

/*
|--------------------------------------------------------------------------
| DELETE REQUEST
|--------------------------------------------------------------------------
|
| DELETE /api/audit-requests/:id
|
| This permanently deletes the request record.
|
| Uploaded files are intentionally NOT deleted automatically here.
| File cleanup can be added later after the storage strategy is finalized.
|
|--------------------------------------------------------------------------
*/

export const deleteAuditRequest =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit request ID.",
        });
      }

      const request =
        await AuditRequest.findById(
          id
        );

      if (!request) {
        return res.status(404).json({
          success: false,
          message:
            "Audit request not found.",
        });
      }

      const requestNumber =
        request.requestNumber;

      await request.deleteOne();

      await createActivityLog({
        req,

        action:
          "DELETE_AUDIT_REQUEST",

        description:
          `Deleted audit request ${requestNumber}.`,

        request,

        metadata: {
          deletedRequestNumber:
            requestNumber,
        },
      });

      return res.status(200).json({
        success: true,

        message:
          "Audit request deleted successfully.",
      });
    } catch (error) {
      console.error(
        "Delete audit request error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to delete audit request.",
      });
    }
  };

/*
|--------------------------------------------------------------------------
| GET REQUEST STATS
|--------------------------------------------------------------------------
|
| GET /api/audit-requests/stats
|
|--------------------------------------------------------------------------
*/

export const getAuditRequestStats =
  async (req, res) => {
    try {
      const [
        total,
        newRequests,
        underReview,
        contacted,
        quoted,
        approved,
        scheduled,
        converted,
        rejected,
        cancelled,
        urgent,
        high,
      ] = await Promise.all([
        AuditRequest.countDocuments(),

        AuditRequest.countDocuments({
          status: "new",
        }),

        AuditRequest.countDocuments({
          status: "under_review",
        }),

        AuditRequest.countDocuments({
          status: "contacted",
        }),

        AuditRequest.countDocuments({
          status: "quoted",
        }),

        AuditRequest.countDocuments({
          status: "approved",
        }),

        AuditRequest.countDocuments({
          status: "scheduled",
        }),

        AuditRequest.countDocuments({
          status: "converted",
        }),

        AuditRequest.countDocuments({
          status: "rejected",
        }),

        AuditRequest.countDocuments({
          status: "cancelled",
        }),

        AuditRequest.countDocuments({
          priority: "urgent",
        }),

        AuditRequest.countDocuments({
          priority: "high",
        }),
      ]);

      /*
      |--------------------------------------------------------------------------
      | TOTAL ESTIMATED VALUE
      |--------------------------------------------------------------------------
      */

      const totalValueResult =
        await AuditRequest.aggregate([
          {
            $match: {
              status: {
                $nin: [
                  "rejected",
                  "cancelled",
                ],
              },
            },
          },

          {
            $group: {
              _id: null,

              total: {
                $sum:
                  "$estimatedTotal",
              },
            },
          },
        ]);

      const totalEstimatedValue =
        totalValueResult[0]
          ?.total || 0;

      return res.status(200).json({
        success: true,

        stats: {
          total,

          new:
            newRequests,

          underReview,

          contacted,

          quoted,

          approved,

          scheduled,

          converted,

          rejected,

          cancelled,

          urgent,

          high,

          totalEstimatedValue,
        },
      });
    } catch (error) {
      console.error(
        "Audit request stats error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch audit request statistics.",
      });
    }
  };




























// import mongoose from "mongoose";

// import AuditRequest from "../models/AuditRequest.js";
// import User from "../models/User.js";
// import ActivityLog from "../models/ActivityLog.js";

// /*
// |--------------------------------------------------------------------------
// | REQUEST NUMBER
// |--------------------------------------------------------------------------
// */

// const generateRequestNumber = async () => {
//   const year = new Date().getFullYear();

//   for (let attempt = 0; attempt < 20; attempt++) {
//     const random = Math.floor(
//       100000 + Math.random() * 900000
//     );

//     const requestNumber =
//       `REQ-${year}-${random}`;

//     const exists =
//       await AuditRequest.exists({
//         requestNumber,
//       });

//     if (!exists) {
//       return requestNumber;
//     }
//   }

//   throw new Error(
//     "Unable to generate unique request number."
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | SERVICE PRICES
// |--------------------------------------------------------------------------
// |
// | IMPORTANT:
// | Keep this list synchronized with the public Audits.tsx pricing.
// |
// |--------------------------------------------------------------------------
// */

// const servicePrices = {
//   "Food Safety / Hygiene Audit": 8000,
//   "Restaurant Audit": 6000,
//   "HACCP / Food Safety Consultation": 10000,
//   "FSSAI Compliance Assistance": 5000,
//   "Food Safety Documentation": 7000,
//   "Staff Food Safety Training": 1500,
//   "HACCP Training": 4000,
//   "PCQI / Preventive Controls Support": 8000,
//   "Pest Control Coordination": 3000,
//   "Facility / Kitchen Hygiene Inspection": 5000,
//   "Food Testing / Laboratory Coordination": 6000,
// };

// /*
// |--------------------------------------------------------------------------
// | CALCULATE ESTIMATED TOTAL
// |--------------------------------------------------------------------------
// */

// const calculateEstimatedTotal = (
//   services = []
// ) => {
//   if (!Array.isArray(services)) {
//     return 0;
//   }

//   return services.reduce(
//     (total, service) => {
//       const normalizedService =
//         String(service || "").trim();

//       const price =
//         servicePrices[normalizedService];

//       return typeof price === "number"
//         ? total + price
//         : total;
//     },
//     0
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | NORMALIZE ARRAY
// |--------------------------------------------------------------------------
// |
// | FormData sends arrays as JSON strings.
// |
// | Example:
// |
// | '["Restaurant Audit","HACCP Training"]'
// |
// |--------------------------------------------------------------------------
// */

// const normalizeArray = (value) => {
//   if (Array.isArray(value)) {
//     return value
//       .map((item) =>
//         String(item || "").trim()
//       )
//       .filter(Boolean);
//   }

//   if (
//     typeof value === "string" &&
//     value.trim()
//   ) {
//     try {
//       const parsed =
//         JSON.parse(value);

//       if (Array.isArray(parsed)) {
//         return parsed
//           .map((item) =>
//             String(item || "").trim()
//           )
//           .filter(Boolean);
//       }
//     } catch {
//       return value
//         .split(",")
//         .map((item) =>
//           item.trim()
//         )
//         .filter(Boolean);
//     }
//   }

//   return [];
// };

// /*
// |--------------------------------------------------------------------------
// | BOOLEAN HELPER
// |--------------------------------------------------------------------------
// */

// const toBoolean = (
//   value,
//   defaultValue = false
// ) => {
//   if (
//     value === true ||
//     value === "true" ||
//     value === 1 ||
//     value === "1"
//   ) {
//     return true;
//   }

//   if (
//     value === false ||
//     value === "false" ||
//     value === 0 ||
//     value === "0"
//   ) {
//     return false;
//   }

//   return defaultValue;
// };

// /*
// |--------------------------------------------------------------------------
// | STRING HELPER
// |--------------------------------------------------------------------------
// */

// const cleanString = (value) => {
//   if (
//     value === undefined ||
//     value === null
//   ) {
//     return "";
//   }

//   return String(value).trim();
// };

// /*
// |--------------------------------------------------------------------------
// | CURRENT USER NAME
// |--------------------------------------------------------------------------
// */

// const getUserName = (user) => {
//   if (!user) {
//     return "";
//   }

//   if (user.fullName) {
//     return String(
//       user.fullName
//     ).trim();
//   }

//   return `${user.firstName || ""} ${
//     user.lastName || ""
//   }`.trim();
// };

// /*
// |--------------------------------------------------------------------------
// | VALID OBJECT ID
// |--------------------------------------------------------------------------
// */

// const isValidObjectId = (id) => {
//   return mongoose.Types.ObjectId.isValid(
//     id
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | CLIENT IP
// |--------------------------------------------------------------------------
// */

// const getClientIp = (req) => {
//   return (
//     req.headers["x-forwarded-for"]
//       ?.split(",")[0]
//       ?.trim() ||
//     req.socket?.remoteAddress ||
//     req.ip ||
//     ""
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | ACTIVITY LOG
// |--------------------------------------------------------------------------
// |
// | ActivityLog does not have an "auditRequest" target type.
// |
// | Therefore:
// |
// | category: "audit"
// | targetType: "Other"
// |
// |--------------------------------------------------------------------------
// */

// const createActivityLog = async ({
//   req,
//   action,
//   description,
//   request,
//   status = "success",
//   errorMessage = "",
//   metadata = {},
// }) => {
//   try {
//     if (!req?.user) {
//       return;
//     }

//     await ActivityLog.create({
//       user: req.user._id,

//       userName:
//         getUserName(req.user),

//       userEmail:
//         req.user.email || "",

//       userRole:
//         req.user.role,

//       action,

//       category: "audit",

//       description,

//       targetType: "Other",

//       targetId:
//         request?._id || null,

//       targetName:
//         request?.requestNumber || "",

//       metadata,

//       ipAddress:
//         getClientIp(req),

//       userAgent:
//         req.headers["user-agent"] ||
//         "",

//       method:
//         req.method || "OTHER",

//       endpoint:
//         req.originalUrl || "",

//       status,

//       errorMessage,
//     });
//   } catch (error) {
//     /*
//     | Activity logging should NEVER break the
//     | main request.
//     */
//     console.error(
//       "Audit request activity log error:",
//       error
//     );
//   }
// };

// /*
// |--------------------------------------------------------------------------
// | PUBLIC CREATE REQUEST
// |--------------------------------------------------------------------------
// |
// | POST /api/audit-requests
// |
// | NO LOGIN REQUIRED.
// |
// | Supports:
// |
// | - Normal JSON
// | - multipart/form-data
// | - uploaded documents
// |
// |--------------------------------------------------------------------------
// */

// export const createAuditRequest = async (
//   req,
//   res
// ) => {
//   let createdRequest = null;

//   try {
//     const body = req.body || {};

//     const {
//       services,
//       otherService,
//       businessType,
//       businessName,
//       brandName,
//       ownerName,
//       contactPerson,
//       designation,
//       mobileNumber,
//       email,
//       businessAddress,
//       city,
//       district,
//       state,
//       pincode,

//       manufacturingStatus,
//       manufacturingType,
//       manufacturedProducts,
//       manufacturingCapacity,
//       manufacturingUnits,
//       manufacturingArea,
//       manufacturingEmployees,
//       manufacturingFoodHandlers,
//       manufacturingOperatingSince,

//       restaurantType,
//       restaurantOutlets,
//       restaurantSeating,
//       restaurantKitchens,
//       restaurantDailyCustomers,
//       restaurantOperatingSince,
//       restaurantCuisine,
//       restaurantEmployees,
//       restaurantFoodHandlers,

//       cloudKitchenModel,
//       cloudNumberOfBrands,
//       cloudKitchenArea,
//       cloudNumberOfKitchens,
//       cloudDailyOrders,
//       cloudOperatingSince,
//       cloudCuisine,
//       cloudEmployees,
//       cloudFoodHandlers,
//       cloudPlatforms,

//       cafeType,
//       cafeSeating,
//       cafeOutlets,
//       cafeDailyCustomers,
//       cafeOperatingSince,
//       cafeCuisine,
//       cafeEmployees,
//       cafeFoodHandlers,
//       cafePreparationArea,

//       hotelCategory,
//       hotelRooms,
//       hotelRestaurants,
//       hotelKitchens,
//       hotelDailyCovers,
//       hotelOperatingSince,
//       hotelCuisine,
//       hotelFoodOperations,
//       hotelEmployees,
//       hotelFoodHandlers,
//       hotelBanquetCapacity,

//       fssaiLicense,
//       fssaiNumber,
//       haccpSystem,
//       haccpDetails,
//       sopAvailable,
//       foodSafetyAudit,
//       previousAuditDetails,
//       lastAuditDate,
//       auditConductedBy,
//       majorFindings,

//       certifications,
//       requirements,
//       requirementDescription,
//       expectedTimeline,

//       documentTypes,
//       pricingAcknowledged,

//       preferredAuditDate,
//       preferredTime,
//       numberOfLocations,
//       locationsSimilar,
//       requireAuditReport,
//       requireCapa,

//       hearAboutUs,
//       hearAboutOther,

//       finalConfirmation,
//       allowContact,
//     } = body;

//     /*
//     |--------------------------------------------------------------------------
//     | REQUIRED FIELDS
//     |--------------------------------------------------------------------------
//     */

//     if (
//       !businessType ||
//       !businessName?.trim() ||
//       !ownerName?.trim() ||
//       !contactPerson?.trim() ||
//       !mobileNumber?.trim() ||
//       !email?.trim() ||
//       !businessAddress?.trim()
//     ) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Please complete all required business and contact information.",
//       });
//     }

//     /*
//     |--------------------------------------------------------------------------
//     | BUSINESS TYPE VALIDATION
//     |--------------------------------------------------------------------------
//     */

//     const allowedBusinessTypes = [
//       "restaurant",
//       "cloud-kitchen",
//       "cafe",
//       "hotel",
//     ];

//     if (
//       !allowedBusinessTypes.includes(
//         businessType
//       )
//     ) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Invalid business type.",
//       });
//     }

//     /*
//     |--------------------------------------------------------------------------
//     | EMAIL VALIDATION
//     |--------------------------------------------------------------------------
//     */

//     const normalizedEmail =
//       cleanString(email).toLowerCase();

//     const emailRegex =
//       /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

//     if (!emailRegex.test(normalizedEmail)) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Please provide a valid email address.",
//       });
//     }

//     /*
//     |--------------------------------------------------------------------------
//     | SERVICES
//     |--------------------------------------------------------------------------
//     */

//     const normalizedServices =
//       normalizeArray(services);

//     if (
//       normalizedServices.length === 0
//     ) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Please select at least one service.",
//       });
//     }

//     /*
//     |--------------------------------------------------------------------------
//     | FINAL CONFIRMATION
//     |--------------------------------------------------------------------------
//     */

//     const confirmed =
//       toBoolean(
//         finalConfirmation,
//         false
//       );

//     if (!confirmed) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Please confirm that the information provided is accurate.",
//       });
//     }

//     /*
//     |--------------------------------------------------------------------------
//     | ARRAYS
//     |--------------------------------------------------------------------------
//     */

//     const normalizedCertifications =
//       normalizeArray(
//         certifications
//       );

//     const normalizedRequirements =
//       normalizeArray(
//         requirements
//       );

//     const normalizedDocumentTypes =
//       normalizeArray(
//         documentTypes
//       );

//     /*
//     |--------------------------------------------------------------------------
//     | PRICING
//     |--------------------------------------------------------------------------
//     |
//     | Never trust the amount sent by the frontend.
//     | Calculate it again on the backend.
//     |
//     |--------------------------------------------------------------------------
//     */

//     const estimatedTotal =
//       calculateEstimatedTotal(
//         normalizedServices
//       );

//     const acknowledged =
//       toBoolean(
//         pricingAcknowledged,
//         false
//       );

//     /*
//     |--------------------------------------------------------------------------
//     | DOCUMENT FILES
//     |--------------------------------------------------------------------------
//     |
//     | Multer may provide:
//     |
//     | req.files = []
//     |
//     | OR:
//     |
//     | req.files.documents = []
//     |
//     |--------------------------------------------------------------------------
//     */

//     let uploadedFiles = [];

//     if (Array.isArray(req.files)) {
//       uploadedFiles = req.files;
//     } else if (
//       req.files &&
//       Array.isArray(
//         req.files.documents
//       )
//     ) {
//       uploadedFiles =
//         req.files.documents;
//     }

//     /*
//     |--------------------------------------------------------------------------
//     | BUILD DOCUMENT RECORDS
//     |--------------------------------------------------------------------------
//     */

//     const uploadedDocuments =
//       uploadedFiles.map(
//         (file, index) => {
//           const originalName =
//             file.originalname ||
//             file.filename ||
//             "";

//           const fileName =
//             file.filename ||
//             "";

//           const extension =
//             originalName.includes(".")
//               ? originalName
//                   .split(".")
//                   .pop()
//                   .toLowerCase()
//               : "";

//           return {
//             originalFileName:
//               originalName,

//             fileName,

//             mimeType:
//               file.mimetype || "",

//             fileSize:
//               Number(file.size || 0),

//             fileExtension:
//               extension,

//             fileUrl:
//               file.path
//                 ? file.path
//                 : file.filename
//                 ? `/uploads/${file.filename}`
//                 : "",

//             storagePath:
//               file.path ||
//               file.destination ||
//               "",

//             documentType:
//               normalizedDocumentTypes[
//                 index
//               ] || "",

//             storageProvider:
//               "local",

//             uploadedAt:
//               new Date(),

//             notes: "",
//           };
//         }
//       );

//     /*
//     |--------------------------------------------------------------------------
//     | REQUEST NUMBER
//     |--------------------------------------------------------------------------
//     */

//     const requestNumber =
//       await generateRequestNumber();

//     /*
//     |--------------------------------------------------------------------------
//     | CREATE REQUEST
//     |--------------------------------------------------------------------------
//     */

//     createdRequest =
//       await AuditRequest.create({
//         requestNumber,

//         status: "new",

//         priority: "normal",

//         services:
//           normalizedServices,

//         otherService:
//           cleanString(otherService),

//         estimatedTotal,

//         pricingAcknowledged:
//           acknowledged,

//         businessType:

//           cleanString(
//             businessType
//           ),

//         businessName:
//           cleanString(
//             businessName
//           ),

//         brandName:
//           cleanString(
//             brandName
//           ),

//         ownerName:
//           cleanString(
//             ownerName
//           ),

//         contactPerson:
//           cleanString(
//             contactPerson
//           ),

//         designation:
//           cleanString(
//             designation
//           ),

//         mobileNumber:
//           cleanString(
//             mobileNumber
//           ),

//         email:
//           normalizedEmail,

//         businessAddress:
//           cleanString(
//             businessAddress
//           ),

//         city:
//           cleanString(city),

//         district:
//           cleanString(
//             district
//           ),

//         state:
//           cleanString(state),

//         pincode:
//           cleanString(
//             pincode
//           ),

//         /*
//         | Manufacturing
//         */

//         manufacturingStatus:
//           cleanString(
//             manufacturingStatus
//           ),

//         manufacturingType:
//           cleanString(
//             manufacturingType
//           ),

//         manufacturedProducts:
//           cleanString(
//             manufacturedProducts
//           ),

//         manufacturingCapacity:
//           cleanString(
//             manufacturingCapacity
//           ),

//         manufacturingUnits:
//           cleanString(
//             manufacturingUnits
//           ),

//         manufacturingArea:
//           cleanString(
//             manufacturingArea
//           ),

//         manufacturingEmployees:
//           cleanString(
//             manufacturingEmployees
//           ),

//         manufacturingFoodHandlers:
//           cleanString(
//             manufacturingFoodHandlers
//           ),

//         manufacturingOperatingSince:
//           cleanString(
//             manufacturingOperatingSince
//           ),

//         /*
//         | Restaurant
//         */

//         restaurantType:
//           cleanString(
//             restaurantType
//           ),

//         restaurantOutlets:
//           cleanString(
//             restaurantOutlets
//           ),

//         restaurantSeating:
//           cleanString(
//             restaurantSeating
//           ),

//         restaurantKitchens:
//           cleanString(
//             restaurantKitchens
//           ),

//         restaurantDailyCustomers:
//           cleanString(
//             restaurantDailyCustomers
//           ),

//         restaurantOperatingSince:
//           cleanString(
//             restaurantOperatingSince
//           ),

//         restaurantCuisine:
//           cleanString(
//             restaurantCuisine
//           ),

//         restaurantEmployees:
//           cleanString(
//             restaurantEmployees
//           ),

//         restaurantFoodHandlers:
//           cleanString(
//             restaurantFoodHandlers
//           ),

//         /*
//         | Cloud Kitchen
//         */

//         cloudKitchenModel:
//           cleanString(
//             cloudKitchenModel
//           ),

//         cloudNumberOfBrands:
//           cleanString(
//             cloudNumberOfBrands
//           ),

//         cloudKitchenArea:
//           cleanString(
//             cloudKitchenArea
//           ),

//         cloudNumberOfKitchens:
//           cleanString(
//             cloudNumberOfKitchens
//           ),

//         cloudDailyOrders:
//           cleanString(
//             cloudDailyOrders
//           ),

//         cloudOperatingSince:
//           cleanString(
//             cloudOperatingSince
//           ),

//         cloudCuisine:
//           cleanString(
//             cloudCuisine
//           ),

//         cloudEmployees:
//           cleanString(
//             cloudEmployees
//           ),

//         cloudFoodHandlers:
//           cleanString(
//             cloudFoodHandlers
//           ),

//         cloudPlatforms:
//           cleanString(
//             cloudPlatforms
//           ),

//         /*
//         | Cafe
//         */

//         cafeType:
//           cleanString(
//             cafeType
//           ),

//         cafeSeating:
//           cleanString(
//             cafeSeating
//           ),

//         cafeOutlets:
//           cleanString(
//             cafeOutlets
//           ),

//         cafeDailyCustomers:
//           cleanString(
//             cafeDailyCustomers
//           ),

//         cafeOperatingSince:
//           cleanString(
//             cafeOperatingSince
//           ),

//         cafeCuisine:
//           cleanString(
//             cafeCuisine
//           ),

//         cafeEmployees:
//           cleanString(
//             cafeEmployees
//           ),

//         cafeFoodHandlers:
//           cleanString(
//             cafeFoodHandlers
//           ),

//         cafePreparationArea:
//           cleanString(
//             cafePreparationArea
//           ),

//         /*
//         | Hotel
//         */

//         hotelCategory:
//           cleanString(
//             hotelCategory
//           ),

//         hotelRooms:
//           cleanString(
//             hotelRooms
//           ),

//         hotelRestaurants:
//           cleanString(
//             hotelRestaurants
//           ),

//         hotelKitchens:
//           cleanString(
//             hotelKitchens
//           ),

//         hotelDailyCovers:
//           cleanString(
//             hotelDailyCovers
//           ),

//         hotelOperatingSince:
//           cleanString(
//             hotelOperatingSince
//           ),

//         hotelCuisine:
//           cleanString(
//             hotelCuisine
//           ),

//         hotelFoodOperations:
//           cleanString(
//             hotelFoodOperations
//           ),

//         hotelEmployees:
//           cleanString(
//             hotelEmployees
//           ),

//         hotelFoodHandlers:
//           cleanString(
//             hotelFoodHandlers
//           ),

//         hotelBanquetCapacity:
//           cleanString(
//             hotelBanquetCapacity
//           ),

//         /*
//         | Compliance
//         */

//         fssaiLicense:
//           cleanString(
//             fssaiLicense
//           ),

//         fssaiNumber:
//           cleanString(
//             fssaiNumber
//           ),

//         haccpSystem:
//           cleanString(
//             haccpSystem
//           ),

//         haccpDetails:
//           cleanString(
//             haccpDetails
//           ),

//         sopAvailable:
//           cleanString(
//             sopAvailable
//           ),

//         foodSafetyAudit:
//           cleanString(
//             foodSafetyAudit
//           ),

//         previousAuditDetails:
//           cleanString(
//             previousAuditDetails
//           ),

//         lastAuditDate:
//           cleanString(
//             lastAuditDate
//           ),

//         auditConductedBy:
//           cleanString(
//             auditConductedBy
//           ),

//         majorFindings:
//           cleanString(
//             majorFindings
//           ),

//         certifications:
//           normalizedCertifications,

//         /*
//         | Requirements
//         */

//         requirements:
//           normalizedRequirements,

//         requirementDescription:
//           cleanString(
//             requirementDescription
//           ),

//         expectedTimeline:
//           cleanString(
//             expectedTimeline
//           ),

//         /*
//         | Documents
//         */

//         documentTypes:
//           normalizedDocumentTypes,

//         uploadedDocuments,

//         /*
//         | Scheduling
//         */

//         preferredAuditDate:
//           cleanString(
//             preferredAuditDate
//           ),

//         preferredTime:
//           cleanString(
//             preferredTime
//           ),

//         numberOfLocations:
//           cleanString(
//             numberOfLocations
//           ) || "1",

//         locationsSimilar:
//           cleanString(
//             locationsSimilar
//           ),

//         requireAuditReport:
//           cleanString(
//             requireAuditReport
//           ),

//         requireCapa:
//           cleanString(
//             requireCapa
//           ),

//         /*
//         | Marketing
//         */

//         hearAboutUs:
//           cleanString(
//             hearAboutUs
//           ),

//         hearAboutOther:
//           cleanString(
//             hearAboutOther
//           ),

//         /*
//         | Confirmation
//         */

//         finalConfirmation:
//           confirmed,

//         allowContact:
//           toBoolean(
//             allowContact,
//             true
//           ),

//         /*
//         | Request source information
//         */

//         ipAddress:
//           getClientIp(req),

//         userAgent:
//           req.headers[
//             "user-agent"
//           ] || "",

//         source: "website",

//         metadata: {
//           submittedWithFiles:
//             uploadedFiles.length > 0,

//           uploadedFileCount:
//             uploadedFiles.length,

//           servicePricesAtSubmission:
//             normalizedServices.reduce(
//               (result, service) => {
//                 if (
//                   typeof servicePrices[
//                     service
//                   ] === "number"
//                 ) {
//                   result[service] =
//                     servicePrices[
//                       service
//                     ];
//                 }

//                 return result;
//               },
//               {}
//             ),
//         },
//       });

//     /*
//     |--------------------------------------------------------------------------
//     | RESPONSE
//     |--------------------------------------------------------------------------
//     */

//     return res.status(201).json({
//       success: true,

//       message:
//         "Your audit request has been submitted successfully.",

//       request: {
//         id:
//           createdRequest._id,

//         requestNumber:
//           createdRequest.requestNumber,

//         status:
//           createdRequest.status,

//         businessName:
//           createdRequest.businessName,

//         estimatedTotal:
//           createdRequest.estimatedTotal,

//         documentCount:
//           createdRequest.uploadedDocuments
//             ?.length || 0,

//         createdAt:
//           createdRequest.createdAt,
//       },
//     });
//   } catch (error) {
//     console.error(
//       "Create audit request error:",
//       error
//     );

//     /*
//     |--------------------------------------------------------------------------
//     | MONGOOSE VALIDATION ERROR
//     |--------------------------------------------------------------------------
//     */

//     if (
//       error?.name ===
//       "ValidationError"
//     ) {
//       const validationErrors =
//         Object.values(
//           error.errors || {}
//         ).map(
//           (item) => item.message
//         );

//       return res.status(400).json({
//         success: false,
//         message:
//           validationErrors.join(
//             ", "
//           ) ||
//           "Please check the submitted information.",
//       });
//     }

//     /*
//     |--------------------------------------------------------------------------
//     | DUPLICATE REQUEST NUMBER
//     |--------------------------------------------------------------------------
//     */

//     if (
//       error?.code === 11000
//     ) {
//       return res.status(409).json({
//         success: false,
//         message:
//           "A request with this number already exists. Please submit again.",
//       });
//     }

//     return res.status(500).json({
//       success: false,
//       message:
//         "Unable to submit your request. Please try again later.",
//     });
//   }
// };

// /*
// |--------------------------------------------------------------------------
// | GET REQUESTS
// |--------------------------------------------------------------------------
// |
// | GET /api/audit-requests
// |
// | SuperAdmin / Admin only.
// |
// |--------------------------------------------------------------------------
// */

// export const getAuditRequests = async (
//   req,
//   res
// ) => {
//   try {
//     const {
//       page = 1,
//       limit = 20,
//       status,
//       priority,
//       businessType,
//       search,
//       sort = "newest",
//     } = req.query;

//     const pageNumber =
//       Math.max(
//         Number(page) || 1,
//         1
//       );

//     const limitNumber =
//       Math.min(
//         Math.max(
//           Number(limit) || 20,
//           1
//         ),
//         100
//       );

//     const filter = {};

//     /*
//     |--------------------------------------------------------------------------
//     | FILTERS
//     |--------------------------------------------------------------------------
//     */

//     if (status) {
//       filter.status = status;
//     }

//     if (priority) {
//       filter.priority = priority;
//     }

//     if (businessType) {
//       filter.businessType =
//         businessType;
//     }

//     /*
//     |--------------------------------------------------------------------------
//     | SEARCH
//     |--------------------------------------------------------------------------
//     */

//     if (
//       search &&
//       String(search).trim()
//     ) {
//       const searchRegex =
//         new RegExp(
//           String(search).trim(),
//           "i"
//         );

//       filter.$or = [
//         {
//           requestNumber:
//             searchRegex,
//         },
//         {
//           businessName:
//             searchRegex,
//         },
//         {
//           brandName:
//             searchRegex,
//         },
//         {
//           ownerName:
//             searchRegex,
//         },
//         {
//           contactPerson:
//             searchRegex,
//         },
//         {
//           email:
//             searchRegex,
//         },
//         {
//           mobileNumber:
//             searchRegex,
//         },
//         {
//           city:
//             searchRegex,
//         },
//       ];
//     }

//     /*
//     |--------------------------------------------------------------------------
//     | SORT
//     |--------------------------------------------------------------------------
//     */

//     let sortObject = {
//       createdAt: -1,
//     };

//     if (sort === "oldest") {
//       sortObject = {
//         createdAt: 1,
//       };
//     }

//     if (sort === "priority") {
//       sortObject = {
//         priority: -1,
//         createdAt: -1,
//       };
//     }

//     if (sort === "status") {
//       sortObject = {
//         status: 1,
//         createdAt: -1,
//       };
//     }

//     /*
//     |--------------------------------------------------------------------------
//     | PAGINATION
//     |--------------------------------------------------------------------------
//     */

//     const skip =
//       (pageNumber - 1) *
//       limitNumber;

//     const [
//       requests,
//       total,
//     ] = await Promise.all([
//       AuditRequest.find(filter)
//         .populate(
//           "assignedTo",
//           "firstName lastName email role designation"
//         )
//         .populate(
//           "reviewedBy",
//           "firstName lastName email role"
//         )
//         .sort(sortObject)
//         .skip(skip)
//         .limit(limitNumber)
//         .lean(),

//       AuditRequest.countDocuments(
//         filter
//       ),
//     ]);

//     return res.status(200).json({
//       success: true,

//       requests,

//       pagination: {
//         page: pageNumber,

//         limit: limitNumber,

//         total,

//         pages:
//           Math.ceil(
//             total /
//               limitNumber
//           ),
//       },
//     });
//   } catch (error) {
//     console.error(
//       "Get audit requests error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message:
//         "Unable to fetch audit requests.",
//     });
//   }
// };

// /*
// |--------------------------------------------------------------------------
// | GET SINGLE REQUEST
// |--------------------------------------------------------------------------
// |
// | GET /api/audit-requests/:id
// |
// |--------------------------------------------------------------------------
// */

// export const getAuditRequestById =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       if (
//         !isValidObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid audit request ID.",
//         });
//       }

//       const request =
//         await AuditRequest.findById(
//           id
//         )
//           .populate(
//             "assignedTo",
//             "firstName lastName email role designation specialization"
//           )
//           .populate(
//             "reviewedBy",
//             "firstName lastName email role"
//           )
//           .populate(
//             "convertedBy",
//             "firstName lastName email role"
//           )
//           .populate(
//             "convertedToRestaurant"
//           )
//           .populate(
//             "convertedToAudit"
//           );

//       if (!request) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Audit request not found.",
//         });
//       }

//       return res.status(200).json({
//         success: true,
//         request,
//       });
//     } catch (error) {
//       console.error(
//         "Get audit request error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to fetch audit request.",
//       });
//     }
//   };

// /*
// |--------------------------------------------------------------------------
// | UPDATE REQUEST
// |--------------------------------------------------------------------------
// |
// | PUT /api/audit-requests/:id
// |
// | Admin / SuperAdmin.
// |
// |--------------------------------------------------------------------------
// */

// export const updateAuditRequest =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       if (
//         !isValidObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid audit request ID.",
//         });
//       }

//       const request =
//         await AuditRequest.findById(
//           id
//         );

//       if (!request) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Audit request not found.",
//         });
//       }

//       const {
//         status,
//         priority,
//         adminNotes,
//         rejectionReason,
//         cancellationReason,
//       } = req.body;

//       /*
//       |--------------------------------------------------------------------------
//       | STATUS
//       |--------------------------------------------------------------------------
//       */

//       if (
//         status !== undefined
//       ) {
//         const allowedStatuses = [
//           "new",
//           "under_review",
//           "contacted",
//           "quoted",
//           "approved",
//           "scheduled",
//           "converted",
//           "rejected",
//           "cancelled",
//         ];

//         if (
//           !allowedStatuses.includes(
//             status
//           )
//         ) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "Invalid request status.",
//           });
//         }

//         request.status =
//           status;
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | PRIORITY
//       |--------------------------------------------------------------------------
//       */

//       if (
//         priority !== undefined
//       ) {
//         const allowedPriorities = [
//           "low",
//           "normal",
//           "high",
//           "urgent",
//         ];

//         if (
//           !allowedPriorities.includes(
//             priority
//           )
//         ) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "Invalid request priority.",
//           });
//         }

//         request.priority =
//           priority;
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | NOTES
//       |--------------------------------------------------------------------------
//       */

//       if (
//         adminNotes !== undefined
//       ) {
//         request.adminNotes =
//           cleanString(
//             adminNotes
//           );
//       }

//       if (
//         rejectionReason !==
//         undefined
//       ) {
//         request.rejectionReason =
//           cleanString(
//             rejectionReason
//           );
//       }

//       if (
//         cancellationReason !==
//         undefined
//       ) {
//         request.cancellationReason =
//           cleanString(
//             cancellationReason
//           );
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | REVIEW INFORMATION
//       |--------------------------------------------------------------------------
//       */

//       if (req.user) {
//         request.reviewedBy =
//           req.user._id;

//         request.reviewedByName =
//           getUserName(
//             req.user
//           );

//         request.reviewedAt =
//           new Date();
//       }

//       await request.save();

//       await createActivityLog({
//         req,

//         action:
//           "UPDATE_AUDIT_REQUEST",

//         description:
//           `Updated audit request ${request.requestNumber}.`,

//         request,

//         metadata: {
//           status:
//             request.status,

//           priority:
//             request.priority,
//         },
//       });

//       return res.status(200).json({
//         success: true,

//         message:
//           "Audit request updated successfully.",

//         request,
//       });
//     } catch (error) {
//       console.error(
//         "Update audit request error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to update audit request.",
//       });
//     }
//   };

// /*
// |--------------------------------------------------------------------------
// | ASSIGN REQUEST
// |--------------------------------------------------------------------------
// |
// | PUT /api/audit-requests/:id/assign
// |
// | Assigns the incoming request to an Admin.
// |
// |--------------------------------------------------------------------------
// */

// export const assignAuditRequest =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       const {
//         assignedTo,
//       } = req.body;

//       if (
//         !isValidObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid audit request ID.",
//         });
//       }

//       if (
//         !isValidObjectId(
//           assignedTo
//         )
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Valid admin user ID is required.",
//         });
//       }

//       const request =
//         await AuditRequest.findById(
//           id
//         );

//       if (!request) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Audit request not found.",
//         });
//       }

//       const assignedUser =
//         await User.findOne({
//           _id: assignedTo,

//           role: {
//             $in: [
//               "admin",
//               "superadmin",
//             ],
//           },

//           isDeleted: false,
//         });

//       if (!assignedUser) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Admin or SuperAdmin user not found.",
//         });
//       }

//       request.assignedTo =
//         assignedUser._id;

//       request.assignedToName =
//         getUserName(
//           assignedUser
//         );

//       request.assignedAt =
//         new Date();

//       if (
//         request.status ===
//         "new"
//       ) {
//         request.status =
//           "under_review";
//       }

//       await request.save();

//       await createActivityLog({
//         req,

//         action:
//           "ASSIGN_AUDIT_REQUEST",

//         description:
//           `Assigned audit request ${request.requestNumber} to ${getUserName(
//             assignedUser
//           )}.`,

//         request,

//         metadata: {
//           assignedTo:
//             assignedUser._id,

//           assignedToName:
//             getUserName(
//               assignedUser
//             ),
//         },
//       });

//       return res.status(200).json({
//         success: true,

//         message:
//           "Audit request assigned successfully.",

//         request,
//       });
//     } catch (error) {
//       console.error(
//         "Assign audit request error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to assign audit request.",
//       });
//     }
//   };

// /*
// |--------------------------------------------------------------------------
// | ADD CONTACT HISTORY
// |--------------------------------------------------------------------------
// |
// | POST /api/audit-requests/:id/contact
// |
// |--------------------------------------------------------------------------
// */

// export const addContactHistory =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       const {
//         type = "note",
//         note = "",
//       } = req.body;

//       if (
//         !isValidObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid audit request ID.",
//         });
//       }

//       if (
//         !cleanString(note)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Contact note is required.",
//         });
//       }

//       const allowedTypes = [
//         "call",
//         "email",
//         "whatsapp",
//         "meeting",
//         "note",
//         "other",
//       ];

//       if (
//         !allowedTypes.includes(
//           type
//         )
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid contact history type.",
//         });
//       }

//       const request =
//         await AuditRequest.findById(
//           id
//         );

//       if (!request) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Audit request not found.",
//         });
//       }

//       request.contactHistory.push({
//         type,

//         note:
//           cleanString(note),

//         contactedBy:
//           req.user?._id ||
//           null,

//         contactedByName:
//           getUserName(
//             req.user
//           ),

//         contactedAt:
//           new Date(),
//       });

//       if (
//         request.status ===
//         "new" ||
//         request.status ===
//         "under_review"
//       ) {
//         request.status =
//           "contacted";
//       }

//       request.reviewedBy =
//         req.user?._id ||
//         null;

//       request.reviewedByName =
//         getUserName(
//           req.user
//         );

//       request.reviewedAt =
//         new Date();

//       await request.save();

//       await createActivityLog({
//         req,

//         action:
//           "CONTACT_AUDIT_REQUEST",

//         description:
//           `Added contact history to audit request ${request.requestNumber}.`,

//         request,

//         metadata: {
//           contactType:
//             type,
//         },
//       });

//       return res.status(200).json({
//         success: true,

//         message:
//           "Contact history added successfully.",

//         request,
//       });
//     } catch (error) {
//       console.error(
//         "Add contact history error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to add contact history.",
//       });
//     }
//   };

// /*
// |--------------------------------------------------------------------------
// | DELETE REQUEST
// |--------------------------------------------------------------------------
// |
// | DELETE /api/audit-requests/:id
// |
// | This permanently deletes the request record.
// |
// | Uploaded files are intentionally NOT deleted automatically here.
// | File cleanup can be added later after the storage strategy is finalized.
// |
// |--------------------------------------------------------------------------
// */

// export const deleteAuditRequest =
//   async (req, res) => {
//     try {
//       const { id } =
//         req.params;

//       if (
//         !isValidObjectId(id)
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid audit request ID.",
//         });
//       }

//       const request =
//         await AuditRequest.findById(
//           id
//         );

//       if (!request) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Audit request not found.",
//         });
//       }

//       const requestNumber =
//         request.requestNumber;

//       await request.deleteOne();

//       await createActivityLog({
//         req,

//         action:
//           "DELETE_AUDIT_REQUEST",

//         description:
//           `Deleted audit request ${requestNumber}.`,

//         request,

//         metadata: {
//           deletedRequestNumber:
//             requestNumber,
//         },
//       });

//       return res.status(200).json({
//         success: true,

//         message:
//           "Audit request deleted successfully.",
//       });
//     } catch (error) {
//       console.error(
//         "Delete audit request error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to delete audit request.",
//       });
//     }
//   };

// /*
// |--------------------------------------------------------------------------
// | GET REQUEST STATS
// |--------------------------------------------------------------------------
// |
// | GET /api/audit-requests/stats
// |
// |--------------------------------------------------------------------------
// */

// export const getAuditRequestStats =
//   async (req, res) => {
//     try {
//       const [
//         total,
//         newRequests,
//         underReview,
//         contacted,
//         quoted,
//         approved,
//         scheduled,
//         converted,
//         rejected,
//         cancelled,
//         urgent,
//         high,
//       ] = await Promise.all([
//         AuditRequest.countDocuments(),

//         AuditRequest.countDocuments({
//           status: "new",
//         }),

//         AuditRequest.countDocuments({
//           status: "under_review",
//         }),

//         AuditRequest.countDocuments({
//           status: "contacted",
//         }),

//         AuditRequest.countDocuments({
//           status: "quoted",
//         }),

//         AuditRequest.countDocuments({
//           status: "approved",
//         }),

//         AuditRequest.countDocuments({
//           status: "scheduled",
//         }),

//         AuditRequest.countDocuments({
//           status: "converted",
//         }),

//         AuditRequest.countDocuments({
//           status: "rejected",
//         }),

//         AuditRequest.countDocuments({
//           status: "cancelled",
//         }),

//         AuditRequest.countDocuments({
//           priority: "urgent",
//         }),

//         AuditRequest.countDocuments({
//           priority: "high",
//         }),
//       ]);

//       /*
//       |--------------------------------------------------------------------------
//       | TOTAL ESTIMATED VALUE
//       |--------------------------------------------------------------------------
//       */

//       const totalValueResult =
//         await AuditRequest.aggregate([
//           {
//             $match: {
//               status: {
//                 $nin: [
//                   "rejected",
//                   "cancelled",
//                 ],
//               },
//             },
//           },

//           {
//             $group: {
//               _id: null,

//               total: {
//                 $sum:
//                   "$estimatedTotal",
//               },
//             },
//           },
//         ]);

//       const totalEstimatedValue =
//         totalValueResult[0]
//           ?.total || 0;

//       return res.status(200).json({
//         success: true,

//         stats: {
//           total,

//           new:
//             newRequests,

//           underReview,

//           contacted,

//           quoted,

//           approved,

//           scheduled,

//           converted,

//           rejected,

//           cancelled,

//           urgent,

//           high,

//           totalEstimatedValue,
//         },
//       });
//     } catch (error) {
//       console.error(
//         "Audit request stats error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to fetch audit request statistics.",
//       });
//     }
//   };