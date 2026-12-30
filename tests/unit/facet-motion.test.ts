import { describe, expect, it } from "vitest";
import { facetDrift, landingFlash, sweepAt } from "@/components/permata/facet-motion";
import { newlyLit } from "@/components/mahasiswa/sisi-baru";

const MEETINGS = Array.from({ length: 16 }, (_, i) => i + 1);

describe("gerak faset", () => {
  it("semua sisi terlepas saat 1 dan tepat di tempatnya saat 0", () => {
    for (const n of MEETINGS) {
      expect(facetDrift(n, 1)).toBe(1);
      expect(facetDrift(n, 0)).toBe(0);
    }
  });
  it("sisi mendarat berurutan dari pertemuan 1 ke 16", () => {
    const drift = MEETINGS.map((n) => facetDrift(n, 0.5));
    expect(drift).toEqual(drift.toSorted((a, b) => a - b));
    expect(drift[0]).toBe(0);
    expect(drift[15]).toBe(1);
  });
  it("sisi yang sudah terpasang tidak berkilau lagi", () => {
    expect(landingFlash(0)).toBe(0);
    expect(landingFlash(1)).toBeLessThan(0.01);
    expect(sweepAt(5, 4)).toBe(1);
  });
});

describe("sisi yang baru menyala", () => {
  it("dirayakan hanya bila belum pernah terlihat", () => {
    expect(newlyLit(null, [1, 2])).toEqual([]);
    expect(newlyLit([1, 2], [1, 2, 9])).toEqual([9]);
    expect(newlyLit([1, 2], [1])).toEqual([]);
  });
});
