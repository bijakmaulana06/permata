import { z } from "zod";

/** Tautan luar opsional. Hanya http dan https, agar `javascript:` tidak pernah tersimpan. */
export const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => {
    if (value === "") return true;
    if (!URL.canParse(value)) return false;
    const { protocol, hostname, username } = new URL(value);
    return (protocol === "https:" || protocol === "http:") && hostname.length > 0 && username === "";
  }, "Tautan harus diawali https:// atau http://.");
