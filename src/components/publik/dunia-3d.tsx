"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import * as THREE from "three";
import { EXPLODE_OFFSET, PermataModel, preloadPermata } from "@/components/permata/permata-model";
import { sweepAt } from "@/components/permata/facet-motion";
import { subscribe, world } from "./dunia";
import { Fireflies, FrameLight, LightSpill, Works } from "./efek";
import { PHASE_FACETS, type Shot } from "./kamera";
import { skyAt } from "./langit";
import { createBlade, createRandom, createStone, createTerrain, heightAt, placeGrass, placeStones, type Placement } from "./medan";

preloadPermata();

type Quality = "high" | "low";
const FOV = 32;
const DEG = Math.PI / 180;

/** Nilai shader yang dipakai bersama semua material lanskap. */
const uniforms = {
  uTime: { value: 0 },
  uHaze: { value: new THREE.Color() },
};

/**
 * Kabut dihitung setelah tone mapping, dalam sRGB, sehingga warnanya persis sama
 * dengan langit CSS di belakang kanvas. Lahan juga mendapat lapisan mineral tipis.
 */
function landscapeMaterial(kind: "ground" | "stone" | "grass"): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: kind === "ground" ? "#cdccc6" : "#ffffff",
    roughness: 1,
    flatShading: kind === "stone",
    side: kind === "grass" ? THREE.DoubleSide : THREE.FrontSide,
    envMapIntensity: 0.4,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLand;\nvarying float vTip;\nuniform float uTime;")
      .replace(
        "#include <project_vertex>",
        `vec4 landPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          landPosition = instanceMatrix * landPosition;
        #endif
        landPosition = modelMatrix * landPosition;
        vTip = position.y;
        ${
          kind === "grass"
            ? `float sway = sin(uTime * 1.3 + landPosition.x * 1.7 + landPosition.z * 0.9) * 0.6 + sin(uTime * 2.9 + landPosition.x * 5.0) * 0.25;
        landPosition.x += (0.035 + sway * 0.022) * vTip * vTip;
        landPosition.y -= 0.012 * vTip * vTip;`
            : ""
        }
        vLand = landPosition.xyz;
        vec4 mvPosition = viewMatrix * landPosition;
        gl_Position = projectionMatrix * mvPosition;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLand;\nvarying float vTip;\nuniform vec3 uHaze;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        ${
          kind === "ground"
            ? `float band = vLand.y * 9.0 + sin(vLand.x * 0.9) * 0.5 + sin(vLand.z * 0.7 + vLand.x * 0.4) * 0.5;
        float strata = smoothstep(0.42, 0.5, abs(fract(band) - 0.5));
        float grain = fract(sin(dot(floor(vLand.xz * 90.0), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= 1.0 - strata * 0.055 - grain * 0.045;
        diffuseColor.rgb *= 1.0 - 0.42 * (1.0 - smoothstep(0.55, 1.5, length(vLand.xz)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.9, 0.84), smoothstep(-0.2, 0.9, sin(vLand.x * 0.55 + 2.0) * sin(vLand.z * 0.48)) * 0.6);`
            : ""
        }
        ${kind === "grass" ? "diffuseColor.rgb *= mix(0.62, 1.12, vTip);" : ""}`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        float hazeDistance = distance(vLand, cameraPosition);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, smoothstep(8.0, 40.0, hazeDistance) * 0.94);`,
      );
  };
  material.customProgramCacheKey = () => `lanskap-${kind}`;
  return material;
}

function Instances({ geometry, material, placements, palette, shadows }: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  placements: readonly Placement[];
  palette: readonly string[];
  shadows?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const colors = palette.map((value) => new THREE.Color(value));
    const color = new THREE.Color();
    placements.forEach(({ matrix, tint }, i) => {
      mesh.setMatrixAt(i, matrix);
      const scaled = tint * (colors.length - 1);
      const base = Math.min(colors.length - 2, Math.floor(scaled));
      mesh.setColorAt(i, color.copy(colors[base]).lerp(colors[base + 1], scaled - base));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [placements, palette]);
  return <instancedMesh ref={ref} args={[geometry, material, placements.length]} castShadow={shadows} receiveShadow />;
}

const STONE_COLORS = ["#cfc8ba", "#e7e1d6", "#bfc4c4"];
const GRASS_COLORS = ["#a9a878", "#cdbf8c", "#8f9f7c"];

function Landscape({ quality }: { quality: Quality }) {
  const high = quality === "high";
  const parts = useMemo(
    () => ({
      terrain: createTerrain(high ? 110 : 70, high ? 176 : 112),
      ground: landscapeMaterial("ground"),
      stone: landscapeMaterial("stone"),
      grass: landscapeMaterial("grass"),
      stones: [1, 2, 3].map(createStone),
      blade: createBlade(),
      placements: [11, 12, 13].map((seed) => placeStones(high ? 26 : 14, seed)),
      blades: placeGrass(high ? 9000 : 3000, 5),
    }),
    [high],
  );
  useEffect(
    () => () => {
      [parts.terrain, parts.blade, ...parts.stones].forEach((geometry) => geometry.dispose());
      [parts.ground, parts.stone, parts.grass].forEach((material) => material.dispose());
    },
    [parts],
  );
  return (
    <>
      <mesh geometry={parts.terrain} material={parts.ground} receiveShadow />
      {parts.stones.map((geometry, i) => (
        <Instances key={i} geometry={geometry} material={parts.stone} placements={parts.placements[i]} palette={STONE_COLORS} shadows />
      ))}
      <Instances geometry={parts.blade} material={parts.grass} placements={parts.blades} palette={GRASS_COLORS} />
    </>
  );
}

/** Empat batu pijakan menuju bangunan. Menyala satu per satu saat segmen contoh tuntas. */
function SteppingStones() {
  const geometry = useMemo(() => new THREE.CylinderGeometry(0.19, 0.22, 0.09, 7), []);
  const refs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  useFrame((_, delta) => {
    refs.current.forEach((material, i) => {
      if (!material) return;
      const lit = i < world.litStones ? 1 : 0;
      material.emissiveIntensity = THREE.MathUtils.damp(material.emissiveIntensity, lit * 0.9, 3, delta);
    });
  });
  return (
    <>
      {[0, 1, 2, 3].map((i) => {
        const z = 3.5 - i * 0.56;
        const x = Math.sin(i * 1.9) * 0.16;
        return (
          <mesh key={i} geometry={geometry} position={[x, heightAt(x, z) + 0.02, z]} rotation-y={i * 1.3} castShadow receiveShadow>
            <meshStandardMaterial
              ref={(material) => void (refs.current[i] = material)}
              color="#e3dccf"
              emissive="#e59a3c"
              emissiveIntensity={0}
              roughness={0.9}
              flatShading
            />
          </mesh>
        );
      })}
    </>
  );
}

/** Lembar kertas yang terbawa angin dari perpustakaan. */
function Papers({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => {
    const sheet = new THREE.PlaneGeometry(0.1, 0.14, 6, 1);
    const position = sheet.getAttribute("position");
    for (let i = 0; i < position.count; i += 1) position.setZ(i, Math.sin((position.getX(i) / 0.05) * 1.4) * 0.012);
    sheet.computeVertexNormals();
    return sheet;
  }, []);
  const seeds = useMemo(() => {
    const random = createRandom(77);
    return Array.from({ length: count }, (_, i) => ({
      phase: (i + random()) / count,
      angle: random() * Math.PI * 2,
      reach: 2.2 + random() * 3.4,
      height: 0.5 + random() * 1.5,
      spin: 0.4 + random() * 0.9,
      size: 0.75 + random() * 0.6,
    }));
  }, [count]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const projected = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const mesh = ref.current!;
    const time = uniforms.uTime.value;
    seeds.forEach((seed, i) => {
      const t = (seed.phase + time * 0.012) % 1;
      const angle = seed.angle + t * 2.4;
      const r = 1 + t * seed.reach;
      dummy.position.set(
        Math.sin(angle) * r,
        0.35 + Math.sin(t * Math.PI) * seed.height + Math.sin(time * 0.5 + i) * 0.05,
        Math.cos(angle) * r,
      );
      dummy.rotation.set(time * seed.spin * 0.35 + i, time * seed.spin * 0.25, Math.sin(time * seed.spin * 0.6 + i) * 0.6);
      // Mengecil di awal dan akhir lintasan, supaya tidak muncul tiba-tiba.
      let scale = Math.min(1, t * 8, (1 - t) * 8);
      if (world.titleBehind) {
        // Judul berada di belakang kanvas, jadi kertas tidak boleh melintas di depannya.
        const { x, y } = projected.copy(dummy.position).project(camera);
        const clear = Math.max(THREE.MathUtils.smoothstep(x, 0.3, 0.45), 1 - THREE.MathUtils.smoothstep(y, -0.15, 0.05));
        scale *= clear;
      }
      dummy.scale.setScalar(seed.size * scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, count]} frustumCulled={false}>
      <meshStandardMaterial color="#fffdf8" side={THREE.DoubleSide} roughness={0.85} emissive="#fff3df" emissiveIntensity={0.12} />
    </instancedMesh>
  );
}

const SUN_DAY = new THREE.Color("#fff6e8");
const SUN_LATE = new THREE.Color("#ffd9a3");
const SUN_DUSK = new THREE.Color("#7f9cc4");
const SKY_DAY = new THREE.Color("#dfe9f2");
const SKY_DUSK = new THREE.Color("#7d9cc2");
const GROUND_DAY = new THREE.Color("#e9e2d6");
const GROUND_DUSK = new THREE.Color("#2b3340");

function Rig({ shotRef, reduced, onReady }: { shotRef: React.RefObject<Shot>; reduced: boolean; onReady: () => void }) {
  const invalidate = useThree((state) => state.invalidate);
  const pointer = useRef({ x: 0, y: 0 });
  const sun = useRef<THREE.DirectionalLight>(null);
  const sky = useRef<THREE.HemisphereLight>(null);
  const lamp = useRef<THREE.PointLight>(null);
  const frames = useRef(0);

  useEffect(() => {
    world.redraw = () => invalidate();
    if (reduced) return;
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.current = { x: event.clientX / window.innerWidth - 0.5, y: event.clientY / window.innerHeight - 0.5 };
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      world.redraw = () => {};
      window.removeEventListener("pointermove", move);
    };
  }, [invalidate, reduced]);

  useFrame(({ camera, size, scene }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const shot = shotRef.current;
    for (const key of Object.keys(shot) as (keyof Shot)[]) {
      shot[key] = reduced ? world.shot[key] : THREE.MathUtils.damp(shot[key], world.shot[key], 5, delta);
    }
    if (!reduced) uniforms.uTime.value += delta;

    const az = (shot.az + pointer.current.x * 3) * DEG;
    const el = (shot.el - pointer.current.y * 1.5) * DEG;
    const flat = Math.cos(el) * shot.dist;
    const x = Math.sin(az) * flat;
    const z = Math.cos(az) * flat;
    camera.position.set(x, Math.max(shot.look + Math.sin(el) * shot.dist, heightAt(x, z) + 0.28), z);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, shot.look, 0);
    (camera as THREE.PerspectiveCamera).setViewOffset(
      size.width,
      size.height,
      (-shot.x * size.width) / 2,
      (shot.y * size.height) / 2,
      size.width,
      size.height,
    );

    const { dusk } = shot;
    const late = Math.min(1, dusk * 2);
    const night = Math.max(0, dusk * 2 - 1);
    const { low, middle } = skyAt(dusk);
    uniforms.uHaze.value.setRGB(
      ...([0, 1, 2].map((i) => THREE.MathUtils.lerp(low[i], middle[i], 0.35 + night * 0.3) / 255) as [number, number, number]),
      THREE.LinearSRGBColorSpace,
    );
    sun.current!.color.copy(SUN_DAY).lerp(SUN_LATE, late).lerp(SUN_DUSK, night);
    sun.current!.intensity = THREE.MathUtils.lerp(2.6 - late * 0.2, 0.2, night);
    sky.current!.intensity = THREE.MathUtils.lerp(0.75, 0.2, night);
    sky.current!.color.copy(SKY_DAY).lerp(SKY_DUSK, night);
    sky.current!.groundColor.copy(GROUND_DAY).lerp(GROUND_DUSK, night);
    lamp.current!.intensity = 1.6 + shot.light * 4 + late * 0.8 + night * (5 + world.readiness * 7);
    scene.environmentIntensity = THREE.MathUtils.lerp(0.5, 0.08, night);

    frames.current += 1;
    if (frames.current === 3) onReady();
    else if (frames.current < 3) invalidate();
  });

  return (
    <>
      <hemisphereLight ref={sky} args={["#dfe9f2", "#e9e2d6", 1.3]} />
      <directionalLight
        ref={sun}
        position={[-6, 3.4, 3.2]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-far={16}
      />
      <pointLight ref={lamp} position={[0, 0.05, 0]} color="#ffac5c" distance={7} decay={2} />
    </>
  );
}

/** Kilau berjalan dari sisi 1 sampai 16, lalu jeda. Hanya saat bangunan utuh dan tidak ada fase yang disorot. */
const SWEEP_EVERY = 9;
const SWEEP_SPEED = 8;

function Building({ quality, shot, reduced }: { quality: Quality; shot: React.RefObject<Shot>; reduced: boolean }) {
  const explode = useRef(0);
  const scatter = useRef(0);
  const boost = useRef(new Float32Array(16));
  const phase = useSyncExternalStore(subscribe, () => world.phase, () => 0);
  const lift = useRef<THREE.Group>(null);
  // Lapis kaca turun saat gedung terurai. Seluruh gedung diangkat agar lapis itu tetap di atas tanah.
  useFrame(() => {
    explode.current = shot.current.explode;
    scatter.current = shot.current.scatter;
    lift.current!.position.y = -EXPLODE_OFFSET.shell * explode.current;
    const isResting = !reduced && world.phase === 0 && explode.current < 0.01 && scatter.current < 0.01;
    const position = (uniforms.uTime.value % SWEEP_EVERY) * SWEEP_SPEED - 3;
    for (let i = 0; i < 16; i += 1) {
      const wanted = isResting ? sweepAt(i + 1, position) * 0.55 : 0;
      boost.current[i] = Math.max(wanted, boost.current[i] * 0.9);
    }
  }, -1);
  // Model tidak menentukan bayangan sendiri; hanya bagian padat yang menjatuhkannya.
  useLayoutEffect(() => {
    lift.current!.traverse((object) => {
      const glass = /^facet_0|roof_glass|light|lamps/.test(object.name) || /^facet_0/.test(object.parent?.name ?? "");
      object.castShadow = object instanceof THREE.Mesh && !glass;
      // Isi perpustakaan sedikit lebih hangat, supaya tampak menyala juga pada siang hari.
      if (/^(interior|books)$/.test(object.name)) {
        ((object as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setRGB(1.14, 0.92, 0.66);
      }
    });
  }, []);
  return (
    <group ref={lift}>
      <PermataModel quality={quality} explode={explode} scatter={scatter} boost={boost} highlighted={PHASE_FACETS[phase]} />
    </group>
  );
}

export default function World3D({ reduced, narrow, active, onReady, onLost }: {
  reduced: boolean;
  narrow: boolean;
  active: boolean;
  onReady: () => void;
  onLost: () => void;
}) {
  const quality: Quality = narrow ? "low" : "high";
  const shot = useRef<Shot>({ ...world.shot });
  const time = uniforms.uTime;
  const high = quality === "high";
  return (
    <Canvas
      aria-hidden
      dpr={[1, 1.5]}
      shadows="percentage"
      frameloop={!active ? "never" : reduced ? "demand" : "always"}
      camera={{ fov: FOV, near: 0.1, far: 90 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", onLost, { once: true });
      }}
      style={{ pointerEvents: "none" }}
    >
      <Rig shotRef={shot} reduced={reduced} onReady={onReady} />
      <Environment resolution={128} frames={1}>
        <color attach="background" args={["#c9d4da"]} />
        <Lightformer form="rect" intensity={2.2} color="#ffffff" position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[9, 9, 1]} />
        <Lightformer form="rect" intensity={1.8} color="#fff1dc" position={[-6, 2, 3]} rotation-y={Math.PI / 2} scale={[7, 4, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#b9cfdf" position={[6, 1, -3]} rotation-y={-Math.PI / 2} scale={[7, 3, 1]} />
      </Environment>
      <Landscape quality={quality} />
      <SteppingStones />
      <Papers count={quality === "high" ? 26 : 12} />
      <Building quality={quality} shot={shot} reduced={reduced} />
      <LightSpill shot={shot} time={time} />
      <FrameLight shot={shot} time={time} />
      <Works shot={shot} time={time} count={high ? 34 : 16} />
      <Fireflies shot={shot} time={time} count={high ? 90 : 36} />
    </Canvas>
  );
}
