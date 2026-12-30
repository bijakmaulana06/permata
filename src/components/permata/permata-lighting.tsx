"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { memo, useEffect } from "react";

/**
 * Studio terang tanpa berkas HDR: pantulan kaca dan logam dibuat dari beberapa bidang cahaya.
 * `memo` penting: setiap render ulang membuat `Environment` menggambar pantulannya lagi.
 */
export const PermataLighting = memo(function PermataLighting() {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => invalidate(), [invalidate]);
  return (
    <>
      <hemisphereLight args={["#ffffff", "#d9c7b2", 1.1]} />
      <directionalLight position={[3, 4, 3]} intensity={1.6} />
      <Environment frames={1} resolution={128}>
        <color attach="background" args={["#cfd6dc"]} />
        <Lightformer form="rect" intensity={3} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
        <Lightformer form="rect" intensity={2.4} position={[-5, 1.5, 2]} rotation-y={Math.PI / 2} scale={[4, 5, 1]} />
        <Lightformer form="rect" intensity={1.4} position={[5, 1, -1]} rotation-y={-Math.PI / 2} scale={[2, 6, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#e8c9a6" position={[0, -4, 0]} rotation-x={-Math.PI / 2} scale={[10, 10, 1]} />
      </Environment>
    </>
  );
});
