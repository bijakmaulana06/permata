import * as THREE from "three";

/** Bentuk lahan, batu, dan rumput. Semua prosedural dengan benih tetap, jadi selalu sama. */

export const GROUND = -0.742;
const PLATEAU = 1.35;

export function createRandom(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lattice = (x: number, z: number) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
function noise(x: number, z: number) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const u = THREE.MathUtils.smootherstep(x - xi, 0, 1);
  const v = THREE.MathUtils.smootherstep(z - zi, 0, 1);
  const mix = THREE.MathUtils.lerp;
  return mix(mix(lattice(xi, zi), lattice(xi + 1, zi), u), mix(lattice(xi, zi + 1), lattice(xi + 1, zi + 1), u), v) * 2 - 1;
}

/** Bangunan berdiri di puncak bukit landai; perbukitan rendah melingkar di kejauhan. */
export function heightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const beyond = Math.max(0, r - PLATEAU);
  const crest = -1.15 * (1 - Math.exp(-beyond * 0.2));
  const near = THREE.MathUtils.smoothstep(r, 1.5, 4) * (0.1 * noise(x * 0.8, z * 0.8) + 0.03 * noise(x * 2.6, z * 2.6));
  // Punggung bukit bergelombang searah, seperti lapisan batuan yang tersingkap.
  const middle = THREE.MathUtils.smoothstep(r, 3.2, 9);
  const ridge = 1 - Math.abs(noise(x * 0.16 + 3, z * 0.1 + 7));
  const far = THREE.MathUtils.smoothstep(r, 10, 28);
  const hills = middle * (0.75 * ridge * ridge - 0.45) + far * (2.4 * noise(x * 0.07 + 4, z * 0.07) + 0.9 * ridge + 0.5);
  return GROUND + crest + near + hills;
}

/** Kisi kutub: rapat di dekat bangunan, jarang di kejauhan. */
export function createTerrain(rings: number, segments: number): THREE.BufferGeometry {
  const positions: number[] = [0, GROUND, 0];
  const index: number[] = [];
  for (let i = 1; i <= rings; i += 1) {
    const t = i / rings;
    const r = 0.6 * t + 47 * t ** 2.6;
    for (let j = 0; j < segments; j += 1) {
      const angle = ((j + (i % 2) * 0.5) / segments) * Math.PI * 2;
      const x = Math.sin(angle) * r;
      const z = Math.cos(angle) * r;
      positions.push(x, heightAt(x, z), z);
    }
  }
  const at = (ring: number, j: number) => 1 + (ring - 1) * segments + (j % segments);
  for (let j = 0; j < segments; j += 1) index.push(0, at(1, j), at(1, j + 1));
  for (let i = 1; i < rings; i += 1) {
    for (let j = 0; j < segments; j += 1) {
      const [a, b, c, d] = [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1)];
      if (i % 2) index.push(a, c, b, b, c, d);
      else index.push(a, c, d, a, d, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Batu mineral rendah dengan bidang patah yang terlihat. */
export function createStone(seed: number): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const position = geometry.getAttribute("position");
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    p.fromBufferAttribute(position, i);
    const bump = 1 + 0.28 * noise(p.x * 1.3 + seed * 7, p.z * 1.3 + p.y * 2.1 + seed);
    // Bagian atas dipangkas mendatar seperti lempeng batu.
    p.multiplyScalar(bump);
    p.y = Math.min(p.y, 0.62) * 0.62;
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export interface Placement {
  matrix: THREE.Matrix4;
  tint: number;
}

export function placeStones(count: number, seed: number): Placement[] {
  const random = createRandom(seed);
  const up = new THREE.Vector3(0, 1, 0);
  return Array.from({ length: count }, () => {
    const angle = random() * Math.PI * 2;
    const r = 1.75 + random() ** 1.8 * 13;
    const x = Math.sin(angle) * r;
    const z = Math.cos(angle) * r;
    const size = (0.05 + random() ** 3 * 0.3) * (1 + r * 0.07);
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, heightAt(x, z) - size * 0.08, z),
      new THREE.Quaternion().setFromAxisAngle(up, random() * 6.28),
      new THREE.Vector3(size * (0.9 + random() * 0.8), size * (0.6 + random() * 0.4), size),
    );
    return { matrix, tint: random() };
  });
}

/** Helai rumput: bilah meruncing dengan tiga ruas, dilengkungkan di shader. */
export function createBlade(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const rows = [
    [0, 1],
    [0.4, 0.8],
    [0.75, 0.45],
    [1, 0],
  ];
  const positions = rows.flatMap(([y, w]) => [-w / 2, y, 0, w / 2, y, 0]);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(rows.flatMap(() => [0, 1, 0, 0, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]);
  return geometry;
}

/** Rumput tumbuh berumpun, bukan merata seperti karpet. */
export function placeGrass(count: number, seed: number): Placement[] {
  const random = createRandom(seed);
  const placements: Placement[] = [];
  const euler = new THREE.Euler();
  while (placements.length < count) {
    const angle = random() * Math.PI * 2;
    const r = 1.6 + random() ** 1.5 * 9;
    const cx = Math.sin(angle) * r;
    const cz = Math.cos(angle) * r;
    if (noise(cx * 0.55 + 20, cz * 0.55) < 0.02 + random() * 0.2) continue;
    const clump = 10 + Math.floor(random() * 26);
    const spread = 0.08 + random() * 0.24;
    const tall = 0.09 + random() * 0.13;
    for (let i = 0; i < clump && placements.length < count; i += 1) {
      const a = random() * Math.PI * 2;
      const d = Math.sqrt(random()) * spread;
      const x = cx + Math.sin(a) * d;
      const z = cz + Math.cos(a) * d;
      if (Math.hypot(x, z) < 1.5) continue;
      const height = tall * (0.55 + random() * 0.65);
      euler.set((random() - 0.5) * 0.5, random() * Math.PI, (random() - 0.5) * 0.5);
      placements.push({
        matrix: new THREE.Matrix4().compose(
          new THREE.Vector3(x, heightAt(x, z) - 0.01, z),
          new THREE.Quaternion().setFromEuler(euler),
          new THREE.Vector3(0.007 + random() * 0.006, height, 1),
        ),
        tint: random(),
      });
    }
  }
  return placements;
}
