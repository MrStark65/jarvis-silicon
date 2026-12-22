"use client";

import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { ExtrudeGeometry, DoubleSide, Path, Plane, Shape, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Bounds, LayoutShape, Point, StackLayer } from "@/lib/layout";
import { SceneErrorBoundary } from "@/components/chip3d/SceneErrorBoundary";

export type SceneLayer = {
  key: string;
  stack: StackLayer;
  color: string;
  shapes: LayoutShape[];
};

function polygonMesh(shape: LayoutShape, center: Point, planarScale: number, depth: number) {
  const transform = ([x, y]: Point): Point => [
    (x - center[0]) * planarScale, (y - center[1]) * planarScale,
  ];
  const polygon = new Shape();
  polygon.moveTo(...transform(shape.hull[0]));
  shape.hull.slice(1).forEach(point => polygon.lineTo(...transform(point)));
  polygon.closePath();
  shape.holes.forEach(ring => {
    const hole = new Path();
    hole.moveTo(...transform(ring[0]));
    ring.slice(1).forEach(point => hole.lineTo(...transform(point)));
    hole.closePath();
    polygon.holes.push(hole);
  });
  return new ExtrudeGeometry(polygon, { depth, bevelEnabled: false, steps: 1 });
}

function LayerMesh({ layer, baseZ, center, planarScale, verticalScale, clipping, selected, onSelect }: {
  layer: SceneLayer;
  baseZ: number;
  center: Point;
  planarScale: number;
  verticalScale: number;
  clipping: Plane[];
  selected: number | null;
  onSelect: (id: number) => void;
}) {
  const depth = layer.stack.thicknessUm * verticalScale;
  const { geometry, ends } = useMemo(() => {
    const items = [];
    const ends: number[] = [];
    let faceCount = 0;
    for (const polygon of layer.shapes) {
      const mesh = polygonMesh(polygon, center, planarScale, depth);
      items.push(mesh);
      faceCount += mesh.getAttribute("position").count / 3;
      ends.push(faceCount);
    }
    const geometry = mergeGeometries(items);
    items.forEach(item => item.dispose());
    return { geometry, ends };
  }, [layer.shapes, center, planarScale, depth]);
  const highlight = useMemo(() => {
    const shape = layer.shapes.find(item => item.id === selected);
    return shape ? polygonMesh(shape, center, planarScale, depth) : null;
  }, [layer.shapes, selected, center, planarScale, depth]);

  useEffect(() => () => geometry?.dispose(), [geometry]);
  useEffect(() => () => highlight?.dispose(), [highlight]);

  if (!geometry) return null;
  return (
    <group position={[0, 0, baseZ]}>
      <mesh
        geometry={geometry}
        onClick={event => {
          if (event.faceIndex == null || event.delta > 5) return;
          if (clipping.some(plane => plane.distanceToPoint(event.point) < 0)) return;
          event.stopPropagation();
          const face = event.faceIndex;
          const index = ends.findIndex(end => face < end);
          if (index >= 0) onSelect(layer.shapes[index].id);
        }}
      >
        <meshStandardMaterial color={layer.color} metalness={0.25} roughness={0.55} side={DoubleSide} clippingPlanes={clipping} />
      </mesh>
      {highlight && (
        <mesh geometry={highlight} raycast={() => null}>
          <meshBasicMaterial color="#ffffff" polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-4} clippingPlanes={clipping} wireframe />
        </mesh>
      )}
    </group>
  );
}

export default function StackScene({ layers, center, dbuUm, bounds, exaggeration, selected, onSelect }: {
  layers: SceneLayer[];
  center: Point;
  dbuUm: number;
  bounds: Bounds;
  exaggeration: number;
  selected: number | null;
  onSelect: (id: number) => void;
}) {
  const minZ = Math.min(...layers.map(layer => layer.stack.zUm));
  const maxZ = Math.max(...layers.map(layer => layer.stack.zUm + layer.stack.thicknessUm));
  const verticalSpan = (maxZ - minZ) * exaggeration / dbuUm;
  const [left, bottom, right, top] = bounds;
  const sceneSpan = Math.max(right - left, top - bottom, verticalSpan, 1);
  const [cx, cy] = center;
  const clipping = useMemo(() => [
    new Plane(new Vector3(1, 0, 0), (cx - left) / sceneSpan),
    new Plane(new Vector3(-1, 0, 0), (right - cx) / sceneSpan),
    new Plane(new Vector3(0, 1, 0), (cy - bottom) / sceneSpan),
    new Plane(new Vector3(0, -1, 0), (top - cy) / sceneSpan),
  ], [bottom, cx, cy, left, right, sceneSpan, top]);
  const verticalScale = exaggeration / (dbuUm * sceneSpan);
  return (
    <SceneErrorBoundary>
      <Canvas
        orthographic
        camera={{ position: [1.65, -2.1, 1.65], up: [0, 0, 1], zoom: 280, near: 0.001, far: 50 }}
        dpr={[1, 1.5]}
        onCreated={({ gl }) => { gl.localClippingEnabled = true; }}
        frameloop="demand"
        fallback={<p className="p-6 text-sm text-zinc-300">WebGL is unavailable. Switch to Top or Section.</p>}
      >
        <ambientLight intensity={1.7} />
        <directionalLight position={[1, -2, 3]} intensity={2.0} />
        <directionalLight position={[-2, 1, 1]} intensity={0.6} />
        {layers.map(layer => (
          <LayerMesh
            key={layer.key}
            layer={layer}
            baseZ={(layer.stack.zUm - (minZ + maxZ) / 2) * verticalScale}
            center={center}
            planarScale={1 / sceneSpan}
            verticalScale={verticalScale}
            clipping={clipping}
            selected={selected}
            onSelect={onSelect}
          />
        ))}
        <OrbitControls makeDefault enableDamping={false} minZoom={30} maxZoom={5000} />
      </Canvas>
    </SceneErrorBoundary>
  );
}
