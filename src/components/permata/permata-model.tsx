"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame, useThree, type ThreeElements, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  MathUtils,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { facetDrift, facetOutward, landingFlash } from "./facet-motion";
import { TRIPLANAR } from "./triplanar";
import { FACET_STYLE, type Facet, type FacetStatus } from "./types";
import { useReducedMotion } from "./use-reduced-motion";

export const PERMATA_MODEL_URL = "/models/permata.glb";
const DRACO_PATH = "/draco/";

/** Panggil lebih awal (misalnya saat halaman dibuka) supaya gedung muncul tanpa jeda. */
export function preloadPermata(): void {
  useGLTF.preload(PERMATA_MODEL_URL, DRACO_PATH);
}

export interface PermataModelProps extends Omit<PropsOf<"group">, "ref"> {
  /** Kosong: bangunan netral tanpa warna status, dipakai website publik. */
  facets?: readonly Facet[];
  selected?: number | null;
  /** Faset yang disorot bersama, misalnya satu fase atau satu tahap. */
  highlighted?: readonly number[];
  onFacetClick?: (meetingNumber: number) => void;
  /** Dipanggil saat penunjuk masuk ke faset, dan dengan `null` saat keluar. */
  onFacetHover?: (meetingNumber: number | null) => void;
  /**
   * 0 = utuh, 1 = tiga lapis (atap, kaca, perpustakaan) terpisah. Dibaca tiap frame.
   * Pada `frameloop="demand"` pemanggil perlu menjalankan `invalidate()` setelah mengubahnya.
   */
  explode?: RefObject<number>;
  /** 0 = utuh, 1 = keenam belas sisi melayang di luar bangunan. Dibaca tiap frame, seperti `explode`. */
  scatter?: RefObject<number>;
  /** Sejauh apa sisi melayang saat `scatter` = 1. Kecilkan bila kanvasnya sempit. */
  scatterReach?: number;
  /** Terang tambahan 0..1 untuk tiap sisi, urut pertemuan 1..16. Dibaca tiap frame, seperti `explode`. */
  boost?: RefObject<Float32Array>;
  /** Tekstur permukaan (normal dan kekasaran) untuk adegan yang membuatnya. Kosong: permukaan polos. */
  surfaces?: { slate: Texture; rock: Texture };
  /** "low" memakai material murah untuk ponsel. */
  quality?: "high" | "low";
}
type PropsOf<K extends keyof ThreeElements> = ThreeElements[K];

/** Pergeseran vertikal tiap lapis saat `explode` = 1. */
export const EXPLODE_OFFSET = { roof: 0.5, shell: -0.95, library: 0 } as const;

/** Putaran tiap lapis, dalam radian, saat `explode` = 1. */
const EXPLODE_TWIST = { roof: 0.32, shell: -0.22 } as const;
/** Sisi yang ditunjuk atau dipilih sedikit keluar dari rangkanya. */
const LIFT = 0.06;

const MEETINGS = Array.from({ length: 16 }, (_, index) => index + 1);
const facetName = (n: number) => `facet_${String(n).padStart(2, "0")}`;
const DRAG_TOLERANCE_PX = 6;
const PULSE_INTERVAL_MS = 80;

interface Look {
  color: string;
  emissive: string;
  opacity: number;
  glow: number;
  roughness: number;
}

const NATURAL: Record<"bay" | "roof", Look> = {
  bay: { color: "#dfeaf0", emissive: "#dfeaf0", opacity: 0.12, glow: 0, roughness: 0.06 },
  roof: { color: "#171c23", emissive: "#171c23", opacity: 1, glow: 0, roughness: 0.38 },
};

