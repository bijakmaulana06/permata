// Windows melarang symlink tanpa hak admin. Junction setara untuk folder dan selalu diizinkan.
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";

if (process.platform === "win32") {
  const original = fs.symlinkSync;
  fs.symlinkSync = (target, link, type) => {
    const full = path.resolve(path.dirname(String(link)), String(target));
    if (fs.existsSync(full) && fs.statSync(full).isDirectory()) return original(full, link, "junction");
    if (fs.existsSync(full)) return fs.copyFileSync(full, link);
    return original(target, link, type);
  };
  syncBuiltinESMExports();
}
