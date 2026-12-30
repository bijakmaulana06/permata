import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Bukti waktu tonton tanpa kolom tambahan di database.
 *
 * Server menandatangani "pada saat T, mahasiswa U sudah sah sampai detik P di
 * segmen S". Laporan berikutnya hanya dapat maju sejauh waktu nyata yang
 * berlalu sejak T. Tidak ada toleransi tetap per laporan, sehingga mengirim
 * banyak laporan atau memakai ulang token lama tidak menambah kemajuan:
 * selalu berlaku P(baru) ≤ P(awal) + 1,1 × waktu nyata.
 */
export interface WatchClaim {
  userId: string;
  segmentId: string;
  positionSec: number;
  issuedAt: number;
}

/** Kelonggaran untuk jam pemutar dan jaringan, bukan untuk pemutaran cepat. */
export const WATCH_RATE = 1.1;
/** Jeda laporan terpanjang yang dihitung. Tab yang ditinggal tidak terus mengumpulkan waktu. */
export const MAX_GAP_SEC = 90;
/** Sekali per segmen: pemutar sering berhenti sesaat sebelum detik terakhir. */
export const END_SLACK_SEC = 2;

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET belum diatur.");
  return value;
}

const sign = (body: string) => createHmac("sha256", secret()).update(`tonton:${body}`).digest();

export function signWatch(claim: WatchClaim): string {
  const body = Buffer.from(JSON.stringify(claim)).toString("base64url");
  return `${body}.${sign(body).toString("base64url")}`;
}

export function readWatch(token: string, userId: string, segmentId: string): WatchClaim | null {
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const given = Buffer.from(signature, "base64url");
  const expected = sign(body);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const claim = JSON.parse(Buffer.from(body, "base64url").toString()) as WatchClaim;
  return claim.userId === userId && claim.segmentId === segmentId ? claim : null;
}

/** Posisi terjauh yang mungkin dicapai pemutar sejak token diterbitkan. */
export function plausiblePosition(claim: Pick<WatchClaim, "positionSec" | "issuedAt">, now: number): number {
  const elapsed = Math.min(MAX_GAP_SEC, Math.max(0, (now - claim.issuedAt) / 1000));
  return claim.positionSec + elapsed * WATCH_RATE;
}
