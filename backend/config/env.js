import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

// Fail fast with a clear message instead of a vague error deep in a request.
const required = ["MONGO_URI", "JWT_SECRET"];
const missing = required.filter((key) => !process.env[key]?.trim());

if (missing.length) {
  console.error(
    `Missing required environment variable(s): ${missing.join(", ")}. ` +
      "Add them to backend/.env."
  );
  process.exit(1);
}
