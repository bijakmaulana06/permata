import { crc32 } from "node:zlib";

export interface ZipEntry {
  /** Jalur di dalam arsip, memakai garis miring. */
  name: string;
  data: Uint8Array | string;
}

const UTF8_NAMES = 0x0800;
const VERSION = 20;

/** Format tanggal MS-DOS dalam WIB, agar jam di arsip sama dengan jam pengguna. */
function dosDateTime(date: Date) {
  const wib = new Date(date.getTime() + 7 * 3_600_000);
  const year = Math.max(1980, wib.getUTCFullYear());
  return {
    time: (wib.getUTCHours() << 11) | (wib.getUTCMinutes() << 5) | (wib.getUTCSeconds() >> 1),
    date: ((year - 1980) << 9) | ((wib.getUTCMonth() + 1) << 5) | wib.getUTCDate(),
  };
}

/** Penulis ZIP tanpa kompresi. Cukup untuk paket perangkat dan berkas .docx. */
export function createZip(entries: readonly ZipEntry[], modifiedAt = new Date()): Buffer {
  if (new Set(entries.map((entry) => entry.name)).size !== entries.length) {
    throw new RangeError("Nama berkas di dalam arsip harus unik.");
  }
  const stamp = dosDateTime(modifiedAt);
  const files: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const data = Buffer.from(entry.data as Uint8Array);
    const checksum = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(VERSION, 4);
    local.writeUInt16LE(UTF8_NAMES, 6);
    local.writeUInt16LE(stamp.time, 10);
    local.writeUInt16LE(stamp.date, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    files.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(VERSION, 4);
    central.writeUInt16LE(VERSION, 6);
    central.writeUInt16LE(UTF8_NAMES, 8);
    central.writeUInt16LE(stamp.time, 12);
    central.writeUInt16LE(stamp.date, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    directory.push(central, name);
    offset += local.length + name.length + data.length;
  }

  const directorySize = directory.reduce((total, part) => total + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directorySize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, ...directory, end]);
}
