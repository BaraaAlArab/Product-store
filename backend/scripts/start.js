import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, "..", ".env");

if (!fs.existsSync(envPath)) {
  console.error(
    "backend/.env is missing. Create it with at least:\n" +
      "  MONGO_URI=mongodb://127.0.0.1:27017/product-store\n" +
      "  JWT_SECRET=<long random string>\n"
  );
  process.exit(1);
}

console.log("backend/.env found.");
