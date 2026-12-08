import jwt from "jsonwebtoken";

const generateToken = (userId) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured.");
  return jwt.sign({ id: String(userId) }, secret, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });
};

export default generateToken;






















// // backend/src/utils/generateToken.js

// import jwt from "jsonwebtoken";

// /*
// |--------------------------------------------------------------------------
// | GENERATE JWT TOKEN
// |--------------------------------------------------------------------------
// |
// | This function creates the authentication token used by:
// |
// |   authController.js
// |          ↓
// |   authMiddleware.js
// |
// | The token contains only the minimum information needed to identify
// | the logged-in user.
// |
// | IMPORTANT:
// |
// | Do NOT put password, email, phone, or other sensitive information
// | inside the JWT payload.
// |
// |--------------------------------------------------------------------------
// */

// /*
// |--------------------------------------------------------------------------
// | Get JWT Secret
// |--------------------------------------------------------------------------
// */

// const getJwtSecret = () => {
//   const secret = process.env.JWT_SECRET;

//   if (!secret) {
//     throw new Error(
//       "JWT_SECRET is not configured in backend .env"
//     );
//   }

//   return secret;
// };

// /*
// |--------------------------------------------------------------------------
// | Generate Token
// |--------------------------------------------------------------------------
// |
// | @param {String|ObjectId} userId
// | @returns {String} JWT
// |
// |--------------------------------------------------------------------------
// */

// const generateToken = (userId) => {
//   /*
//   |--------------------------------------------------------------------------
//   | Validate User ID
//   |--------------------------------------------------------------------------
//   */

//   if (!userId) {
//     throw new Error(
//       "User ID is required to generate authentication token."
//     );
//   }

//   /*
//   |--------------------------------------------------------------------------
//   | JWT Payload
//   |--------------------------------------------------------------------------
//   |
//   | Keep this small.
//   |
//   | authMiddleware.js will use `id` to load the latest user information
//   | directly from MongoDB.
//   |
//   |--------------------------------------------------------------------------
//   */

//   const payload = {
//     id: userId.toString(),
//   };

//   /*
//   |--------------------------------------------------------------------------
//   | Token Options
//   |--------------------------------------------------------------------------
//   */

//   const options = {
//     expiresIn: process.env.JWT_EXPIRES_IN || "7d",
//   };

//   /*
//   |--------------------------------------------------------------------------
//   | Generate JWT
//   |--------------------------------------------------------------------------
//   */

//   return jwt.sign(
//     payload,
//     getJwtSecret(),
//     options
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | EXPORT
// |--------------------------------------------------------------------------
// */

// export default generateToken;