"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Shot } from "./kamera";

/**
 * Bloom ringan. Adegan tetap digambar langsung ke kanvas, jadi warna dan tepi halusnya tidak berubah.
 * Hasilnya disalin sekali, bagian yang bercahaya dikaburkan pada seperempat resolusi ke bawah,
 * lalu ditambahkan di atasnya. Tidak ada salinan adegan beresolusi penuh yang diolah.
 */
const LEVELS = 4;

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

/** Siang hari pasir dan langit sudah terang, jadi yang dipilih hanya cahaya hangat perpustakaan dan kristal. */
const BRIGHT = `
  varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uTexel; uniform float uNight;
  vec3 pick(vec2 uv) {
    vec4 c = texture2D(uMap, uv);
    float top = max(c.r, max(c.g, c.b));
    float vivid = (top - min(c.r, min(c.g, c.b))) / max(top, 0.001);
    float day = smoothstep(0.72, 1.0, top) * smoothstep(0.3, 0.6, vivid);
    float night = smoothstep(0.42, 0.95, top);
    return c.rgb * c.rgb * mix(day, night, uNight);
  }
  void main() {
    gl_FragColor = vec4((pick(vUv + uTexel * vec2(-1.0, -1.0)) + pick(vUv + uTexel * vec2(1.0, -1.0)) + pick(vUv + uTexel * vec2(-1.0, 1.0)) + pick(vUv + uTexel)) * 0.25, 1.0);
  }`;

const DOWN = `
  varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uTexel;
  void main() {
    vec3 sum = texture2D(uMap, vUv).rgb * 4.0;
    sum += texture2D(uMap, vUv + uTexel).rgb + texture2D(uMap, vUv - uTexel).rgb;
    sum += texture2D(uMap, vUv + uTexel * vec2(1.0, -1.0)).rgb + texture2D(uMap, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
    gl_FragColor = vec4(sum / 8.0, 1.0);
  }`;

const BLUR_UP = `
  varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uTexel; uniform float uStrength; uniform bool uFinal;
  void main() {
    vec3 sum = texture2D(uMap, vUv + uTexel * vec2(-1.0, 0.0)).rgb + texture2D(uMap, vUv + uTexel * vec2(1.0, 0.0)).rgb;
    sum += texture2D(uMap, vUv + uTexel * vec2(0.0, -1.0)).rgb + texture2D(uMap, vUv + uTexel * vec2(0.0, 1.0)).rgb;
    sum += (texture2D(uMap, vUv + uTexel * 0.5).rgb + texture2D(uMap, vUv - uTexel * 0.5).rgb) * 2.0;
    vec3 glow = sum / 8.0 * uStrength;
    if (uFinal) glow = 1.0 - exp(-glow);
    // Alfa ikut naik, sehingga cahaya menyatu dengan langit CSS dan tidak pernah terpotong menjadi putih.
    gl_FragColor = vec4(glow, uFinal ? max(glow.r, max(glow.g, glow.b)) : 1.0);
  }`;

export function Bloom({ shot }: { shot: React.RefObject<Shot> }) {
  const gl = useThree((state) => state.gl);
  const isReady = useRef(false);
  const kit = useMemo(() => {
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, blending: Partial<THREE.ShaderMaterialParameters>) =>
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader,
        uniforms: { uMap: { value: null }, uTexel: { value: new THREE.Vector2() }, ...uniforms },
        depthTest: false,
        depthWrite: false,
        ...blending,
      });
    const add = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendEquation: THREE.AddEquation } as const;
    const materials = {
      bright: make(BRIGHT, { uNight: { value: 0 } }, { blending: THREE.NoBlending }),
      down: make(DOWN, {}, { blending: THREE.NoBlending }),
      up: make(BLUR_UP, { uStrength: { value: 0.85 }, uFinal: { value: false } }, { ...add, blendDst: THREE.OneFactor }),
      final: make(BLUR_UP, { uStrength: { value: 1 }, uFinal: { value: true } }, { ...add, blendDst: THREE.OneMinusSrcAlphaFactor }),
    };
    const plane = new THREE.PlaneGeometry(2, 2);
    const scene = new THREE.Scene();
    const quads = Object.values(materials).map((material) => {
      const quad = new THREE.Mesh(plane, material);
      quad.frustumCulled = false;
      scene.add(quad);
      return quad;
    });
    return {
      materials,
      scene,
      quads,
      plane,
      camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
      size: new THREE.Vector2(),
      copy: null as THREE.FramebufferTexture | null,
      levels: Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })),
    };
  }, []);
  const kitRef = useRef(kit);

  useEffect(() => {
    let isGone = false;
    const own = kitRef.current;
    void gl.compileAsync(kit.scene, kit.camera).then(() => {
      isReady.current = !isGone;
    });
    return () => {
      isGone = true;
      isReady.current = false;
      own.copy?.dispose();
      own.copy = null;
      kit.levels.forEach((level) => level.dispose());
      Object.values(kit.materials).forEach((material) => material.dispose());
      kit.plane.dispose();
    };
  }, [gl, kit]);

  // Prioritas di atas nol: komponen ini yang menggambar adegan, menggantikan gambar bawaan.
  useFrame(({ gl, scene, camera }) => {
    gl.render(scene, camera);
    if (!isReady.current) return;
    const own = kitRef.current;
    const { materials, levels, size } = own;

    gl.getDrawingBufferSize(size);
    if (!own.copy || own.copy.image.width !== size.x || own.copy.image.height !== size.y) {
      own.copy?.dispose();
      own.copy = new THREE.FramebufferTexture(size.x, size.y);
      own.copy.minFilter = own.copy.magFilter = THREE.LinearFilter;
      levels.forEach((level, i) => level.setSize(Math.max(1, size.x >> (i + 2)), Math.max(1, size.y >> (i + 2))));
    }
    gl.copyFramebufferToTexture(own.copy);

    const draw = (material: THREE.ShaderMaterial, map: THREE.Texture, width: number, height: number, target: THREE.WebGLRenderTarget | null) => {
      own.quads.forEach((quad) => (quad.visible = quad.material === material));
      material.uniforms.uMap.value = map;
      material.uniforms.uTexel.value.set(1 / width, 1 / height);
      gl.setRenderTarget(target);
      gl.render(own.scene, own.camera);
    };
    const { dusk, light } = shot.current;
    const night = Math.max(0, dusk * 2 - 1);
    materials.bright.uniforms.uNight.value = night;
    materials.final.uniforms.uStrength.value = 0.32 + light * 0.25 + night * 0.35;

    const wasClearing = gl.autoClear;
    gl.autoClear = false;
    draw(materials.bright, own.copy, size.x, size.y, levels[0]);
    for (let i = 1; i < LEVELS; i += 1) draw(materials.down, levels[i - 1].texture, levels[i - 1].width, levels[i - 1].height, levels[i]);
    for (let i = LEVELS - 1; i > 0; i -= 1) draw(materials.up, levels[i].texture, levels[i].width, levels[i].height, levels[i - 1]);
    draw(materials.final, levels[0].texture, levels[0].width, levels[0].height, null);
    gl.autoClear = wasClearing;
  }, 1);
  return null;
}
