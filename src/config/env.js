import dotenv from "dotenv";

dotenv.config();

const requiredVariables = [
  "MONGODB_URI",
  "JWT_SECRET",
];

const validateEnvironment = () => {
  const missingVariables =
    requiredVariables.filter(
      (variable) =>
        !process.env[variable] ||
        !process.env[variable].trim()
    );

  if (missingVariables.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingVariables.join(
        ", "
      )}`
    );
  }
};

const env = {
  NODE_ENV:
    process.env.NODE_ENV ||
    "development",

  PORT:
    Number(process.env.PORT) || 5000,

  MONGODB_URI:
    process.env.MONGODB_URI ||
    "",

  JWT_SECRET:
    process.env.JWT_SECRET ||
    "",

  JWT_EXPIRES_IN:
    process.env.JWT_EXPIRES_IN ||
    "7d",

  FRONTEND_URL:
    process.env.FRONTEND_URL ||
    "http://localhost:5173",

  /*
   * Optional application settings
   */
  APP_NAME:
    process.env.APP_NAME ||
    "BizzCheck",

  API_URL:
    process.env.API_URL ||
    "http://localhost:5000",

  /*
   * Optional email settings.
   * We can connect these later for:
   * - Forgot password
   * - Audit assignment
   * - Notifications
   */
  SMTP_HOST:
    process.env.SMTP_HOST ||
    "",

  SMTP_PORT:
    Number(process.env.SMTP_PORT) ||
    587,

  SMTP_USER:
    process.env.SMTP_USER ||
    "",

  SMTP_PASSWORD:
    process.env.SMTP_PASSWORD ||
    "",

  SMTP_FROM:
    process.env.SMTP_FROM ||
    "",
};

export { validateEnvironment };

export default env;