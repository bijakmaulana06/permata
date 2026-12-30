import { openD1 } from "./local";

(globalThis as unknown as { testD1: unknown }).testD1 = openD1();
process.env.TEST_DATABASE_URL = "d1:uji_test";
