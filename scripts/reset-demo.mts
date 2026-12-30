import "dotenv/config";
import { createDb } from "../src/server/db-client";
import { resetDemo } from "../src/server/seed/demo";

/** Mengatur ulang kelas Demo dari terminal. Data nyata tidak tersentuh. */
const db = createDb();
await resetDemo(db);
await db.$disconnect();
console.log("Data demo diatur ulang.");
