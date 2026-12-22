"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  Environment,
  ContactShadows,
  Html,
  RoundedBox,
  Text,
  MeshReflectorMaterial,
  Instances,
  Instance,
  TransformControls,
  Grid,
} from "@react-three/drei";
import { EffectComposer, Bloom, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import {
  BLOCK_COLORS,
  blockToDieMm,
  type EditableBlock,
  type PackageDimensions,
} from "./constants";
import {
  createBrushedMetalNormalMap,
  createBrushedMetalRoughnessMap,
  createSiliconCircuitMap,
  createSiliconNormalMap,
  createPcbMaps,
  createGoldMap,
  createSolderRoughness,
} from "./textures";
import { LAYER_STACK, explodeOffset } from "./layerStack";

export interface LayerVisibility {
  pcb: boolean;
  bga: boolean;
  substrate: boolean;
  die: boolean;
  bumps: boolean;
  mold: boolean;
  ihs: boolean;
  passives: boolean;
  wires: boolean;
}

const MM = 0.1;

function layerOrder(key: keyof LayerVisibility) {
  return LAYER_STACK.find((l) => l.key === key)?.order ?? 0;
}

/** Animated wrapper — layers assemble bottom-up with explode spacing */
function AssemblyLayer({
  layerKey,
  assemblyStep,
  explodeFactor,
  children,
}: {
  layerKey: keyof LayerVisibility;
  assemblyStep: number;
  explodeFactor: number;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  const order = layerOrder(layerKey);
  const active = order <= assemblyStep;

  useFrame((_, dt) => {
    if (!ref.current) return;
    const targetY = active ? explodeOffset(order, explodeFactor) : -0.25 - order * 0.02;
    ref.current.position.y = THREE.MathUtils.lerp(ref.current.position.y, targetY, dt * 5);
    const targetScale = active ? 1 : 0.02;
    const s = THREE.MathUtils.lerp(ref.current.scale.x, targetScale, dt * 6);
    ref.current.scale.setScalar(Math.max(0.02, s));
  });

  return <group ref={ref}>{children}</group>;
}

function useProceduralTextures() {
  return useMemo(
    () => ({
      brushedNormal: createBrushedMetalNormalMap(),
      brushedRough: createBrushedMetalRoughnessMap(),
      siliconCircuit: createSiliconCircuitMap(),
      siliconNormal: createSiliconNormalMap(),
      pcb: createPcbMaps(),
      gold: createGoldMap(),
      solderRough: createSolderRoughness(),
    }),
    []
  );
}

/** Brushed nickel IHS — fully procedural (no external CDN) */
function useIHSMaterial(procedural: ReturnType<typeof useProceduralTextures>) {
  return useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0.78, 0.79, 0.82),
        metalness: 1,
        roughness: 0.16,
        normalMap: procedural.brushedNormal,
        roughnessMap: procedural.brushedRough,
        envMapIntensity: 2.5,
        clearcoat: 0.65,
        clearcoatRoughness: 0.06,
        anisotropy: 0.85,
      }),
    [procedural.brushedNormal, procedural.brushedRough]
  );
}

function BondWireCurve({
  start,
  end,
  visible,
}: {
  start: THREE.Vector3;
  end: THREE.Vector3;
  visible: boolean;
}) {
  const curve = useMemo(() => {
    const mid = start.clone().lerp(end, 0.5);
    mid.y += 0.045;
    return new THREE.CatmullRomCurve3([start, mid, end]);
  }, [start, end]);

  if (!visible) return null;

  return (
    <mesh castShadow>
      <tubeGeometry args={[curve, 32, 0.0007, 8, false]} />
      <meshPhysicalMaterial color="#f5d060" metalness={1} roughness={0.04} envMapIntensity={3} />
    </mesh>
  );
}

