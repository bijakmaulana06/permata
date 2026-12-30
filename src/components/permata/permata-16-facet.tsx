"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from "react";
import { MathUtils, Vector3, type Group, type PerspectiveCamera } from "three";
import { sweepAt } from "./facet-motion";
import { FacetSparks } from "./facet-spark";
import { facetAngle, facetLabelPoint } from "./geometry";
import { Permata16SvgFallback } from "./permata-16-svg";
import { PermataLighting } from "./permata-lighting";
import { PermataModel, preloadPermata } from "./permata-model";
import { FACET_STYLE, type PermataViewProps } from "./types";
import { useReducedMotion } from "./use-reduced-motion";

if (typeof window !== "undefined") preloadPermata();

/** Putaran gedung; ditulis oleh gerak jari, dibaca tiap frame. */
interface Spin {
  current: number;
  target: number;
  velocity: number;
  dragging: boolean;
}

const FULL_TURN = Math.PI * 2;
/** Selisih putaran terpendek menuju faset supaya geraknya tidak memutar jauh. */
const nearestTurn = (from: number, to: number) =>
  from + MathUtils.euclideanModulo(to - from + Math.PI, FULL_TURN) - Math.PI;

function supportsWebGL(): boolean {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Jarak kamera menyesuaikan kotak kanvas supaya gedung selalu utuh. */
function FitCamera() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    const halfFov = Math.tan(MathUtils.degToRad(camera.fov) / 2);
    const distance = Math.max(0.74 / halfFov, 1.08 / (halfFov * (size.width / size.height))) + 0.5;
    camera.position.set(0, distance * 0.07, distance);
    camera.lookAt(0, -0.13, 0);
    invalidate();
  }, [camera, size, invalidate]);
  return null;
}

const INTRO_SECONDS = 1.5;
/** Jeda sampai kilau dan percikan mulai, supaya tidak bertabrakan dengan sisi yang mendarat. */
const CELEBRATE_AT = 1.3;
const SWEEP_SPEED = 13;

interface Motion {
  scatter: RefObject<number>;
  boost: RefObject<Float32Array>;
}

/** Menjalankan pembukaan: sisi mendarat berurutan, lalu satu kilau mengelilingi sisi yang sudah menyala. */
function Opening({ scatterRef, boostRef, lit, celebrate, isShort }: { scatterRef: Motion["scatter"]; boostRef: Motion["boost"]; lit: ReadonlySet<number>; celebrate: readonly number[]; isShort: boolean }) {
  const time = useRef(0);
  const start = isShort ? 0 : INTRO_SECONDS * 0.8;
  const end = Math.max(start + 20 / SWEEP_SPEED, celebrate.length > 0 ? CELEBRATE_AT + 2 : 0);
  useFrame(({ invalidate }, delta) => {
    if (time.current > end) return;
    time.current += Math.min(delta, 0.05);
    const t = time.current;
    scatterRef.current = isShort ? 0 : 0.92 * (1 - Math.min(1, t / INTRO_SECONDS)) ** 1.6;
    const position = (t - start) * SWEEP_SPEED - 2;
    for (let i = 0; i < 16; i += 1) {
      const glint = t > start && lit.has(i + 1) ? sweepAt(i + 1, position) * 0.7 : 0;
      const age = t - CELEBRATE_AT;
      const burst = celebrate.includes(i + 1) && age > 0 ? Math.exp(-age * 2) : 0;
      boostRef.current[i] = t > end ? 0 : Math.max(glint, burst);
    }
    invalidate();
  }, -1);
  return null;
}

