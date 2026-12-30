import { runAction } from "@/server/action";

/** Jawaban Server Action yang membawa data. Galat selalu berupa pesan untuk pengguna. */
export type Result<T> = { data: T; error?: undefined } | { error: string; data?: undefined };

export async function toResult<T>(run: () => Promise<T>): Promise<Result<T>> {
  let data: T | undefined;
  const state = await runAction(async () => {
    data = await run();
  });
  return state.error ? { error: state.error } : { data: data as T };
}