function DieRegion({
  block,
  dieSideMm,
  allBlocks,
  selected,
  yBase,
  dieThicknessMm,
  circuitTex,
  circuitNormal,
  editMode,
  onSelect,
  onDrag,
  onDragStart,
  onDragEnd,
}: {
  block: EditableBlock;
  dieSideMm: number;
  allBlocks: EditableBlock[];
  selected: boolean;
  yBase: number;
  dieThicknessMm: number;
  circuitTex: THREE.Texture;
  circuitNormal: THREE.Texture;
  editMode: boolean;
  onSelect?: (id: string) => void;
  onDrag?: (id: string, xMm: number, zMm: number) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}) {
  const s = MM;
  const pos = blockToDieMm(block, dieSideMm, allBlocks);
  const colors = BLOCK_COLORS[block.type] || BLOCK_COLORS.default;
  const h = dieThicknessMm * s * 0.12;
  const w = pos.wMm * s;
  const d = pos.dMm * s;
  const groupRef = useRef<THREE.Object3D>(null!);

  return (
    <>
      <group
        ref={groupRef}
        position={[pos.xMm * s, yBase + h / 2 + 0.0005, pos.zMm * s]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect?.(block.id);
        }}
      >
        <mesh castShadow receiveShadow>
          <boxGeometry args={[w, h, d]} />
          <meshPhysicalMaterial
            color={colors.base}
            metalness={0}
            roughness={0.22}
            map={circuitTex}
            normalMap={circuitNormal}
            normalScale={new THREE.Vector2(0.15, 0.15)}
            emissive={selected ? new THREE.Color(colors.emissive) : new THREE.Color(0x000000)}
            emissiveIntensity={selected ? 0.2 : 0}
            envMapIntensity={0.3}
          />
        </mesh>
        <mesh position={[0, h / 2 + 0.0003, 0]}>
          <boxGeometry args={[w * 0.96, 0.0004, d * 0.96]} />
          <meshPhysicalMaterial color="#c9a227" metalness={1} roughness={0.08} envMapIntensity={2} />
        </mesh>
        {selected && (
          <Html position={[0, h + 0.02, 0]} center distanceFactor={6} style={{ pointerEvents: "none" }}>
            <div className="text-[9px] text-amber-200 bg-black/90 px-2 py-1 rounded border border-amber-500/40 whitespace-nowrap font-medium font-mono">
              {block.label.split("(")[0].trim()}
            </div>
          </Html>
        )}
      </group>
      {selected && editMode && (
        <TransformControls
          object={groupRef}
          mode="translate"
          showY={false}
          size={0.5}
          onMouseDown={() => onDragStart?.()}
          onMouseUp={() => {
            if (groupRef.current) {
              onDrag?.(block.id, groupRef.current.position.x / s, groupRef.current.position.z / s);
            }
            onDragEnd?.();
          }}
        />
      )}
    </>
  );
}

