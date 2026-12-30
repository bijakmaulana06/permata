import { expect, it } from "vitest";
import { youtubeId } from "@/components/mahasiswa/player/youtube-id";

it("mengenali bentuk tautan YouTube dan menolak host lain", () => {
  for (const url of [
    "https://www.youtube.com/watch?v=abcdefghijk&t=5",
    "https://youtu.be/abcdefghijk?si=x",
    "https://www.youtube-nocookie.com/embed/abcdefghijk",
    "https://m.youtube.com/shorts/abcdefghijk",
    "abcdefghijk",
  ]) {
    expect(youtubeId(url)).toBe("abcdefghijk");
  }
  for (const url of ["https://contoh.test/watch?v=abcdefghijk", "https://youtube.com/watch?v=pendek", ""]) {
    expect(youtubeId(url)).toBeNull();
  }
});
