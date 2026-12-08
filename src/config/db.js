import mongoose from "mongoose";

const connectDB = async () => {
  try {
    const mongoURI =
      process.env.MONGODB_URI ||
      process.env.MONGO_URI;

    if (!mongoURI) {
      throw new Error(
        "MONGODB_URI is not defined in the environment variables."
      );
    }

    const connection = await mongoose.connect(
      mongoURI,
      {
        serverSelectionTimeoutMS: 10000,
      }
    );

    console.log("");
    console.log("========================================");
    console.log("          MONGODB CONNECTED");
    console.log("========================================");
    console.log(
      `Host: ${connection.connection.host}`
    );
    console.log(
      `Database: ${connection.connection.name}`
    );
    console.log("========================================");
    console.log("");

    return connection;
  } catch (error) {
    console.error("");
    console.error("========================================");
    console.error("       MONGODB CONNECTION FAILED");
    console.error("========================================");
    console.error(error.message);
    console.error("========================================");
    console.error("");

    throw error;
  }
};

/*
|--------------------------------------------------------------------------
| CONNECTION EVENTS
|--------------------------------------------------------------------------
*/

mongoose.connection.on(
  "disconnected",
  () => {
    console.warn(
      "MongoDB disconnected."
    );
  }
);

mongoose.connection.on(
  "reconnected",
  () => {
    console.log(
      "MongoDB reconnected."
    );
  }
);

mongoose.connection.on(
  "error",
  (error) => {
    console.error(
      "MongoDB connection error:",
      error.message
    );
  }
);

export default connectDB;