function PhotorealPackage({
  dims,
  chipName,
  blocks,
  layers,
  selectedId,
  editMode,
  assemblyStep,
  explodeFactor,
  onSelectBlock,
  onBlockDrag,
  onDragStart,
  onDragEnd,
}: {
  dims: PackageDimensions;
  chipName: string;
  blocks: EditableBlock[];
  layers: LayerVisibility;
  selectedId: string | null;
  editMode: boolean;
  assemblyStep: number;
  explodeFactor: number;
  onSelectBlock?: (id: string) => void;
  onBlockDrag?: (id: string, xMm: number, zMm: number) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}) {
  const s = MM;
  const tex = useProceduralTextures();
  const ihsMat = useIHSMaterial(tex);

  const yPcb = 0;
  const yBga = dims.pcbThicknessMm * s;
  const ySub = yBga + dims.bgaBallDiameterMm * s;
  const yDie = ySub + dims.substrateThicknessMm * s;
  const yMold = yDie + dims.dieThicknessMm * s;
  const yTim = yMold + 0.55 * s * 10;
  const yIhs = yTim + dims.ihsThicknessMm * s * 0.05;

  const pcbSide = dims.pcbSideMm * s;
  const pkgSide = dims.packageSideMm * s;
  const dieSide = dims.dieSideMm * s;
  const ihsSide = dims.ihsSideMm * s;

  // BGA instance positions
  const bgaPositions = useMemo(() => {
    const pitch = dims.bgaPitchMm * s;
    const count = Math.min(14, Math.floor(pcbSide / pitch) - 2);
    const pts: [number, number, number][] = [];
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if ((r === 0 || r === count - 1 || c === 0 || c === count - 1) && (r + c) % 3 !== 0) continue;
        pts.push([
          -pcbSide / 2 + pitch + c * pitch,
          yBga + dims.bgaBallDiameterMm * s * 0.45,
          -pcbSide / 2 + pitch + r * pitch,
        ]);
      }
    }
    return pts;
  }, [dims, pcbSide, s, yBga]);

  const solderMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#c8c8cc",
        metalness: 0.95,
        roughness: 0.18,
        roughnessMap: tex.solderRough,
        clearcoat: 0.4,
        envMapIntensity: 2.5,
      }),
    [tex.solderRough]
  );

  const pcbMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: tex.pcb.map,
        normalMap: tex.pcb.normalMap,
        roughnessMap: tex.pcb.roughnessMap,
        metalness: 0,
        roughness: 0.85,
        envMapIntensity: 0.4,
      }),
    [tex.pcb]
  );

  const wirePairs = useMemo(() => {
    const pairs: { start: THREE.Vector3; end: THREE.Vector3 }[] = [];
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const r = dieSide * 0.42;
      pairs.push({
        start: new THREE.Vector3(Math.cos(angle) * r, yDie + dims.dieThicknessMm * s + 0.002, Math.sin(angle) * r),
        end: new THREE.Vector3(Math.cos(angle) * pkgSide * 0.38, yDie + 0.015, Math.sin(angle) * pkgSide * 0.38),
      });
    }
    return pairs;
  }, [dieSide, pkgSide, yDie, dims.dieThicknessMm, s]);

  return (
    <group>
      {/* PCB */}
      {layers.pcb && (
        <AssemblyLayer layerKey="pcb" assemblyStep={assemblyStep} explodeFactor={explodeFactor}>
        <group position={[0, dims.pcbThicknessMm * s * 0.5, 0]}>
          <RoundedBox
            args={[pcbSide, dims.pcbThicknessMm * s, pcbSide]}
            radius={0.012}
            smoothness={8}
            castShadow
            receiveShadow
            material={pcbMat}
          />
          {/* ENIG edge fingers */}
          {[-1, 1].map((sign) => (
            <mesh key={sign} position={[sign * pcbSide * 0.48, dims.pcbThicknessMm * s * 0.5 + 0.001, 0]}>
              <boxGeometry args={[0.008, 0.001, pcbSide * 0.6]} />
              <meshPhysicalMaterial color="#d4af37" metalness={1} roughness={0.06} envMapIntensity={3} />
            </mesh>
          ))}
        </group>
        </AssemblyLayer>
      )}

      {/* BGA solder balls — instanced */}
      {layers.bga && (
        <AssemblyLayer layerKey="bga" assemblyStep={assemblyStep} explodeFactor={explodeFactor}>
        <Instances limit={bgaPositions.length} castShadow receiveShadow material={solderMat}>
          <sphereGeometry args={[dims.bgaBallDiameterMm * s * 0.48, 16, 16]} />
          {bgaPositions.map((p, i) => (
            <Instance key={i} position={p} scale={[1, 0.85, 1]} />
          ))}
        </Instances>
        </AssemblyLayer>
      )}

      {/* Passives — MLCC caps + resistors */}
      {layers.passives && (
        <AssemblyLayer layerKey="passives" assemblyStep={assemblyStep} explodeFactor={explodeFactor}>
        {[
          { x: -0.38, z: -0.38, cap: true },
          { x: 0.38, z: -0.38, cap: true },
          { x: -0.38, z: 0.38, cap: false },
          { x: 0.38, z: 0.38, cap: false },
        ].map((p, i) => (
          <group key={i} position={[p.x * pcbSide, yBga + 0.012, p.z * pcbSide]}>
            <mesh castShadow>
              <boxGeometry args={[0.05, 0.022, 0.025]} />
              <meshStandardMaterial
                color={p.cap ? "#1a2744" : "#3d2b1f"}
                metalness={p.cap ? 0.7 : 0.2}
                roughness={0.35}
              />
            </mesh>
            {/* Termination pads */}
            {[-1, 1].map((sign) => (
              <mesh key={sign} position={[sign * 0.028, 0, 0]}>
                <boxGeometry args={[0.008, 0.024, 0.027]} />
                <meshPhysicalMaterial color="#c0c0c0" metalness={1} roughness={0.15} />
              </mesh>
            ))}
          </group>
        ))}
        </AssemblyLayer>
      )}

      {/* Organic substrate */}
      {layers.substrate && (
        <AssemblyLayer layerKey="substrate" assemblyStep={assemblyStep} explodeFactor={explodeFactor}>
        <RoundedBox
          args={[pkgSide, dims.substrateThicknessMm * s, pkgSide]}
          radius={0.008}
          smoothness={6}
          position={[0, ySub + dims.substrateThicknessMm * s * 0.5, 0]}
          castShadow
        >
          <meshStandardMaterial color="#3d2817" roughness={0.72} metalness={0.05} />
        </RoundedBox>
        </AssemblyLayer>
      )}

      {/* Microbumps */}
      {layers.bumps && (
        <AssemblyLayer layerKey="bumps" assemblyStep={assemblyStep} explodeFactor={explodeFactor}>
        <group position={[0, yDie - 0.001, 0]}>
          {Array.from({ length: 6 }, (_, r) =>
            Array.from({ length: 6 }, (_, c) => {
              const pitch = dims.bumpPitchMm * s * 10;
              return (
                <mesh
                  key={`${r}-${c}`}
                  position={[-dieSide / 2 + pitch + c * pitch, 0, -dieSide / 2 + pitch + r * pitch]}
                >
                  <cylinderGeometry args={[pitch * 0.18, pitch * 0.22, 0.006, 10]} />
                  <meshPhysicalMaterial map={tex.gold} metalness={1} roughness={0.06} envMapIntensity={3} />
                </mesh>
              );
            })
          )}
        </group>
        </AssemblyLayer>
      )}

      {/* Silicon die */}
      {layers.die && (
        <AssemblyLayer layerKey="die" assemblyStep={assemblyStep} explodeFactor={explodeFactor}>
        <group position={[0, yDie, 0]}>
          <RoundedBox
            args={[dieSide, dims.dieThicknessMm * s, dieSide]}
            radius={0.003}
            smoothness={8}
            position={[0, dims.dieThicknessMm * s * 0.5, 0]}
            castShadow
            receiveShadow
          >
            <meshPhysicalMaterial
              color="#0c0a14"
              metalness={0}
              roughness={0.15}
              map={tex.siliconCircuit}
              normalMap={tex.siliconNormal}
              normalScale={new THREE.Vector2(0.2, 0.2)}
              clearcoat={0.8}
              clearcoatRoughness={0.1}
              iridescence={0.25}
              iridescenceIOR={1.45}
              envMapIntensity={0.5}
            />
          </RoundedBox>
          {blocks.map((block) => (
            <DieRegion
              key={block.id}
              block={block}
              dieSideMm={dims.dieSideMm}
              allBlocks={blocks}
              selected={selectedId === block.id}
              yBase={dims.dieThicknessMm * s}
              dieThicknessMm={dims.dieThicknessMm}
              circuitTex={tex.siliconCircuit}
              circuitNormal={tex.siliconNormal}
              editMode={editMode}
              onSelect={onSelectBlock}
              onDrag={onBlockDrag}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
            />
          ))}
        </group>
        </AssemblyLayer>
      )}

      {/* Bond wires */}
      {layers.wires && (
        <AssemblyLayer layerKey="wires" assemblyStep={assemblyStep} explodeFactor={explodeFactor}>
      {wirePairs.map((w, i) => (
        <BondWireCurve key={i} start={w.start} end={w.end} visible />
      ))}
        </AssemblyLayer>
      )}

      {/* Mold compound — dark epoxy */}
      {layers.mold && (
        <AssemblyLayer layerKey="mold" assemblyStep={assemblyStep} explodeFactor={explodeFactor}>
        <mesh position={[0, yMold + 0.28 * s * 10, 0]}>
          <boxGeometry args={[pkgSide * 0.76, 0.55 * s * 10, pkgSide * 0.76]} />
          <meshPhysicalMaterial
            color="#141210"
            metalness={0}
            roughness={0.82}
            transparent
            opacity={0.92}
            transmission={0.08}
            thickness={0.3}
          />
        </mesh>
        </AssemblyLayer>
      )}

      {/* TIM + IHS */}
      {layers.ihs && (
        <AssemblyLayer layerKey="ihs" assemblyStep={assemblyStep} explodeFactor={explodeFactor}>
        <mesh position={[0, yTim, 0]}>
          <boxGeometry args={[ihsSide * 0.88, 0.04 * s * 10, ihsSide * 0.88]} />
          <meshStandardMaterial color="#2a2a2e" roughness={0.9} metalness={0} />
        </mesh>
        <group position={[0, yIhs + dims.ihsThicknessMm * s * 0.5, 0]}>
          <RoundedBox
            args={[ihsSide, dims.ihsThicknessMm * s, ihsSide]}
            radius={0.018}
            smoothness={12}
            castShadow
            receiveShadow
            material={ihsMat}
          />
          {/* Chamfer highlight edge */}
          <mesh position={[0, dims.ihsThicknessMm * s * 0.5 + 0.0005, 0]}>
            <boxGeometry args={[ihsSide * 1.002, 0.001, ihsSide * 1.002]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.04} />
          </mesh>
          <Text
            position={[0, dims.ihsThicknessMm * s * 0.5 + 0.001, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            fontSize={ihsSide * 0.055}
            color="#3a3a40"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.08}
          >
            {chipName.toUpperCase()}
          </Text>
          <Text
            position={[0, dims.ihsThicknessMm * s * 0.5 + 0.001, ihsSide * 0.1]}
            rotation={[-Math.PI / 2, 0, 0]}
            fontSize={ihsSide * 0.022}
            color="#2a2a30"
            anchorX="center"
          >
            {dims.processNm}nm · JARVIS SILICON
          </Text>
        </group>
        </AssemblyLayer>
      )}
    </group>
  );
}

