import path from "node:path";
import dotenv from "dotenv";
import { defineConfig } from "prisma/config";

// The Prisma CLI no longer reads .env on its own when a config file exists,
// so load the repo-root .env explicitly (npm runs scripts from apps/server).
dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
});
