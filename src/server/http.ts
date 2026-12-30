import { ZodError } from "zod";
import { AccessError } from "./access";

/** Membungkus Route Handler JSON dengan jawaban galat yang seragam. */
export async function respond(run: () => Promise<unknown>): Promise<Response> {
  try {
    const result = await run();
    return result instanceof Response ? result : Response.json(result);
  } catch (error) {
    if (error instanceof AccessError) return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof ZodError || error instanceof SyntaxError) {
      return Response.json({ error: "Data yang dikirim tidak lengkap atau tidak sah." }, { status: 422 });
    }
    console.error(error);
    return Response.json({ error: "Terjadi gangguan di server. Coba lagi sebentar lagi." }, { status: 500 });
  }
}