/** Kaca bawah harus tetap memperlihatkan perpustakaan; panel atap boleh lebih pekat. */
const STATUS_LOOK: Record<FacetStatus, Record<"bay" | "roof", Look>> = {
  LOCKED: {
    bay: { color: "#a9b0b6", emissive: "#e6eaed", opacity: 0.8, glow: 0.3, roughness: 0.85 },
    roof: { color: "#4e545b", emissive: "#9aa1a8", opacity: 0.94, glow: 0.3, roughness: 0.85 },
  },
  ACTIVE: tinted(FACET_STYLE.ACTIVE.color, "#0a58dc"),
  COMPLETED: tinted(FACET_STYLE.COMPLETED.color, "#0c9c75"),
  NEEDS_GUIDANCE: tinted(FACET_STYLE.NEEDS_GUIDANCE.color, "#e07a10"),
};

/** Warna status sebagian besar dipancarkan, supaya sama terbacanya di adegan terang maupun redup. */
function tinted(base: string, emissive: string): Record<"bay" | "roof", Look> {
  const color = `#${new Color(base).multiplyScalar(0.3).getHexString()}`;
  return {
    bay: { color, emissive, opacity: 0.86, glow: 0.66, roughness: 0.2 },
    roof: { color, emissive, opacity: 1, glow: 0.5, roughness: 0.45 },
  };
}

const FOCUS_TINT = new Color("#8fb0ff");
const WHITE = new Color("#ffffff");
const SPARKLE = new Color("#ffd7a1");
/** Sisi yang terlepas tampak seperti pecahan kristal, bukan panel gelap. */
const SHARD = new Color("#a9c6d6");
const OUTWARD = MEETINGS.map(facetOutward);

/** Keadaan yang bergerak pelan, terpisah dari kilau sesaat yang ditambahkan di atasnya. */
interface FacetState {
  glow: number;
  opacity: number;
  lift: number;
  emissive: Color;
}

/** Tepi faset lebih pekat daripada tengahnya: status terbaca, isi gedung tetap terlihat. */
function edgeRamp(center: number): DataTexture {
  return ramp((t) => center + (1 - center) * (1 - t) ** 2);
}

/** Garis tepi saja, untuk faset terpilih. */
const outlineRamp = () => ramp((t) => (t < 0.5 ? 1 : 0));

function ramp(value: (t: number) => number): DataTexture {
  const steps = 32;
  const data = new Uint8Array(steps * 4);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    data.fill(Math.round(255 * value(t)), i * 4, i * 4 + 4);
  }
  const texture = new DataTexture(data, 1, steps);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Pantulan tetap terang walau kacanya hampir bening. */
function keepReflections(shader: WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `diffuseColor.a = min(1.0, diffuseColor.a + 0.8 * max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)));
    #include <opaque_fragment>`,
  );
}

/** Warna titik rangka berisi cahaya perpustakaan yang jatuh padanya, bukan warna logamnya. */
function warmFrame(shader: WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <color_fragment>", "")
    .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= vColor.rgb;");
}

type Compile = (shader: WebGLProgramParametersWithUniforms) => void;

/**
 * Menambah relief dan kekasaran dari tekstur, dibaca dari tiga arah dalam koordinat benda.
 * `film` memberi kilau pelangi tipis, tanpa memakai material fisik yang mahal disusun.
 */
function surfaced(key: string, texture: Texture | undefined, scale: number, strength: number, before: Compile = () => {}, film = 0) {
  if (!texture) return { onBeforeCompile: before };
  const compile: Compile = (shader) => {
    before(shader);
    shader.uniforms.uSurface = { value: texture };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBody;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBody = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vBody; uniform sampler2D uSurface; uniform mat3 normalMatrix;\n${TRIPLANAR}`)
      .replace(
        "#include <roughnessmap_fragment>",
        `vec3 bodyBump;
        vec4 body = triplanar(uSurface, vBody * ${scale.toFixed(2)}, normalize(cross(dFdx(vBody), dFdy(vBody))), bodyBump);
        float roughnessFactor = clamp(roughness * (0.45 + body.a * 0.8), 0.04, 1.0);`,
      )
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\nnormal = normalize(normal + normalMatrix * bodyBump * ${strength.toFixed(2)});`)
      .replace(
        "#include <opaque_fragment>",
        film
          ? `float facing = abs(dot(normal, normalize(vViewPosition)));
        vec3 hue = 0.5 + 0.5 * cos(6.2832 * (facing * 1.7 + body.b * 0.3 + vec3(0.0, 0.33, 0.67)));
        outgoingLight += hue * pow(1.0 - facing, 1.6) * ${film.toFixed(2)};
        #include <opaque_fragment>`
          : "#include <opaque_fragment>",
      );
  };
  return { onBeforeCompile: compile, customProgramCacheKey: () => `permata-${key}` };
}

