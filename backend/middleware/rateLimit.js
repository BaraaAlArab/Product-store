import rateLimit from "express-rate-limit";

const windowMs = 15 * 60 * 1000; // 15 minutes

// Limit repeated auth attempts to prevent brute-force / credential stuffing.
export const authLimiter = rateLimit({
  windowMs,
  max: 20, // limit each IP to 20 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many requests, please try again later.",
  },
});

// Tracking numbers are short and public — make guessing them impractical.
export const trackLimiter = rateLimit({
  windowMs,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many tracking requests, please try again later.",
  },
});
