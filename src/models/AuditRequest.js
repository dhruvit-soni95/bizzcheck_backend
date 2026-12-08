import mongoose from "mongoose";

/*
|--------------------------------------------------------------------------
| AUDIT REQUEST MODEL
|--------------------------------------------------------------------------
|
| Stores public audit requests submitted from:
|
|   /audits
|
| IMPORTANT:
|
| AuditRequest is NOT the same as Audit.js.
|
| Flow:
|
|   Customer
|      ↓
|   AuditRequest
|      ↓
|   SuperAdmin / Admin review
|      ↓
|   Contact / Quote / Approval
|      ↓
|   Restaurant
|      ↓
|   Audit
|      ↓
|   Auditor assignment
|      ↓
|   Report
|      ↓
|   Certificate
|
|--------------------------------------------------------------------------
*/

/*
|--------------------------------------------------------------------------
| DOCUMENT SUB-SCHEMA
|--------------------------------------------------------------------------
|
| Stores information about files uploaded from the public audit request
| form.
|
| Actual files are stored by multer in the uploads directory.
| MongoDB stores the file metadata/path.
|
|--------------------------------------------------------------------------
*/

const documentSchema = new mongoose.Schema(
  {
    originalFileName: {
      type: String,
      trim: true,
      default: "",
    },

    fileName: {
      type: String,
      trim: true,
      default: "",
    },

    mimeType: {
      type: String,
      trim: true,
      default: "",
    },

    fileSize: {
      type: Number,
      default: 0,
      min: 0,
    },

    fileExtension: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    fileUrl: {
      type: String,
      trim: true,
      default: "",
    },

    storagePath: {
      type: String,
      trim: true,
      default: "",
    },

    documentType: {
      type: String,
      trim: true,
      default: "",
    },

    storageProvider: {
      type: String,
      enum: [
        "local",
        "cloudinary",
        "s3",
        "other",
      ],
      default: "local",
    },

    uploadedAt: {
      type: Date,
      default: Date.now,
    },

    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    notes: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    _id: true,
  }
);

/*
|--------------------------------------------------------------------------
| CONTACT HISTORY SUB-SCHEMA
|--------------------------------------------------------------------------
|
| Keeps a simple history of admin communication/review actions.
|
|--------------------------------------------------------------------------
*/

const contactHistorySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        "call",
        "email",
        "whatsapp",
        "meeting",
        "note",
        "other",
      ],
      default: "note",
    },

    note: {
      type: String,
      trim: true,
      default: "",
    },

    contactedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    contactedByName: {
      type: String,
      trim: true,
      default: "",
    },

    contactedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: true,
  }
);

/*
|--------------------------------------------------------------------------
| AUDIT REQUEST SCHEMA
|--------------------------------------------------------------------------
*/

const auditRequestSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | REQUEST NUMBER
    |--------------------------------------------------------------------------
    */

    requestNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | REQUEST STATUS
    |--------------------------------------------------------------------------
    |
    | new
    | under_review
    | contacted
    | quoted
    | approved
    | scheduled
    | converted
    | rejected
    | cancelled
    |
    |--------------------------------------------------------------------------
    */

    status: {
      type: String,
      enum: [
        "new",
        "under_review",
        "contacted",
        "quoted",
        "approved",
        "scheduled",
        "converted",
        "rejected",
        "cancelled",
      ],
      default: "new",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | PRIORITY
    |--------------------------------------------------------------------------
    */

    priority: {
      type: String,
      enum: [
        "low",
        "normal",
        "high",
        "urgent",
      ],
      default: "normal",
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | SERVICES
    |--------------------------------------------------------------------------
    */

    services: {
      type: [String],
      default: [],
    },

    otherService: {
      type: String,
      trim: true,
      default: "",
    },

    estimatedTotal: {
      type: Number,
      default: 0,
      min: 0,
    },

    pricingAcknowledged: {
      type: Boolean,
      default: false,
    },

    /*
    |--------------------------------------------------------------------------
    | BUSINESS TYPE
    |--------------------------------------------------------------------------
    */

    businessType: {
      type: String,
      enum: [
        "restaurant",
        "cloud-kitchen",
        "cafe",
        "hotel",
      ],
      required: true,
      index: true,
    },

    /*
    |--------------------------------------------------------------------------
    | BUSINESS DETAILS
    |--------------------------------------------------------------------------
    */

    businessName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    brandName: {
      type: String,
      trim: true,
      default: "",
    },

    ownerName: {
      type: String,
      required: true,
      trim: true,
    },

    contactPerson: {
      type: String,
      required: true,
      trim: true,
    },

    designation: {
      type: String,
      trim: true,
      default: "",
    },

    mobileNumber: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },

    businessAddress: {
      type: String,
      required: true,
      trim: true,
    },

    city: {
      type: String,
      trim: true,
      index: true,
      default: "",
    },

    district: {
      type: String,
      trim: true,
      default: "",
    },

    state: {
      type: String,
      trim: true,
      index: true,
      default: "",
    },

    pincode: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | MANUFACTURING
    |--------------------------------------------------------------------------
    */

    manufacturingStatus: {
      type: String,
      enum: [
        "",
        "Yes",
        "No",
      ],
      default: "",
    },

    manufacturingType: {
      type: String,
      trim: true,
      default: "",
    },

    manufacturedProducts: {
      type: String,
      trim: true,
      default: "",
    },

    manufacturingCapacity: {
      type: String,
      trim: true,
      default: "",
    },

    manufacturingUnits: {
      type: String,
      trim: true,
      default: "",
    },

    manufacturingArea: {
      type: String,
      trim: true,
      default: "",
    },

    manufacturingEmployees: {
      type: String,
      trim: true,
      default: "",
    },

    manufacturingFoodHandlers: {
      type: String,
      trim: true,
      default: "",
    },

    manufacturingOperatingSince: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | RESTAURANT
    |--------------------------------------------------------------------------
    */

    restaurantType: {
      type: String,
      trim: true,
      default: "",
    },

    restaurantOutlets: {
      type: String,
      trim: true,
      default: "",
    },

    restaurantSeating: {
      type: String,
      trim: true,
      default: "",
    },

    restaurantKitchens: {
      type: String,
      trim: true,
      default: "",
    },

    restaurantDailyCustomers: {
      type: String,
      trim: true,
      default: "",
    },

    restaurantOperatingSince: {
      type: String,
      trim: true,
      default: "",
    },

    restaurantCuisine: {
      type: String,
      trim: true,
      default: "",
    },

    restaurantEmployees: {
      type: String,
      trim: true,
      default: "",
    },

    restaurantFoodHandlers: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | CLOUD KITCHEN
    |--------------------------------------------------------------------------
    */

    cloudKitchenModel: {
      type: String,
      trim: true,
      default: "",
    },

    cloudNumberOfBrands: {
      type: String,
      trim: true,
      default: "",
    },

    cloudKitchenArea: {
      type: String,
      trim: true,
      default: "",
    },

    cloudNumberOfKitchens: {
      type: String,
      trim: true,
      default: "",
    },

    cloudDailyOrders: {
      type: String,
      trim: true,
      default: "",
    },

    cloudOperatingSince: {
      type: String,
      trim: true,
      default: "",
    },

    cloudCuisine: {
      type: String,
      trim: true,
      default: "",
    },

    cloudEmployees: {
      type: String,
      trim: true,
      default: "",
    },

    cloudFoodHandlers: {
      type: String,
      trim: true,
      default: "",
    },

    cloudPlatforms: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | CAFE
    |--------------------------------------------------------------------------
    */

    cafeType: {
      type: String,
      trim: true,
      default: "",
    },

    cafeSeating: {
      type: String,
      trim: true,
      default: "",
    },

    cafeOutlets: {
      type: String,
      trim: true,
      default: "",
    },

    cafeDailyCustomers: {
      type: String,
      trim: true,
      default: "",
    },

    cafeOperatingSince: {
      type: String,
      trim: true,
      default: "",
    },

    cafeCuisine: {
      type: String,
      trim: true,
      default: "",
    },

    cafeEmployees: {
      type: String,
      trim: true,
      default: "",
    },

    cafeFoodHandlers: {
      type: String,
      trim: true,
      default: "",
    },

    cafePreparationArea: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | HOTEL
    |--------------------------------------------------------------------------
    */

    hotelCategory: {
      type: String,
      trim: true,
      default: "",
    },

    hotelRooms: {
      type: String,
      trim: true,
      default: "",
    },

    hotelRestaurants: {
      type: String,
      trim: true,
      default: "",
    },

    hotelKitchens: {
      type: String,
      trim: true,
      default: "",
    },

    hotelDailyCovers: {
      type: String,
      trim: true,
      default: "",
    },

    hotelOperatingSince: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    | Important:
    | This field represents the hotel's food operation information.
    | A separate hotelCuisine field is included because the frontend
    | audit request form can collect cuisine / food category separately.
    */

    hotelCuisine: {
      type: String,
      trim: true,
      default: "",
    },

    hotelFoodOperations: {
      type: String,
      trim: true,
      default: "",
    },

    hotelEmployees: {
      type: String,
      trim: true,
      default: "",
    },

    hotelFoodHandlers: {
      type: String,
      trim: true,
      default: "",
    },

    hotelBanquetCapacity: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | COMPLIANCE
    |--------------------------------------------------------------------------
    */

    fssaiLicense: {
      type: String,
      trim: true,
      default: "",
    },

    fssaiNumber: {
      type: String,
      trim: true,
      default: "",
    },

    haccpSystem: {
      type: String,
      trim: true,
      default: "",
    },

    haccpDetails: {
      type: String,
      trim: true,
      default: "",
    },

    sopAvailable: {
      type: String,
      trim: true,
      default: "",
    },

    foodSafetyAudit: {
      type: String,
      trim: true,
      default: "",
    },

    previousAuditDetails: {
      type: String,
      trim: true,
      default: "",
    },

    lastAuditDate: {
      type: String,
      trim: true,
      default: "",
    },

    auditConductedBy: {
      type: String,
      trim: true,
      default: "",
    },

    majorFindings: {
      type: String,
      trim: true,
      default: "",
    },

    certifications: {
      type: [String],
      default: [],
    },

    /*
    |--------------------------------------------------------------------------
    | REQUIREMENTS
    |--------------------------------------------------------------------------
    */

    requirements: {
      type: [String],
      default: [],
    },

    requirementDescription: {
      type: String,
      trim: true,
      default: "",
    },

    expectedTimeline: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | DOCUMENT TYPES
    |--------------------------------------------------------------------------
    */

    documentTypes: {
      type: [String],
      default: [],
    },

    /*
    |--------------------------------------------------------------------------
    | UPLOADED DOCUMENTS
    |--------------------------------------------------------------------------
    */

    uploadedDocuments: {
      type: [documentSchema],
      default: [],
    },

    /*
    |--------------------------------------------------------------------------
    | SCHEDULING
    |--------------------------------------------------------------------------
    */

    preferredAuditDate: {
      type: String,
      trim: true,
      default: "",
    },

    preferredTime: {
      type: String,
      trim: true,
      default: "",
    },

    numberOfLocations: {
      type: String,
      default: "1",
      trim: true,
    },

    locationsSimilar: {
      type: String,
      trim: true,
      default: "",
    },

    requireAuditReport: {
      type: String,
      trim: true,
      default: "",
    },

    requireCapa: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | MARKETING / SOURCE
    |--------------------------------------------------------------------------
    */

    hearAboutUs: {
      type: String,
      trim: true,
      default: "",
    },

    hearAboutOther: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | CONFIRMATION
    |--------------------------------------------------------------------------
    */

    finalConfirmation: {
      type: Boolean,
      default: false,
    },

    allowContact: {
      type: Boolean,
      default: true,
    },

    /*
    |--------------------------------------------------------------------------
    | ADMIN ASSIGNMENT
    |--------------------------------------------------------------------------
    */

    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    assignedToName: {
      type: String,
      trim: true,
      default: "",
    },

    assignedAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | REVIEW
    |--------------------------------------------------------------------------
    */

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reviewedByName: {
      type: String,
      trim: true,
      default: "",
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | CONTACT HISTORY
    |--------------------------------------------------------------------------
    */

    contactHistory: {
      type: [contactHistorySchema],
      default: [],
    },

    /*
    |--------------------------------------------------------------------------
    | ADMIN NOTES
    |--------------------------------------------------------------------------
    */

    adminNotes: {
      type: String,
      trim: true,
      default: "",
    },

    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },

    cancellationReason: {
      type: String,
      trim: true,
      default: "",
    },

    /*
    |--------------------------------------------------------------------------
    | CONVERSION
    |--------------------------------------------------------------------------
    |
    | Once the request is approved, it can be converted into:
    |
    |   AuditRequest
    |       ↓
    |   Restaurant
    |       ↓
    |   Audit
    |
    |--------------------------------------------------------------------------
    */

    convertedToRestaurant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      default: null,
    },

    // Operational Audit automatically created when the website form is submitted.
    convertedToAudit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Audit",
      default: null,
      index: true,
    },

    convertedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    convertedByName: {
      type: String,
      trim: true,
      default: "",
    },

    convertedAt: {
      type: Date,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | IP / SOURCE
    |--------------------------------------------------------------------------
    */

    ipAddress: {
      type: String,
      trim: true,
      default: "",
    },

    userAgent: {
      type: String,
      trim: true,
      default: "",
    },

    source: {
      type: String,
      default: "website",
      trim: true,
    },

    /*
    |--------------------------------------------------------------------------
    | METADATA
    |--------------------------------------------------------------------------
    */

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

/*
|--------------------------------------------------------------------------
| INDEXES
|--------------------------------------------------------------------------
*/

/*
| Request listing:
| newest requests first
*/
auditRequestSchema.index({
  status: 1,
  createdAt: -1,
});

/*
| Business type filtering
*/
auditRequestSchema.index({
  businessType: 1,
  createdAt: -1,
});

/*
| Search/customer history
*/
auditRequestSchema.index({
  email: 1,
  createdAt: -1,
});

/*
| Mobile number history
*/
auditRequestSchema.index({
  mobileNumber: 1,
  createdAt: -1,
});

/*
| City filtering
*/
auditRequestSchema.index({
  city: 1,
  createdAt: -1,
});

/*
| State filtering
*/
auditRequestSchema.index({
  state: 1,
  createdAt: -1,
});

/*
| Assigned requests
*/
auditRequestSchema.index({
  assignedTo: 1,
  status: 1,
  createdAt: -1,
});

/*
| Priority + status
*/
auditRequestSchema.index({
  priority: 1,
  status: 1,
  createdAt: -1,
});

/*
| Conversion lookup
*/
auditRequestSchema.index({
  convertedToRestaurant: 1,
});

auditRequestSchema.index({
  convertedToAudit: 1,
});

/*
|--------------------------------------------------------------------------
| PRE-VALIDATE
|--------------------------------------------------------------------------
|
| Keep the model safe even if data is submitted directly to the API.
|
|--------------------------------------------------------------------------
*/

auditRequestSchema.pre("validate", function () {
  /*
  | Remove whitespace-only strings from arrays.
  */
  if (Array.isArray(this.services)) {
    this.services = this.services
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }

  if (Array.isArray(this.documentTypes)) {
    this.documentTypes = this.documentTypes
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }

  if (Array.isArray(this.certifications)) {
    this.certifications = this.certifications
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }

  if (Array.isArray(this.requirements)) {
    this.requirements = this.requirements
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }

  /*
  | Final confirmation is required before a request can be submitted.
  */
  if (
    this.isNew &&
    this.finalConfirmation !== true
  ) {
    this.invalidate(
      "finalConfirmation",
      "Final confirmation is required."
    );
  }

  /*
  | Pricing acknowledgement is required for a paid request.
  */
  if (
    this.isNew &&
    this.estimatedTotal > 0 &&
    this.pricingAcknowledged !== true
  ) {
    this.invalidate(
      "pricingAcknowledged",
      "Pricing acknowledgement is required."
    );
  }

  /*
  | Automatically clean converted status.
  */
  if (
    this.status === "converted" &&
    !this.convertedToAudit &&
    !this.convertedToRestaurant
  ) {
    this.invalidate(
      "status",
      "A converted request must be linked to a Restaurant or Audit."
    );
  }
});

/*
|--------------------------------------------------------------------------
| PRE-SAVE
|--------------------------------------------------------------------------
|
| Normalize important values before saving.
|
|--------------------------------------------------------------------------
*/

auditRequestSchema.pre("save", function () {
  if (this.email) {
    this.email = this.email.trim().toLowerCase();
  }

  if (this.requestNumber) {
    this.requestNumber = this.requestNumber.trim().toUpperCase();
  }

  if (
    this.status === "under_review" &&
    !this.reviewedAt
  ) {
    this.reviewedAt = new Date();
  }

  if (
    this.status === "contacted" &&
    !this.reviewedAt
  ) {
    this.reviewedAt = new Date();
  }

  if (
    this.status === "converted" &&
    !this.convertedAt
  ) {
    this.convertedAt = new Date();
  }

  if (
    this.status === "rejected" &&
    !this.rejectionReason
  ) {
    this.rejectionReason = "";
  }

  if (
    this.status === "cancelled" &&
    !this.cancellationReason
  ) {
    this.cancellationReason = "";
  }
});

/*
|--------------------------------------------------------------------------
| VIRTUALS
|--------------------------------------------------------------------------
*/

/*
| Number of uploaded documents
*/
auditRequestSchema.virtual("documentCount").get(function () {
  return Array.isArray(this.uploadedDocuments)
    ? this.uploadedDocuments.length
    : 0;
});

/*
| Number of requested services
*/
auditRequestSchema.virtual("serviceCount").get(function () {
  return Array.isArray(this.services)
    ? this.services.length
    : 0;
});

/*
| Whether request has been converted
*/
auditRequestSchema.virtual("isConverted").get(function () {
  return Boolean(
    this.convertedToRestaurant ||
    this.convertedToAudit
  );
});

/*
|--------------------------------------------------------------------------
| JSON
|--------------------------------------------------------------------------
|
| Include virtual fields when returned to frontend.
|
|--------------------------------------------------------------------------
*/

auditRequestSchema.set("toJSON", {
  virtuals: true,
});

auditRequestSchema.set("toObject", {
  virtuals: true,
});

/*
|--------------------------------------------------------------------------
| MODEL EXPORT
|--------------------------------------------------------------------------
*/

export default mongoose.models.AuditRequest ||
  mongoose.model(
    "AuditRequest",
    auditRequestSchema
  );



























// import mongoose from "mongoose";

// /*
// |--------------------------------------------------------------------------
// | AUDIT REQUEST MODEL
// |--------------------------------------------------------------------------
// |
// | Stores public audit requests submitted from:
// |
// |   /audits
// |
// | IMPORTANT:
// |
// | AuditRequest is NOT the same as Audit.js.
// |
// | Flow:
// |
// |   Customer
// |      ↓
// |   AuditRequest
// |      ↓
// |   SuperAdmin / Admin review
// |      ↓
// |   Contact / Quote / Approval
// |      ↓
// |   Restaurant
// |      ↓
// |   Audit
// |      ↓
// |   Auditor assignment
// |      ↓
// |   Report
// |      ↓
// |   Certificate
// |
// |--------------------------------------------------------------------------
// */

// /*
// |--------------------------------------------------------------------------
// | DOCUMENT SUB-SCHEMA
// |--------------------------------------------------------------------------
// |
// | Stores information about files uploaded from the public audit request
// | form.
// |
// | Actual files are stored by multer in the uploads directory.
// | MongoDB stores the file metadata/path.
// |
// |--------------------------------------------------------------------------
// */

// const documentSchema = new mongoose.Schema(
//   {
//     originalFileName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     fileName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     mimeType: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     fileSize: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     fileExtension: {
//       type: String,
//       trim: true,
//       lowercase: true,
//       default: "",
//     },

//     fileUrl: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     storagePath: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     documentType: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     storageProvider: {
//       type: String,
//       enum: [
//         "local",
//         "cloudinary",
//         "s3",
//         "other",
//       ],
//       default: "local",
//     },

//     uploadedAt: {
//       type: Date,
//       default: Date.now,
//     },

//     uploadedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     notes: {
//       type: String,
//       trim: true,
//       default: "",
//     },
//   },
//   {
//     _id: true,
//   }
// );

// /*
// |--------------------------------------------------------------------------
// | CONTACT HISTORY SUB-SCHEMA
// |--------------------------------------------------------------------------
// |
// | Keeps a simple history of admin communication/review actions.
// |
// |--------------------------------------------------------------------------
// */

// const contactHistorySchema = new mongoose.Schema(
//   {
//     type: {
//       type: String,
//       enum: [
//         "call",
//         "email",
//         "whatsapp",
//         "meeting",
//         "note",
//         "other",
//       ],
//       default: "note",
//     },

//     note: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     contactedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     contactedByName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     contactedAt: {
//       type: Date,
//       default: Date.now,
//     },
//   },
//   {
//     _id: true,
//   }
// );

// /*
// |--------------------------------------------------------------------------
// | AUDIT REQUEST SCHEMA
// |--------------------------------------------------------------------------
// */

// const auditRequestSchema = new mongoose.Schema(
//   {
//     /*
//     |--------------------------------------------------------------------------
//     | REQUEST NUMBER
//     |--------------------------------------------------------------------------
//     */

//     requestNumber: {
//       type: String,
//       required: true,
//       unique: true,
//       trim: true,
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | REQUEST STATUS
//     |--------------------------------------------------------------------------
//     |
//     | new
//     | under_review
//     | contacted
//     | quoted
//     | approved
//     | scheduled
//     | converted
//     | rejected
//     | cancelled
//     |
//     |--------------------------------------------------------------------------
//     */

//     status: {
//       type: String,
//       enum: [
//         "new",
//         "under_review",
//         "contacted",
//         "quoted",
//         "approved",
//         "scheduled",
//         "converted",
//         "rejected",
//         "cancelled",
//       ],
//       default: "new",
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | PRIORITY
//     |--------------------------------------------------------------------------
//     */

//     priority: {
//       type: String,
//       enum: [
//         "low",
//         "normal",
//         "high",
//         "urgent",
//       ],
//       default: "normal",
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | SERVICES
//     |--------------------------------------------------------------------------
//     */

//     services: {
//       type: [String],
//       default: [],
//     },

//     otherService: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     estimatedTotal: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     pricingAcknowledged: {
//       type: Boolean,
//       default: false,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | BUSINESS TYPE
//     |--------------------------------------------------------------------------
//     */

//     businessType: {
//       type: String,
//       enum: [
//         "restaurant",
//         "cloud-kitchen",
//         "cafe",
//         "hotel",
//       ],
//       required: true,
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | BUSINESS DETAILS
//     |--------------------------------------------------------------------------
//     */

//     businessName: {
//       type: String,
//       required: true,
//       trim: true,
//       index: true,
//     },

//     brandName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     ownerName: {
//       type: String,
//       required: true,
//       trim: true,
//     },

//     contactPerson: {
//       type: String,
//       required: true,
//       trim: true,
//     },

//     designation: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     mobileNumber: {
//       type: String,
//       required: true,
//       trim: true,
//       index: true,
//     },

//     email: {
//       type: String,
//       required: true,
//       trim: true,
//       lowercase: true,
//       index: true,
//     },

//     businessAddress: {
//       type: String,
//       required: true,
//       trim: true,
//     },

//     city: {
//       type: String,
//       trim: true,
//       index: true,
//       default: "",
//     },

//     district: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     state: {
//       type: String,
//       trim: true,
//       index: true,
//       default: "",
//     },

//     pincode: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | MANUFACTURING
//     |--------------------------------------------------------------------------
//     */

//     manufacturingStatus: {
//       type: String,
//       enum: [
//         "",
//         "Yes",
//         "No",
//       ],
//       default: "",
//     },

//     manufacturingType: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     manufacturedProducts: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     manufacturingCapacity: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     manufacturingUnits: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     manufacturingArea: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     manufacturingEmployees: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     manufacturingFoodHandlers: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     manufacturingOperatingSince: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | RESTAURANT
//     |--------------------------------------------------------------------------
//     */

//     restaurantType: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     restaurantOutlets: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     restaurantSeating: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     restaurantKitchens: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     restaurantDailyCustomers: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     restaurantOperatingSince: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     restaurantCuisine: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     restaurantEmployees: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     restaurantFoodHandlers: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | CLOUD KITCHEN
//     |--------------------------------------------------------------------------
//     */

//     cloudKitchenModel: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cloudNumberOfBrands: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cloudKitchenArea: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cloudNumberOfKitchens: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cloudDailyOrders: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cloudOperatingSince: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cloudCuisine: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cloudEmployees: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cloudFoodHandlers: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cloudPlatforms: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | CAFE
//     |--------------------------------------------------------------------------
//     */

//     cafeType: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cafeSeating: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cafeOutlets: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cafeDailyCustomers: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cafeOperatingSince: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cafeCuisine: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cafeEmployees: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cafeFoodHandlers: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cafePreparationArea: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | HOTEL
//     |--------------------------------------------------------------------------
//     */

//     hotelCategory: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     hotelRooms: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     hotelRestaurants: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     hotelKitchens: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     hotelDailyCovers: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     hotelOperatingSince: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     | Important:
//     | This field represents the hotel's food operation information.
//     | A separate hotelCuisine field is included because the frontend
//     | audit request form can collect cuisine / food category separately.
//     */

//     hotelCuisine: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     hotelFoodOperations: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     hotelEmployees: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     hotelFoodHandlers: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     hotelBanquetCapacity: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | COMPLIANCE
//     |--------------------------------------------------------------------------
//     */

//     fssaiLicense: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     fssaiNumber: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     haccpSystem: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     haccpDetails: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     sopAvailable: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     foodSafetyAudit: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     previousAuditDetails: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     lastAuditDate: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     auditConductedBy: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     majorFindings: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     certifications: {
//       type: [String],
//       default: [],
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | REQUIREMENTS
//     |--------------------------------------------------------------------------
//     */

//     requirements: {
//       type: [String],
//       default: [],
//     },

//     requirementDescription: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     expectedTimeline: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | DOCUMENT TYPES
//     |--------------------------------------------------------------------------
//     */

//     documentTypes: {
//       type: [String],
//       default: [],
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | UPLOADED DOCUMENTS
//     |--------------------------------------------------------------------------
//     */

//     uploadedDocuments: {
//       type: [documentSchema],
//       default: [],
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | SCHEDULING
//     |--------------------------------------------------------------------------
//     */

//     preferredAuditDate: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     preferredTime: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     numberOfLocations: {
//       type: String,
//       default: "1",
//       trim: true,
//     },

//     locationsSimilar: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     requireAuditReport: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     requireCapa: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | MARKETING / SOURCE
//     |--------------------------------------------------------------------------
//     */

//     hearAboutUs: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     hearAboutOther: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | CONFIRMATION
//     |--------------------------------------------------------------------------
//     */

//     finalConfirmation: {
//       type: Boolean,
//       default: false,
//     },

//     allowContact: {
//       type: Boolean,
//       default: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | ADMIN ASSIGNMENT
//     |--------------------------------------------------------------------------
//     */

//     assignedTo: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     assignedToName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     assignedAt: {
//       type: Date,
//       default: null,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | REVIEW
//     |--------------------------------------------------------------------------
//     */

//     reviewedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     reviewedByName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     reviewedAt: {
//       type: Date,
//       default: null,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | CONTACT HISTORY
//     |--------------------------------------------------------------------------
//     */

//     contactHistory: {
//       type: [contactHistorySchema],
//       default: [],
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | ADMIN NOTES
//     |--------------------------------------------------------------------------
//     */

//     adminNotes: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     rejectionReason: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     cancellationReason: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | CONVERSION
//     |--------------------------------------------------------------------------
//     |
//     | Once the request is approved, it can be converted into:
//     |
//     |   AuditRequest
//     |       ↓
//     |   Restaurant
//     |       ↓
//     |   Audit
//     |
//     |--------------------------------------------------------------------------
//     */

//     convertedToRestaurant: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "Restaurant",
//       default: null,
//     },

//     convertedToAudit: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "Audit",
//       default: null,
//     },

//     convertedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     convertedByName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     convertedAt: {
//       type: Date,
//       default: null,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | IP / SOURCE
//     |--------------------------------------------------------------------------
//     */

//     ipAddress: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     userAgent: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     source: {
//       type: String,
//       default: "website",
//       trim: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | METADATA
//     |--------------------------------------------------------------------------
//     */

//     metadata: {
//       type: mongoose.Schema.Types.Mixed,
//       default: {},
//     },
//   },
//   {
//     timestamps: true,
//     versionKey: false,
//   }
// );

// /*
// |--------------------------------------------------------------------------
// | INDEXES
// |--------------------------------------------------------------------------
// */

// /*
// | Request listing:
// | newest requests first
// */
// auditRequestSchema.index({
//   status: 1,
//   createdAt: -1,
// });

// /*
// | Business type filtering
// */
// auditRequestSchema.index({
//   businessType: 1,
//   createdAt: -1,
// });

// /*
// | Search/customer history
// */
// auditRequestSchema.index({
//   email: 1,
//   createdAt: -1,
// });

// /*
// | Mobile number history
// */
// auditRequestSchema.index({
//   mobileNumber: 1,
//   createdAt: -1,
// });

// /*
// | City filtering
// */
// auditRequestSchema.index({
//   city: 1,
//   createdAt: -1,
// });

// /*
// | State filtering
// */
// auditRequestSchema.index({
//   state: 1,
//   createdAt: -1,
// });

// /*
// | Assigned requests
// */
// auditRequestSchema.index({
//   assignedTo: 1,
//   status: 1,
//   createdAt: -1,
// });

// /*
// | Priority + status
// */
// auditRequestSchema.index({
//   priority: 1,
//   status: 1,
//   createdAt: -1,
// });

// /*
// | Conversion lookup
// */
// auditRequestSchema.index({
//   convertedToRestaurant: 1,
// });

// auditRequestSchema.index({
//   convertedToAudit: 1,
// });

// /*
// |--------------------------------------------------------------------------
// | PRE-VALIDATE
// |--------------------------------------------------------------------------
// |
// | Keep the model safe even if data is submitted directly to the API.
// |
// |--------------------------------------------------------------------------
// */

// auditRequestSchema.pre("validate", function () {
//   /*
//   | Remove whitespace-only strings from arrays.
//   */
//   if (Array.isArray(this.services)) {
//     this.services = this.services
//       .map((item) => String(item || "").trim())
//       .filter(Boolean);
//   }

//   if (Array.isArray(this.documentTypes)) {
//     this.documentTypes = this.documentTypes
//       .map((item) => String(item || "").trim())
//       .filter(Boolean);
//   }

//   if (Array.isArray(this.certifications)) {
//     this.certifications = this.certifications
//       .map((item) => String(item || "").trim())
//       .filter(Boolean);
//   }

//   if (Array.isArray(this.requirements)) {
//     this.requirements = this.requirements
//       .map((item) => String(item || "").trim())
//       .filter(Boolean);
//   }

//   /*
//   | Final confirmation is required before a request can be submitted.
//   */
//   if (
//     this.isNew &&
//     this.finalConfirmation !== true
//   ) {
//     this.invalidate(
//       "finalConfirmation",
//       "Final confirmation is required."
//     );
//   }

//   /*
//   | Pricing acknowledgement is required for a paid request.
//   */
//   if (
//     this.isNew &&
//     this.estimatedTotal > 0 &&
//     this.pricingAcknowledged !== true
//   ) {
//     this.invalidate(
//       "pricingAcknowledged",
//       "Pricing acknowledgement is required."
//     );
//   }

//   /*
//   | Automatically clean converted status.
//   */
//   if (
//     this.status === "converted" &&
//     !this.convertedToAudit &&
//     !this.convertedToRestaurant
//   ) {
//     this.invalidate(
//       "status",
//       "A converted request must be linked to a Restaurant or Audit."
//     );
//   }
// });

// /*
// |--------------------------------------------------------------------------
// | PRE-SAVE
// |--------------------------------------------------------------------------
// |
// | Normalize important values before saving.
// |
// |--------------------------------------------------------------------------
// */

// auditRequestSchema.pre("save", function () {
//   if (this.email) {
//     this.email = this.email.trim().toLowerCase();
//   }

//   if (this.requestNumber) {
//     this.requestNumber = this.requestNumber.trim().toUpperCase();
//   }

//   if (
//     this.status === "under_review" &&
//     !this.reviewedAt
//   ) {
//     this.reviewedAt = new Date();
//   }

//   if (
//     this.status === "contacted" &&
//     !this.reviewedAt
//   ) {
//     this.reviewedAt = new Date();
//   }

//   if (
//     this.status === "converted" &&
//     !this.convertedAt
//   ) {
//     this.convertedAt = new Date();
//   }

//   if (
//     this.status === "rejected" &&
//     !this.rejectionReason
//   ) {
//     this.rejectionReason = "";
//   }

//   if (
//     this.status === "cancelled" &&
//     !this.cancellationReason
//   ) {
//     this.cancellationReason = "";
//   }
// });

// /*
// |--------------------------------------------------------------------------
// | VIRTUALS
// |--------------------------------------------------------------------------
// */

// /*
// | Number of uploaded documents
// */
// auditRequestSchema.virtual("documentCount").get(function () {
//   return Array.isArray(this.uploadedDocuments)
//     ? this.uploadedDocuments.length
//     : 0;
// });

// /*
// | Number of requested services
// */
// auditRequestSchema.virtual("serviceCount").get(function () {
//   return Array.isArray(this.services)
//     ? this.services.length
//     : 0;
// });

// /*
// | Whether request has been converted
// */
// auditRequestSchema.virtual("isConverted").get(function () {
//   return Boolean(
//     this.convertedToRestaurant ||
//     this.convertedToAudit
//   );
// });

// /*
// |--------------------------------------------------------------------------
// | JSON
// |--------------------------------------------------------------------------
// |
// | Include virtual fields when returned to frontend.
// |
// |--------------------------------------------------------------------------
// */

// auditRequestSchema.set("toJSON", {
//   virtuals: true,
// });

// auditRequestSchema.set("toObject", {
//   virtuals: true,
// });

// /*
// |--------------------------------------------------------------------------
// | MODEL EXPORT
// |--------------------------------------------------------------------------
// */

// export default mongoose.models.AuditRequest ||
//   mongoose.model(
//     "AuditRequest",
//     auditRequestSchema
//   );