"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { TRIPLANAR } from "@/components/permata/triplanar";
import type { Shot } from "./kamera";
import { createRandom, heightAt } from "./medan";

/** Batang segi enam dengan ujung meruncing yang sedikit miring, seperti kristal kuarsa. */
function createCrystal(): THREE.BufferGeometry {
  const positions: number[] = [];
  const at = (i: number, y: number, r: number) => [Math.sin((i / 6) * Math.PI * 2) * r, y, Math.cos((i / 6) * Math.PI * 2) * r];
  const tip = [0.05, 1, 0.03];
  for (let i = 0; i < 6; i += 1) {
    const [a, b] = [at(i, 0, 0.17), at(i + 1, 0, 0.17)];
    const [c, d] = [at(i, 0.68 + (i % 2) * 0.07, 0.15), at(i + 1, 0.68 + ((i + 1) % 2) * 0.07, 0.15)];
    positions.push(...a, ...b, ...c, ...c, ...b, ...d, ...c, ...d, ...tip);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const COLORS = ["#8fb3a6", "#b4cfd6", "#d9bd90"];
const NIGHT = new THREE.Color("#58d6b0");

/** Permata mentah yang tumbuh di sekitar bangunan: bahan yang belum dikerjakan sisi demi sisi. */
export function Crystals({ shot, surface, quality }: { shot: React.RefObject<Shot>; surface: THREE.Texture; quality: "high" | "low" }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const high = quality === "high";
  const matrices = useMemo(() => {
    const random = createRandom(208);
    const list: { matrix: THREE.Matrix4; tone: number }[] = [];
    const clusters = high ? 15 : 9;
    for (let c = 0; c < clusters; c += 1) {
      const angle = ((c + random() * 0.7) / clusters) * Math.PI * 2;
      const r = 1.85 + random() ** 1.6 * 3.2;
      const size = 0.16 + random() * 0.24;
      const members = 4 + Math.floor(random() * 4);
      for (let i = 0; i < members; i += 1) {
        const turn = (i / members) * Math.PI * 2 + random();
        const lean = i === 0 ? 0.08 : 0.3 + random() * 0.45;
        const x = Math.sin(angle) * r + Math.sin(turn) * size * 0.2;
        const z = Math.cos(angle) * r + Math.cos(turn) * size * 0.2;
        const tall = size * (i === 0 ? 1.25 : 0.45 + random() * 0.55);
        list.push({
          tone: c % COLORS.length,
          matrix: new THREE.Matrix4().compose(
            new THREE.Vector3(x, heightAt(x, z) - 0.02, z),
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)), lean),
            new THREE.Vector3(tall * 0.9, tall, tall * 0.9),
          ),
        });
      }
    }
    return list;
  }, [high]);
  const { geometry, material } = useMemo(() => {
    const glow = { value: 0 };
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0, envMapIntensity: 1.5 });
    paint.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uSurface: { value: surface }, uGlow: glow, uNightColor: { value: NIGHT } });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWhere; varying float vRise;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWhere = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vRise = position.y;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vWhere; varying float vRise; uniform sampler2D uSurface; uniform float uGlow; uniform vec3 uNightColor;\n${TRIPLANAR}`)
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          vec3 bump;
          vec4 vein = triplanar(uSurface, vWhere * 2.1, normalize(cross(dFdx(vWhere), dFdy(vWhere))), bump);
          // Urat di dalam batu, pekat di pangkal dan bening di ujung.
          diffuseColor.rgb *= mix(0.42, 1.15, smoothstep(0.0, 0.85, vRise)) * (0.7 + 0.5 * vein.b);`,
        )
        .replace("#include <normal_fragment_maps>", "normal = normalize(normal + mat3(viewMatrix) * bump * 0.45);")
        .replace(
          "#include <emissivemap_fragment>",
          `float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);
          vec3 film = 0.5 + 0.5 * cos(6.2832 * (rim * 0.9 + vein.b * 0.4 + vec3(0.0, 0.33, 0.67)));
          totalEmissiveRadiance += film * rim * 0.16 * (1.0 - uGlow) + diffuseColor.rgb * (rim * 0.5 + 0.12) * (1.0 - uGlow * 0.6) + mix(diffuseColor.rgb, uNightColor, 0.4) * uGlow * (0.12 + rim * 0.5 + smoothstep(0.5, 0.0, vRise) * 0.35);`,
        );
    };
    paint.customProgramCacheKey = () => "kristal";
    paint.userData.glow = glow;
    return { geometry: createCrystal(), material: paint };
  }, [surface]);
  useLayoutEffect(() => {
    const colors = COLORS.map((value) => new THREE.Color(value));
    matrices.forEach(({ matrix, tone }, i) => {
      ref.current!.setMatrixAt(i, matrix);
      ref.current!.setColorAt(i, colors[tone]);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [matrices]);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);
  useFrame(() => {
    (ref.current!.material as THREE.Material).userData.glow.value = Math.max(0, shot.current.dusk * 2 - 1);
  });
  return <instancedMesh ref={ref} args={[geometry, material, matrices.length]} castShadow receiveShadow />;
}
