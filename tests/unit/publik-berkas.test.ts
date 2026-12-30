import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { createDocx, escapeXml } from "@/server/publik/docx";
import { createZip } from "@/server/publik/zip";

/** Pembaca kecil lewat direktori pusat, terpisah dari penulisnya. */
export function readZip(zip: Buffer): Map<string, Buffer> {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const files = new Map<string, Buffer>();
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i += 1) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + size);
    files.set(name, method === 8 ? inflateRawSync(raw) : Buffer.from(raw));
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}

describe("createZip", () => {
  it("menulis arsip yang dapat dibaca kembali, termasuk nama non-ASCII dan berkas kosong", () => {
    const files = readZip(createZip([{ name: "a/ké.txt", data: "halo é" }, { name: "kosong", data: "" }]));
    expect(files.get("a/ké.txt")!.toString()).toBe("halo é");
    expect(files.get("kosong")).toHaveLength(0);
  });

  it("mencatat CRC-32 baku", () => {
    // Nilai acuan CRC-32 untuk "123456789".
    expect(createZip([{ name: "x", data: "123456789" }]).readUInt32LE(14)).toBe(0xcbf43926);
  });

  it("menolak nama ganda", () => {
    expect(() => createZip([{ name: "x", data: "1" }, { name: "x", data: "2" }])).toThrow(RangeError);
  });
});

describe("createDocx", () => {
  it("meloloskan karakter khusus dan memuat semua bagian wajib", () => {
    const files = readZip(
      createDocx({ title: "A & B", header: "Draf", blocks: [{ type: "p", text: "<b> & \"c\"\u0001" }, { type: "table", widths: [50, 50], rows: [["a", "b"], ["1", "2"]] }] }),
    );
    expect([...files.keys()]).toEqual(expect.arrayContaining(["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml"]));
    expect(files.get("word/document.xml")!.toString()).toContain("&lt;b&gt; &amp; &quot;c&quot;</w:t>");
    expect(escapeXml("\u0000x")).toBe("x");
  });
});
