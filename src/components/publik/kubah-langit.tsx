"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { world } from "./dunia";

/** Awan malam dan bintang. Warna dasar langit tetap dari CSS di belakang kanvas. */
export function SkyDome({ time, cloud }: { time: { value: number }; cloud: THREE.Texture }) {
  const ref = useRef<THREE.Mesh>(null);
  const { geometry, material } = useMemo(
    () => ({
      geometry: new THREE.SphereGeometry(1, 24, 16),
      material: new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: time,
          uCloud: { value: cloud },
          uTitle: { value: 1 },
          uNarrow: { value: 0 },
          uMoon: { value: new THREE.Vector3(-6, 3.4, 3.2).normalize() },
        },
        vertexShader: `varying vec3 vDirection; varying vec2 vScreen;
          void main() {
            vDirection = position;
            vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
            vScreen = p.xy / p.w;
            gl_Position = p.xyww;
          }`,
        fragmentShader: `uniform float uTime, uTitle, uNarrow; uniform sampler2D uCloud; uniform vec3 uMoon;
          varying vec3 vDirection; varying vec2 vScreen;
          float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
          void main() {
            vec3 d = normalize(vDirection);
            vec2 plane = d.xz / (max(d.y, 0.0) + 0.16);
            float wind = uTime * 0.0035;
            float base = texture2D(uCloud, plane * 0.07 + vec2(wind, wind * 0.4)).b;
            float detail = texture2D(uCloud, plane * 0.21 - vec2(wind * 1.7, 0.0)).b;
            float shape = base * 0.72 + detail * 0.28;
            float density = smoothstep(0.45, 0.62, shape) * smoothstep(0.02, 0.2, d.y);
            // Sisi awan yang menghadap bulan lebih terang.
            float lit = clamp((shape - texture2D(uCloud, plane * 0.07 + vec2(wind, wind * 0.4) + uMoon.xz * 0.012).b) * 7.0 + 0.62, 0.0, 1.0);
            vec3 shade = vec3(0.1, 0.14, 0.2);
            vec3 light = vec3(0.3, 0.38, 0.48);
            // Judul pembuka berada di belakang kanvas, jadi awan menipis di depannya.
            float clear = 1.0 - uTitle * mix(smoothstep(0.85, 0.45, vScreen.x), 1.0, uNarrow);
            float cloudAlpha = density * 0.5 * clear;

            vec3 cell = floor(d * 190.0);
            float seed = hash(cell);
            float point = smoothstep(0.5, 0.05, length(fract(d * 190.0) - 0.5));
            float star = step(0.982, seed) * point * (0.55 + 0.45 * sin(uTime * 1.6 + seed * 9000.0)) * smoothstep(0.03, 0.25, d.y) * (1.0 - density);

            float alpha = max(cloudAlpha, star);
            vec3 color = (mix(shade, light, lit) * cloudAlpha + vec3(0.92, 0.95, 1.0) * star) / max(cloudAlpha + star, 0.0001);
            gl_FragColor = vec4(color, alpha);
          }`,
      }),
    }),
    [time, cloud],
  );
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);
  useFrame(({ size }, delta) => {
    const { uniforms } = ref.current!.material as THREE.ShaderMaterial;
    uniforms.uNarrow.value = size.width < size.height ? 1 : 0;
    uniforms.uTitle.value = THREE.MathUtils.damp(uniforms.uTitle.value, world.titleBehind ? 1 : 0, 4, delta);
  });
  return <mesh ref={ref} geometry={geometry} material={material} frustumCulled={false} renderOrder={-1} />;
}
