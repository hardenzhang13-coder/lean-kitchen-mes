import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@prisma/client";
import { requireE2eDatabaseUrl } from "./database-url";

const databaseUrl = requireE2eDatabaseUrl();

export const e2ePrisma = new PrismaClient({
  adapter: new PrismaMariaDb(databaseUrl),
});
