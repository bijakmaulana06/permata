"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BASE_RADIUS, BASE_Y, CROWN_RADIUS, CROWN_Y, GIRDLE_RADIUS } from "@/components/permata/geometry";
import type { Shot } from "./kamera";
import { createRandom, heightAt } from "./medan";

/** Efek cahaya di sekitar bangunan. Semua dihitung di shader, jadi murah untuk ponsel. */

const EIGHTH = Math.PI / 4;
const APOTHEM = Math.cos(EIGHTH / 2);

interface EffectProps {
  shot: React.RefObject<Shot>;
  time: { value: number };
}

/** Malam hari cahaya selalu keluar; siang hari hanya pada bagian yang membahasnya. */
const lightOf = (shot: Shot) => Math.max(shot.light, Math.max(0, shot.dusk * 2 - 1) * 0.75);

/** Cahaya perpustakaan yang jatuh keluar lewat delapan dinding kaca. */
export function LightSpill({ shot, time }: EffectProps) {
  const ref = useRef<THREE.Mesh>(null);
  const { geometry, material } = useMemo(() => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const sides: number[] = [];
    const index: number[] = [];
    const point = (angle: number, r: number, y: number, u: number, v: number, side: number) => {
      positions.push(Math.sin(angle) * r, y, Math.cos(angle) * r);
      uvs.push(u, v);
      sides.push(side);
    };
    const grid = (columns: number, rows: number, place: (u: number, v: number) => void) => {
      const first = positions.length / 3;
      for (let i = 0; i <= rows; i += 1) for (let j = 0; j <= columns; j += 1) place(j / columns, i / rows);
      for (let i = 0; i < rows; i += 1) {
        for (let j = 0; j < columns; j += 1) {
          const a = first + i * (columns + 1) + j;
          index.push(a, a + 1, a + columns + 1, a + 1, a + columns + 2, a + columns + 1);
        }
      }
    };
    for (let side = 0; side < 8; side += 1) {
      const center = (side + 0.5) * EIGHTH;
      // Kolam cahaya mengikuti permukaan tanah.
      grid(6, 14, (u, v) => {
        const angle = center + (u - 0.5) * EIGHTH * 0.8;
        const r = 0.78 + v * 2.5;
        point(angle, r, heightAt(Math.sin(angle) * r, Math.cos(angle) * r) + 0.025, u, v, side);
      });
      // Berkas tegak yang tampak dari samping.
      grid(1, 8, (u, v) => {
        const r = APOTHEM * 0.9 + v * 2;
        point(center, r, THREE.MathUtils.lerp(-0.6 - v * 0.2, -0.05 + v * 0.42, u), u, v, side);
      });
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    shape.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    shape.setAttribute("side", new THREE.Float32BufferAttribute(sides, 1));
    shape.setIndex(index);
    const paint = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: time, uLight: { value: 0 } },
      vertexShader: `attribute float side; varying vec2 vUv; varying float vSide;
        void main() { vUv = uv; vSide = side; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform float uLight; varying vec2 vUv; varying float vSide;
        void main() {
          float across = smoothstep(0.0, 0.34, vUv.x) * smoothstep(1.0, 0.66, vUv.x);
          float reach = pow(1.0 - vUv.y, 1.7) * smoothstep(0.0, 0.05, vUv.y);
          float breathe = 0.86 + 0.14 * sin(uTime * 0.9 + vSide * 2.1);
          gl_FragColor = vec4(1.0, 0.76, 0.45, across * reach * breathe * uLight * 0.62);
        }`,
    });
    return { geometry: shape, material: paint };
  }, [time]);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);
  useFrame(() => {
    const light = lightOf(shot.current);
    ref.current!.visible = light > 0.01;
    (ref.current!.material as THREE.ShaderMaterial).uniforms.uLight.value = light;
  });
  return <mesh ref={ref} geometry={geometry} material={material} renderOrder={1} />;
}

