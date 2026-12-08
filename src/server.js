
import "dotenv/config";

import app from "./app.js";
import connectDB from "./config/db.js";
import { startStatusReconciler } from "./services/auditLifecycleService.js";
import env, { validateEnvironment } from "./config/env.js";

const startServer = async () => {
  try {
    validateEnvironment();

    await connectDB();
    startStatusReconciler();

    const server = app.listen(env.PORT, () => {
      console.log("");
      console.log("========================================");
      console.log("         BIZZCHECK BACKEND SERVER");
      console.log("========================================");
      console.log(`Server:   ${env.API_URL}`);
      console.log(`API:      ${env.API_URL}/api`);
      console.log(`Mode:     ${env.NODE_ENV}`);
      console.log(`Frontend: ${env.FRONTEND_URL}`);
      console.log("========================================");
      console.log("");
    });

    const shutdown = (signal) => {
      console.log(`${signal} received. Closing server...`);

      server.close(() => {
        console.log("HTTP server closed.");
        process.exit(0);
      });

      setTimeout(() => {
        console.error("Server shutdown timed out.");
        process.exit(1);
      }, 10000).unref();
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    console.error("");
    console.error("========================================");
    console.error("        SERVER STARTUP FAILED");
    console.error("========================================");
    console.error(error.message);
    console.error("========================================");
    console.error("");

    process.exit(1);
  }
};

startServer();

































// import dotenv from "dotenv";

// dotenv.config();

// import app from "./app.js";
// import connectDB from "./config/db.js";
// import env, {
//   validateEnvironment,
// } from "./config/env.js";

// const startServer = async () => {
//   try {
//     /*
//      * Validate environment variables first.
//      */
//     validateEnvironment();

//     /*
//      * Connect to MongoDB.
//      */
//     await connectDB();

//     /*
//      * Start Express server.
//      */
//     app.listen(env.PORT, () => {
//       console.log("");
//       console.log("========================================");
//       console.log("        BIZZCHECK BACKEND SERVER");
//       console.log("========================================");
//       console.log(
//         `Server: ${env.API_URL}`
//       );
//       console.log(
//         `API:    ${env.API_URL}/api`
//       );
//       console.log(
//         `Mode:   ${env.NODE_ENV}`
//       );
//       console.log(
//         `Frontend: ${env.FRONTEND_URL}`
//       );
//       console.log("========================================");
//       console.log("");
//     });
//   } catch (error) {
//     console.error("");
//     console.error("========================================");
//     console.error("       SERVER STARTUP FAILED");
//     console.error("========================================");
//     console.error(error.message);
//     console.error("========================================");
//     console.error("");

//     process.exit(1);
//   }
// };

// startServer();