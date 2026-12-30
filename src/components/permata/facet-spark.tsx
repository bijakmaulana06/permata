"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BufferAttribute, BufferGeometry, ShaderMaterial, type Points } from "three";
import { facetOutward } from "./facet-motion";
import { facetAnchor } from "./geometry";

const SPARKS = 26;
const SECONDS = 1.6;

/** Percikan singkat dari sisi yang baru menyala. Berhenti sendiri, lalu kanvas kembali diam. */
export function FacetSparks({ meetings, delay }: { meetings: readonly number[]; delay: number }) {
  const ref = useRef<Points>(null);
  const age = useRef(-delay);
  const { geometry, material } = useMemo(() => {
    const count = meetings.length * SPARKS;
    const start = new Float32Array(count * 3);
    const velocity = new Float32Array(count * 3);
    meetings.forEach((n, m) => {
      const anchor = facetAnchor(n);
      const out = facetOutward(n);
      for (let i = 0; i < SPARKS; i += 1) {
        const at = (m * SPARKS + i) * 3;
        const turn = i * 2.4;
        const wide = Math.sqrt((i + 0.5) / SPARKS);
        const side = [Math.cos(turn) * wide, Math.sin(turn) * wide, Math.sin(turn * 1.7) * wide];
        for (let axis = 0; axis < 3; axis += 1) {
          start[at + axis] = anchor[axis] + side[axis] * 0.12;
          velocity[at + axis] = out[axis] * (0.35 + (i % 5) * 0.08) + side[axis] * 0.32;
        }
      }
    });
    const shape = new BufferGeometry();
    shape.setAttribute("position", new BufferAttribute(start, 3));
    shape.setAttribute("velocity", new BufferAttribute(velocity, 3));
    const paint = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uAge: { value: 0 }, uSize: { value: 1 } },
      vertexShader: `attribute vec3 velocity; uniform float uAge; uniform float uSize; varying float vFade;
        void main() {
          float eased = 1.0 - pow(1.0 - uAge, 3.0);
          vec4 view = modelViewMatrix * vec4(position + velocity * eased - vec3(0.0, 0.22 * uAge * uAge, 0.0), 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = uSize * (1.0 - uAge * 0.6) / -view.z;
          vFade = smoothstep(0.0, 0.06, uAge) * (1.0 - uAge);
        }`,
      fragmentShader: `varying float vFade;
        void main() {
          vec2 p = abs(gl_PointCoord - 0.5);
          float cut = smoothstep(0.5, 0.42, p.x + p.y);
          gl_FragColor = vec4(mix(vec3(0.86, 0.5, 0.12), vec3(1.0, 0.86, 0.55), vFade), cut * min(1.0, vFade * 1.6));
        }`,
    });
    return { geometry: shape, material: paint };
  }, [meetings]);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  useFrame(({ size, viewport, invalidate }, delta) => {
    age.current += Math.min(delta, 0.05);
    const t = age.current / SECONDS;
    ref.current!.visible = t > 0 && t < 1;
    const { uniforms } = ref.current!.material as ShaderMaterial;
    uniforms.uAge.value = Math.min(1, Math.max(0, t));
    uniforms.uSize.value = size.height * viewport.dpr * 0.075;
    if (t < 1) invalidate();
  });
  return <points ref={ref} geometry={geometry} material={material} frustumCulled={false} renderOrder={4} />;
}