/** Titik cahaya yang naik dari perpustakaan, lalu mengembara di atas rumput seperti kunang-kunang. */
export function Fireflies({ shot, time, count }: EffectProps & { count: number }) {
  const ref = useRef<THREE.Points>(null);
  const { geometry, material } = useMemo(() => {
    const random = createRandom(31);
    const seeds = Float32Array.from({ length: count * 4 }, random);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    shape.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
    const paint = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: time, uLight: { value: 0 }, uSize: { value: 1 } },
      vertexShader: `attribute vec4 seed; uniform float uTime; uniform float uSize; varying float vAlpha;
        void main() {
          float t = fract(seed.x + uTime * (0.018 + seed.y * 0.02));
          float angle = seed.z * 6.2832 + t * 2.2 + sin(uTime * 0.4 + seed.w * 9.0) * 0.2;
          float r = 0.35 + pow(t, 0.8) * (1.4 + seed.w * 2.6);
          float y = 0.35 + sin(t * 3.1416) * (0.35 + seed.y * 1.1) - t * 0.75 + sin(uTime * 0.7 + seed.z * 20.0) * 0.06;
          vec4 view = modelViewMatrix * vec4(sin(angle) * r, y, cos(angle) * r, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = uSize * (0.7 + seed.y * 0.8) / -view.z;
          vAlpha = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.8, t) * (0.55 + 0.45 * sin(uTime * 2.0 + seed.w * 30.0));
        }`,
      fragmentShader: `uniform float uLight; varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float core = smoothstep(0.42, 0.12, d);
          float halo = pow(max(0.0, 1.0 - d), 2.0) * 0.5;
          gl_FragColor = vec4(mix(vec3(1.0, 0.7, 0.32), vec3(1.0, 0.95, 0.8), core), (core + halo) * vAlpha * uLight);
        }`,
    });
    return { geometry: shape, material: paint };
  }, [count, time]);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);
  useFrame(({ size, viewport }) => {
    const light = lightOf(shot.current);
    ref.current!.visible = light > 0.01;
    const { uniforms } = ref.current!.material as THREE.ShaderMaterial;
    uniforms.uLight.value = Math.min(1, light * 1.2);
    uniforms.uSize.value = size.height * viewport.dpr * 0.085;
  });
  return <points ref={ref} geometry={geometry} material={material} frustumCulled={false} renderOrder={3} />;
}

type Point = readonly [number, number, number];
const corner = (i: number, r: number, y: number): Point => [Math.sin(i * EIGHTH) * r, y, Math.cos(i * EIGHTH) * r];
const edgeMiddle = (i: number, r: number, y: number): Point => corner(i + 0.5, r * APOTHEM, y);

/** Rusuk bangunan: lingkar sabuk, tiang, segitiga atap, lingkar mahkota, dan lingkar alas. */
const EDGES = Array.from({ length: 8 }, (_, i): [Point, Point, number][] => [
  [corner(i, GIRDLE_RADIUS, 0), corner(i + 1, GIRDLE_RADIUS, 0), i],
  [corner(i, BASE_RADIUS, BASE_Y), corner(i, GIRDLE_RADIUS, 0), i - 1],
  [corner(i, GIRDLE_RADIUS, 0), edgeMiddle(i, CROWN_RADIUS, CROWN_Y), i],
  [corner(i + 1, GIRDLE_RADIUS, 0), edgeMiddle(i, CROWN_RADIUS, CROWN_Y), i + 1],
  [corner(i, CROWN_RADIUS, CROWN_Y), corner(i + 1, CROWN_RADIUS, CROWN_Y), i],
]).flat();