export function PhotorealPackageScene({
  blocks,
  dims,
  chipName,
  layers,
  selectedId,
  editMode,
  assemblyStep = 8,
  explodeFactor = 0,
  onSelectBlock,
  onBlockDrag,
  onDragStart,
  onDragEnd,
}: {
  blocks: EditableBlock[];
  dims: PackageDimensions;
  chipName: string;
  layers: LayerVisibility;
  selectedId: string | null;
  editMode: boolean;
  assemblyStep?: number;
  explodeFactor?: number;
  onSelectBlock?: (id: string) => void;
  onBlockDrag?: (id: string, xMm: number, zMm: number) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}) {
  return (
    <>
      <color attach="background" args={["#060608"]} />

      <Grid
        position={[0, -0.002, 0]}
        args={[20, 20]}
        cellSize={0.25}
        cellThickness={0.4}
        cellColor="#1a1a22"
        sectionSize={1}
        sectionThickness={0.8}
        sectionColor="#2a2a38"
        fadeDistance={12}
        fadeStrength={1.2}
        infiniteGrid
      />

      {/* Studio lighting */}
      <ambientLight intensity={0.08} color="#1a1a2e" />
      <directionalLight
        position={[4, 6, 3]}
        intensity={3}
        color="#fff5eb"
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.0001}
        shadow-camera-far={25}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
      />
      <directionalLight position={[-4, 3, -2]} intensity={0.8} color="#6366f1" />
      <directionalLight position={[0, 2, -5]} intensity={0.5} color="#ffffff" />
      <spotLight
        position={[0, 8, 0]}
        intensity={1.5}
        angle={0.35}
        penumbra={1}
        color="#f8fafc"
        castShadow
      />
      <pointLight position={[2, 1, 2]} intensity={0.4} color="#fbbf24" distance={8} />

      <Environment preset="city" environmentIntensity={1.1} background={false} />

      <PhotorealPackage
        dims={dims}
        chipName={chipName}
        blocks={blocks}
        layers={layers}
        selectedId={selectedId}
        editMode={editMode}
        assemblyStep={assemblyStep}
        explodeFactor={explodeFactor}
        onSelectBlock={onSelectBlock}
        onBlockDrag={onBlockDrag}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      />

      {/* Reflective product pedestal */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <MeshReflectorMaterial
          blur={[512, 512]}
          resolution={1024}
          mixBlur={1.2}
          mixStrength={0.35}
          roughness={0.75}
          depthScale={0.6}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#08080c"
          metalness={0.5}
          mirror={0.4}
        />
      </mesh>

      <ContactShadows
        position={[0, 0, 0]}
        opacity={0.9}
        scale={12}
        blur={3}
        far={4}
        color="#000000"
        frames={1}
      />

      <EffectComposer multisampling={4}>
        <Bloom intensity={0.12} luminanceThreshold={0.93} luminanceSmoothing={0.95} mipmapBlur />
        <Vignette eskil={false} offset={0.08} darkness={0.6} />
      </EffectComposer>
    </>
  );
}
