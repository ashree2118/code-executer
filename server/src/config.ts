import dotenv from "dotenv";

dotenv.config();

export const config = {
  cacheEnabled: process.env.CACHE_ENABLED === "true",
  databaseUrl: process.env.DATABASE_URL,
};