interface RigProps {
  spinRef: RefObject<Spin>;
  labelled: number | null;
  labelRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

/** Memutar gedung dan menempatkan label HTML di atas faset yang ditunjuk. */
function Rig({ spinRef, labelled, labelRef, children }: RigProps) {
  const group = useRef<Group>(null);
  const point = useRef(new Vector3());

  useFrame(({ camera, size, invalidate }, delta) => {
    const state = spinRef.current;
    const step = Math.min(delta, 0.05);
    if (!state.dragging && Math.abs(state.velocity) > 0.02) {
      state.target += state.velocity * step;
      state.velocity *= Math.exp(-4 * step);
    }
    state.current = MathUtils.damp(state.current, state.target, 12, step);
    if (group.current) group.current.rotation.y = state.current;
    if (Math.abs(state.target - state.current) > 0.0005 || (!state.dragging && Math.abs(state.velocity) > 0.02)) invalidate();

    const element = labelRef.current;
    if (!element || labelled === null || !group.current) return;
    group.current.updateMatrixWorld();
    const [x, y, z] = facetLabelPoint(labelled);
    point.current.set(x, y, z).applyMatrix4(group.current.matrixWorld).project(camera);
    const halfWidth = element.offsetWidth / 2 + 8;
    const left = MathUtils.clamp(((point.current.x + 1) / 2) * size.width, halfWidth, Math.max(halfWidth, size.width - halfWidth));
    const top = ((1 - point.current.y) / 2) * size.height;
    const free = labelled > 8 ? top - element.offsetHeight - 10 : top + 8;
    const above = MathUtils.clamp(free, 4, Math.max(4, size.height - element.offsetHeight - 4));
    element.style.transform = `translate(${Math.round(left - element.offsetWidth / 2)}px, ${Math.round(above)}px)`;
    element.style.visibility = "visible";
  });

  return <group ref={group}>{children}</group>;
}

/**
 * Kanvas interaktif untuk ruang mahasiswa. Impor lewat `next/dynamic` dengan `ssr: false`.
 * Tinggi ditentukan pemanggil lewat `className`; paling rendah 288 px.
 */
export function Permata16Facet({ className = "", ...props }: PermataViewProps) {
  const [failed, setFailed] = useState(() => typeof document !== "undefined" && !supportsWebGL());
  if (failed) return <Permata16SvgFallback className={className} {...props} />;
  return <Scene className={className} onFail={() => setFailed(true)} {...props} />;
}

function Scene({ facets, selected = null, onFacetClick, celebrate = [], hasIntro = false, hasQuietLabel = false, className, onFail }: PermataViewProps & { onFail: () => void }) {
  const reducedMotion = useReducedMotion();
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const scatter = useRef(hasIntro && !reducedMotion ? 0.92 : 0);
  const boost = useRef(new Float32Array(16));
  const lit = useMemo(() => new Set(facets.filter(({ status }) => status === "COMPLETED" || status === "NEEDS_GUIDANCE").map((facet) => facet.meetingNumber)), [facets]);
  const label = useRef<HTMLDivElement>(null);
  const wake = useRef<() => void>(() => {});
  const spin = useRef<Spin>({ current: 0, target: 0, velocity: 0, dragging: false });
  const pointer = useRef<{ id: number; x: number; time: number; moved: boolean } | null>(null);

  // Bangunan menghadapkan sisi yang baru menyala lebih dulu, lalu kembali ke pertemuan yang berjalan.
  const [spotlight, setSpotlight] = useState<number | null>(celebrate[0] ?? null);
  useEffect(() => {
    if (spotlight === null) return;
    const timer = window.setTimeout(() => setSpotlight(null), 3400);
    return () => window.clearTimeout(timer);
  }, [spotlight]);

  const labelled = hovered ?? focused ?? spotlight ?? (hasQuietLabel ? null : selected);
  const shown = facets.find((facet) => facet.meetingNumber === labelled);
  const facing = focused ?? spotlight ?? selected ?? facets.find((facet) => facet.status === "ACTIVE")?.meetingNumber ?? null;

  useEffect(() => {
    if (facing === null) return;
    const state = spin.current;
    state.velocity = 0;
    state.target = nearestTurn(state.current, -facetAngle(facing));
    if (reducedMotion) state.current = state.target;
    wake.current();
  }, [facing, reducedMotion]);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    pointer.current = { id: event.pointerId, x: event.clientX, time: event.timeStamp, moved: false };
    spin.current.velocity = 0;
  }
  function drag(event: PointerEvent<HTMLDivElement>) {
    const start = pointer.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (!start.moved && Math.abs(dx) < 6) return;
    if (!start.moved) {
      start.moved = true;
      spin.current.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const turn = (dx / event.currentTarget.clientWidth) * 3.6;
    const seconds = Math.max(0.008, (event.timeStamp - start.time) / 1000);
    spin.current.target += turn;
    spin.current.velocity = reducedMotion ? 0 : MathUtils.clamp(turn / seconds, -5, 5);
    start.x = event.clientX;
    start.time = event.timeStamp;
    wake.current();
  }
  function endDrag(event: PointerEvent<HTMLDivElement>) {
    // Jari yang berhenti dulu sebelum diangkat tidak melempar gedung.
    if (pointer.current && event.timeStamp - pointer.current.time > 90) spin.current.velocity = 0;
    pointer.current = null;
    spin.current.dragging = false;
    wake.current();
  }

  return (
    <div className={`relative min-h-72 w-full has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-sapphire ${className}`}>
      <div
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
        style={{ touchAction: "pan-y" }}
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        aria-hidden="true"
      >
        <SceneBoundary onError={onFail}>
          <Canvas
            frameloop="demand"
            dpr={[1, 1.5]}
            camera={{ position: [0, 0.8, 4.6], fov: 26, near: 0.1, far: 30 }}
            gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
            style={{ touchAction: "pan-y" }}
            onCreated={({ gl, invalidate }) => {
              wake.current = () => invalidate();
              gl.domElement.addEventListener("webglcontextlost", () => {
                if (gl.domElement.isConnected) onFail();
              });
            }}
          >
            <FitCamera />
            <Suspense fallback={null}>
              <PermataLighting />
              {!reducedMotion && <Opening scatterRef={scatter} boostRef={boost} lit={lit} celebrate={celebrate} isShort={!hasIntro} />}
              <Rig spinRef={spin} labelled={shown ? labelled : null} labelRef={label}>
                <PermataModel
                  facets={facets}
                  selected={selected}
                  highlighted={focused === null ? undefined : [focused]}
                  onFacetClick={(n) => onFacetClick?.(n)}
                  onFacetHover={setHovered}
                  scatter={scatter}
                  scatterReach={0.24}
                  boost={boost}
                  quality="low"
                />
                {!reducedMotion && celebrate.length > 0 && <FacetSparks meetings={celebrate} delay={CELEBRATE_AT} />}
              </Rig>
            </Suspense>
          </Canvas>
        </SceneBoundary>
      </div>

      {shown && (
        <div
          key={shown.meetingNumber}
          ref={label}
          aria-hidden="true"
          className="pointer-events-none invisible absolute top-0 left-0 max-w-64 rounded-md bg-ink px-3 py-2 text-sm text-white"
        >
          <span className="block font-semibold">
            Pertemuan {shown.meetingNumber}: {shown.title}
          </span>
          <span className="block">{FACET_STYLE[shown.status].label}</span>
        </div>
      )}

      <ul className="sr-only" aria-label="Daftar 16 pertemuan pada permata">
        {facets.map((facet) => (
          <li key={facet.meetingNumber}>
            <button
              type="button"
              aria-pressed={selected === facet.meetingNumber}
              onFocus={() => setFocused(facet.meetingNumber)}
              onBlur={() => setFocused(null)}
              onClick={() => onFacetClick?.(facet.meetingNumber)}
            >
              Pertemuan {facet.meetingNumber}: {facet.title}. {FACET_STYLE[facet.status].label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
