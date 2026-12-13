// Shared test setup. Imported (statically) before the app so that config/env
// and the mailer read test-safe values.
//
// NODE_ENV=test makes server.js skip listen()/connectDB(), so tests talk to the
// app through supertest instead of a port and never touch the real database.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET ||= "test-only-secret";
process.env.MONGO_URI ||= "mongodb://127.0.0.1:27017/product-store-test";
process.env.CLIENT_URL = "https://shop.example.com";

// Force the "no email provider" branch: tests must never send real email.
process.env.GMAIL_USER = "";
process.env.GMAIL_APP_PASSWORD = "";
process.env.SMTP_USER = "";
process.env.SMTP_PASS = "";
process.env.BREVO_API_KEY = "";
process.env.RESEND_API_KEY = "";