/** Cahaya yang berjalan di sepanjang rangka, berpindah dari satu rusuk ke rusuk berikutnya. */
export function FrameLight({ shot, time }: EffectProps) {
  const ref = useRef<THREE.Mesh>(null);
  const { geometry, material } = useMemo(() => {
    const positions: number[] = [];
    const along: number[] = [];
    const index: number[] = [];
    const [a, b, axis, sideways, upward, vertex] = Array.from({ length: 6 }, () => new THREE.Vector3());
    const ring = 5;
    for (const [from, to, order] of EDGES) {
      a.set(...from).multiplyScalar(1.022);
      b.set(...to).multiplyScalar(1.022);
      axis.subVectors(b, a).normalize();
      sideways.crossVectors(axis, upward.set(0.3, 1, 0.2)).normalize();
      upward.crossVectors(axis, sideways).normalize();
      const first = positions.length / 3;
      for (const end of [0, 1]) {
        for (let j = 0; j < ring; j += 1) {
          const turn = (j / ring) * Math.PI * 2;
          vertex.lerpVectors(a, b, end).addScaledVector(sideways, Math.cos(turn) * 0.0095).addScaledVector(upward, Math.sin(turn) * 0.0095);
          positions.push(vertex.x, vertex.y, vertex.z);
          along.push((order + end) / 8);
        }
      }
      for (let j = 0; j < ring; j += 1) {
        const next = (j + 1) % ring;
        index.push(first + j, first + next, first + ring + j, first + next, first + ring + next, first + ring + j);
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    shape.setAttribute("along", new THREE.Float32BufferAttribute(along, 1));
    shape.setIndex(index);
    const paint = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: time, uBond: { value: 0 } },
      vertexShader: `attribute float along; varying float vAlong;
        void main() { vAlong = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform float uBond; varying float vAlong;
        void main() {
          float lead = fract(vAlong * 2.0 - uTime * 0.28);
          float pulse = pow(lead, 5.0);
          gl_FragColor = vec4(mix(vec3(0.96, 0.6, 0.2), vec3(1.0, 0.93, 0.76), pulse), uBond * (0.42 + 0.58 * pulse));
        }`,
    });
    return { geometry: shape, material: paint };
  }, [time]);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);
  useFrame(() => {
    const { bond } = shot.current;
    ref.current!.visible = bond > 0.01;
    (ref.current!.material as THREE.ShaderMaterial).uniforms.uBond.value = bond;
  });
  return <mesh ref={ref} geometry={geometry} material={material} renderOrder={2} />;
}

const COVERS = ["#fffdf8", "#e9b48d", "#8fb7a1", "#fffdf8", "#d98560", "#f0d9a8"];

/** Karya tim yang naik dari mahkota terbuka dan menyebar ke sekolah. */
export function Works({ shot, time, count }: EffectProps & { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => {
    // Dua halaman yang sedikit terbuka, seperti buklet.
    const sheet = new THREE.PlaneGeometry(0.2, 0.14, 2, 1);
    const position = sheet.getAttribute("position");
    for (let i = 0; i < position.count; i += 1) position.setZ(i, Math.abs(position.getX(i)) * 0.45);
    sheet.computeVertexNormals();
    return sheet;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    const color = new THREE.Color();
    for (let i = 0; i < count; i += 1) ref.current!.setColorAt(i, color.set(COVERS[i % COVERS.length]));
    ref.current!.instanceColor!.needsUpdate = true;
  }, [count]);
  useFrame(() => {
    const mesh = ref.current!;
    const { rise } = shot.current;
    mesh.visible = rise > 0.01;
    if (!mesh.visible) return;
    for (let i = 0; i < count; i += 1) {
      const t = (i / count + time.value * 0.045) % 1;
      const angle = i * 2.4 + t * 5.5;
      const r = 0.16 + t ** 1.5 * 2.6;
      dummy.position.set(Math.sin(angle) * r, 0.1 + t ** 0.75 * 2.5, Math.cos(angle) * r);
      dummy.rotation.set(-0.9 + Math.sin(time.value * 1.4 + i) * 0.35, angle + Math.PI / 2, Math.sin(time.value + i * 2) * 0.3);
      dummy.scale.setScalar(rise * Math.min(1, t * 7, (1 - t) * 5));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, count]} frustumCulled={false} castShadow>
      <meshStandardMaterial side={THREE.DoubleSide} roughness={0.8} emissive="#ffe2b8" emissiveIntensity={0.16} />
    </instancedMesh>
  );
}