function FrameMaterial({ surface }: { surface?: Texture }) {
  return (
    <meshStandardMaterial
      color="#131417"
      metalness={surface ? 0.55 : 0.3}
      roughness={surface ? 0.5 : 0.45}
      envMapIntensity={surface ? 0.7 : 0.4}
      emissive="#c9874f"
      emissiveIntensity={0.07}
      vertexColors
      {...surfaced("rangka", surface, 1.7, 0.7, warmFrame)}
    />
  );
}

/**
 * Gedung Permata. Aman dipakai di Canvas mana pun: isi perpustakaan membawa cahayanya sendiri,
 * sedangkan rangka dan kaca memantulkan lingkungan adegan (`PermataLighting` bila belum ada).
 */
export function PermataModel({
  facets,
  selected,
  highlighted,
  onFacetClick,
  onFacetHover,
  explode,
  scatter,
  scatterReach = 0.62,
  boost,
  surfaces,
  quality = "high",
  ...group
}: PermataModelProps) {
  const { nodes } = useGLTF(PERMATA_MODEL_URL, DRACO_PATH);
  const geometryOf = (name: string) => (nodes[name] as Mesh).geometry;

  const invalidate = useThree((state) => state.invalidate);
  const canvas = useThree((state) => state.gl.domElement);
  const reducedMotion = useReducedMotion();
  const [hovered, setHovered] = useState<number | null>(null);

  const homes = MEETINGS.map((n) => nodes[facetName(n)].position);
  const roofLayer = useRef<Group>(null);
  const shellLayer = useRef<Group>(null);
  const libraryLayer = useRef<Group>(null);
  const meshes = useRef<(Mesh | null)[]>([]);

  const ramps = useMemo(() => ({ bay: edgeRamp(0.88), roof: edgeRamp(0.95), natural: edgeRamp(1), rim: edgeRamp(0.72), outline: outlineRamp() }), []);
  useEffect(() => () => Object.values(ramps).forEach((texture) => texture.dispose()), [ramps]);

  /** Tampilan tujuan tiap faset; useFrame menggerakkan material menuju nilai ini. */
  const targets = useMemo(
    () =>
      MEETINGS.map((n) => {
        const kind = n > 8 ? "roof" : "bay";
        const status = facets?.find((facet) => facet.meetingNumber === n)?.status;
        const look = status ? STATUS_LOOK[status][kind] : NATURAL[kind];
        const focus = selected === n ? 1 : highlighted?.includes(n) ? 0.8 : hovered === n ? 0.6 : 0;
        const color = new Color(look.color);
        const emissive = new Color(look.emissive);
        if (!status && focus > 0) {
          color.lerp(FOCUS_TINT, focus * 0.7);
          emissive.copy(FOCUS_TINT);
        } else if (status) {
          emissive.lerp(WHITE, focus * 0.12);
        }
        return {
          color,
          emissive,
          opacity: Math.min(1, look.opacity + focus * (status ? 0 : 0.3)),
          glow: look.glow + focus * (status ? 0.2 : 0.35),
          roughness: look.roughness,
          lift: focus * LIFT,
          pulse: status === "ACTIVE" && !reducedMotion,
        };
      }),
    [facets, selected, highlighted, hovered, reducedMotion],
  );

  useEffect(() => invalidate(), [targets, invalidate]);

  // Denyut faset ACTIVE: sekitar 12 frame per detik, berhenti saat kanvas tidak terlihat.
  const pulsing = targets.some((target) => target.pulse);
  useEffect(() => {
    if (!pulsing) return;
    let onScreen = true;
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
    });
    observer.observe(canvas);
    const timer = window.setInterval(() => {
      if (onScreen && !document.hidden) invalidate();
    }, PULSE_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
    };
  }, [pulsing, canvas, invalidate]);

  useFrame(({ clock }, delta) => {
    const amount = explode?.current ?? 0;
    const loose = scatter?.current ?? 0;
    if (roofLayer.current) {
      roofLayer.current.position.y = EXPLODE_OFFSET.roof * amount;
      roofLayer.current.rotation.y = EXPLODE_TWIST.roof * amount;
    }
    if (shellLayer.current) {
      shellLayer.current.position.y = EXPLODE_OFFSET.shell * amount;
      shellLayer.current.rotation.y = EXPLODE_TWIST.shell * amount;
    }
    if (libraryLayer.current) libraryLayer.current.position.y = EXPLODE_OFFSET.library * amount;

    const step = reducedMotion ? 1 : 1 - Math.exp(-10 * Math.min(delta, 0.05));
    let moving = false;
    targets.forEach((target, index) => {
      const mesh = meshes.current[index];
      if (!mesh) return;
      const material = mesh.material as MeshStandardMaterial;
      const isFirst = mesh.userData.state === undefined;
      const state: FacetState = (mesh.userData.state ??= { glow: 0, opacity: 0, lift: 0, emissive: new Color() });
      const k = isFirst ? 1 : step;
      state.glow = MathUtils.lerp(state.glow, target.glow, k);
      state.opacity = MathUtils.lerp(state.opacity, target.opacity, k);
      state.lift = MathUtils.lerp(state.lift, target.lift, k);
      state.emissive.lerp(target.emissive, k);
      material.color.lerp(target.color, k);
      material.roughness = MathUtils.lerp(material.roughness, target.roughness, k);

      const drift = facetDrift(index + 1, loose);
      const sparkle = Math.min(1, landingFlash(drift) + (boost?.current[index] ?? 0));
      const pulse = target.pulse ? 0.16 * (1 + Math.sin(clock.elapsedTime * 2.4)) : 0;
      material.emissive.copy(state.emissive).lerp(SHARD, drift * 0.85).lerp(SPARKLE, sparkle * 0.7);
      material.emissiveIntensity = state.glow + pulse + sparkle * 0.75 + drift * 0.42;
      material.opacity = Math.min(1, state.opacity + drift * 0.5 + sparkle * 0.35);

      const [x, y, z] = OUTWARD[index];
      const reach = state.lift + drift * scatterReach * (1 + (index % 3) * 0.22);
      const home = homes[index];
      const bob = drift * Math.sin(clock.elapsedTime * 0.8 + index * 1.7) * 0.05;
      mesh.position.set(home.x + x * reach, home.y + y * reach + bob, home.z + z * reach);
      mesh.scale.setScalar(1 - drift * 0.3);
      mesh.rotation.set(drift * (0.5 + (index % 4) * 0.3), drift * (index % 2 ? 0.9 : -0.9), drift * 0.4);

      moving ||=
        Math.abs(state.opacity - target.opacity) > 0.004 ||
        Math.abs(state.glow - target.glow) > 0.004 ||
        Math.abs(state.lift - target.lift) > 0.0005;
    });
    if (moving) invalidate();
  });

  const interactive = Boolean(onFacetClick);
  useEffect(() => {
    if (!interactive || hovered === null) return;
    const previous = canvas.style.cursor;
    canvas.style.setProperty("cursor", "pointer");
    return () => {
      canvas.style.setProperty("cursor", previous);
    };
  }, [interactive, hovered, canvas]);

  function hover(event: ThreeEvent<PointerEvent>, n: number) {
    event.stopPropagation();
    if (event.pointerType === "touch") return;
    setHovered(n);
    onFacetHover?.(n);
  }
  function leave(n: number) {
    setHovered((current) => (current === n ? null : current));
    onFacetHover?.(null);
  }
  function click(event: ThreeEvent<MouseEvent>, n: number) {
    event.stopPropagation();
    if (event.delta <= DRAG_TOLERANCE_PX) onFacetClick?.(n);
  }

  const facetMesh = (n: number) => {
    const node = nodes[facetName(n)] as Mesh;
    const roof = n > 8;
    const status = facets?.find((facet) => facet.meetingNumber === n)?.status;
    const props = {
      transparent: true,
      depthWrite: roof,
      side: DoubleSide,
      forceSinglePass: true,
      metalness: roof ? 0.25 : 0,
      envMapIntensity: roof ? 0.35 : 0.8,
      alphaMap: status ? (roof ? ramps.roof : ramps.bay) : ramps.natural,
      emissiveMap: ramps.rim,
      ...surfaced(roof ? "atap" : "kaca", surfaces?.slate, roof ? 0.8 : 0.5, roof ? 0.45 : 0.08, keepReflections, roof ? 0.025 : 0.12),
    };
    return (
      <mesh
        key={n}
        name={node.name}
        ref={(mesh) => {
          meshes.current[n - 1] = mesh;
        }}
        geometry={node.geometry}
        position={node.position}
        onClick={interactive ? (event) => click(event, n) : undefined}
        onPointerOver={interactive ? (event) => hover(event, n) : undefined}
        onPointerOut={interactive ? () => leave(n) : undefined}
      >
        {quality === "high" && !surfaces ? (
          <meshPhysicalMaterial {...props} clearcoat={roof ? 0.25 : 0.3} clearcoatRoughness={0.08} />
        ) : (
          <meshStandardMaterial {...props} />
        )}
        {selected === n && (
          <mesh geometry={node.geometry} renderOrder={2} raycast={() => null}>
            <meshBasicMaterial
              color={!status || status === "LOCKED" ? FACET_STYLE.ACTIVE.color : "#ffffff"}
              alphaMap={ramps.outline}
              transparent
              depthWrite={false}
              side={DoubleSide}
              forceSinglePass
              toneMapped={false}
              polygonOffset
              polygonOffsetFactor={-2}
              polygonOffsetUnits={-2}
            />
          </mesh>
        )}
      </mesh>
    );
  };

  /** Kaca di antara panel atap menahan klik supaya faset di sisi seberang tidak ikut terpilih. */
  const block = interactive ? (event: ThreeEvent<Event>) => event.stopPropagation() : undefined;

  return (
    <group {...group}>
      <group ref={roofLayer} name="layer_roof">
        <mesh name="frame_roof" geometry={geometryOf("frame_roof")}>
          <FrameMaterial surface={surfaces?.slate} />
        </mesh>
        <mesh name="roof_light" geometry={geometryOf("roof_light")}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
        <mesh name="roof_glass" geometry={geometryOf("roof_glass")} onClick={block} onPointerOver={block}>
          <meshStandardMaterial
            color="#eba97c"
            transparent
            opacity={0.45}
            roughness={0.08}
            side={DoubleSide}
            forceSinglePass
            depthWrite={false}
            onBeforeCompile={keepReflections}
          />
        </mesh>
        {MEETINGS.slice(8).map(facetMesh)}
      </group>

      <group ref={shellLayer} name="layer_shell">
        <mesh name="frame" geometry={geometryOf("frame")}>
          <FrameMaterial surface={surfaces?.slate} />
        </mesh>
        <mesh name="strip_light" geometry={geometryOf("strip_light")}>
          <meshBasicMaterial color="#fff0dc" toneMapped={false} />
        </mesh>
        <mesh name="plinth" geometry={geometryOf("plinth")}>
          <meshStandardMaterial color={surfaces ? "#3a312b" : "#1f1916"} metalness={surfaces ? 0 : 0.2} roughness={surfaces ? 0.85 : 0.6} {...surfaced("alas", surfaces?.rock, 1.3, 1.6)} />
        </mesh>
        {MEETINGS.slice(0, 8).map(facetMesh)}
      </group>

      <group ref={libraryLayer} name="layer_library">
        <mesh name="interior" geometry={geometryOf("interior")}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
        <mesh name="books" geometry={geometryOf("books")}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
        <mesh name="lamps" geometry={geometryOf("lamps")}>
          <meshBasicMaterial color="#fffaf2" toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
