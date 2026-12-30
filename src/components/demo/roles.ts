import type { DemoRole } from "@/server/demo/persona";

export const DEMO_ROLES: { role: DemoRole; label: string }[] = [
  { role: "student", label: "Mahasiswa" },
  { role: "lecturer", label: "Dosen" },
  { role: "teacher", label: "Guru Mitra" },
  { role: "coordinator", label: "Koordinator" },
];
