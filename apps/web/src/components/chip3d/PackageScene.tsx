"use client";

import {
  Environment,
  ContactShadows,
  Html,
  RoundedBox,
  Text,
} from "@react-three/drei";
import { EffectComposer, SSAO, Bloom, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import {
  PBR,
  BLOCK_COLORS,
  blockToDieMm,
  type EditableBlock,
  type PackageDimensions,
} from "./constants";

const MM = 0.1; // 1 unit = 10mm for scene scale

interface LayerVisibility {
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

function PCB({ dims, visible }: { dims: PackageDimensions; visible: boolean }) {
  if (!visible) return null;
  const s = MM;
  const side = dims.pcbSideMm * s;
  const t = dims.pcbThicknessMm * s;

  return (
    <group position={[0, t / 2, 0]}>
      <RoundedBox args={[side, t, side]} radius={0.02 * s} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial {...PBR.pcbFr4} />
      </RoundedBox>
      {/* Copper traces top layer */}
      {[-0.3, 0, 0.3].map((offset, i) => (
        <mesh key={i} position={[offset * side * 0.5, t / 2 + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.015 * s * 10, side * 0.85]} />
          <meshStandardMaterial {...PBR.copperTrace} />
        </mesh>
      ))}
      {[-0.2, 0.2].map((offset, i) => (
        <mesh key={`v${i}`} position={[0, t / 2 + 0.002, offset * side * 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[side * 0.85, 0.012 * s * 10]} />
          <meshStandardMaterial {...PBR.copperTrace} />
        </mesh>
      ))}
    </group>
  );
}

function BGABalls({ dims, visible }: { dims: PackageDimensions; visible: boolean }) {
  if (!visible) return null;
  const s = MM;
  const pitch = dims.bgaPitchMm * s;
  const side = dims.pcbSideMm * s;
  const count = Math.min(12, Math.floor(side / pitch) - 1);
  const y = dims.pcbThicknessMm * s + dims.bgaBallDiameterMm * s * 0.5;
  const balls = [];

  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      const x = -side / 2 + pitch + c * pitch;
      const z = -side / 2 + pitch + r * pitch;
      balls.push(
        <mesh key={`${r}-${c}`} position={[x, y, z]} castShadow>
          <sphereGeometry args={[dims.bgaBallDiameterMm * s * 0.5, 8, 8]} />
          <meshStandardMaterial {...PBR.solderBall} />
        </mesh>
      );
    }
  }
  return <group>{balls}</group>;
}

function Passives({ dims, visible }: { dims: PackageDimensions; visible: boolean }) {
  if (!visible) return null;
  const s = MM;
  const y = dims.pcbThicknessMm * s + 0.008;
  const positions = [
    { x: -0.35, z: -0.35, type: "cap" },
    { x: 0.35, z: -0.35, type: "cap" },
    { x: -0.35, z: 0.35, type: "res" },
    { x: 0.35, z: 0.35, type: "res" },
    { x: 0, z: -0.4, type: "cap" },
  ];

  return (
    <group>
      {positions.map((p, i) => (
        <mesh
          key={i}
          position={[p.x * dims.pcbSideMm * s, y, p.z * dims.pcbSideMm * s]}
          castShadow
        >
          <boxGeometry args={[0.06 * s * 10, 0.025 * s * 10, 0.03 * s * 10]} />
          <meshStandardMaterial {...(p.type === "cap" ? PBR.capacitor : PBR.resistor)} />
        </mesh>
      ))}
    </group>
  );
}

function PackageSubstrate({ dims, visible, yBase }: { dims: PackageDimensions; visible: boolean; yBase: number }) {
  if (!visible) return null;
  const s = MM;
  const side = dims.packageSideMm * s;
  const t = dims.substrateThicknessMm * s;

  return (
    <group position={[0, yBase + t / 2, 0]}>
      <RoundedBox args={[side, t, side]} radius={0.015 * s} smoothness={4} castShadow>
        <meshStandardMaterial {...PBR.substrate} />
      </RoundedBox>
      {/* Internal routing layers visible on edge */}
      {[0.2, 0.5, 0.8].map((layer) => (
        <mesh key={layer} position={[0, (layer - 0.5) * t * 0.8, 0]}>
          <boxGeometry args={[side * 0.95, 0.003, side * 0.95]} />
          <meshStandardMaterial {...PBR.copperTrace} transparent opacity={0.6} />
        </mesh>
      ))}
    </group>
  );
}

function Microbumps({ dims, visible, yPos }: { dims: PackageDimensions; visible: boolean; yPos: number }) {
  if (!visible) return null;
  const s = MM;
  const dieSide = dims.dieSideMm * s;
  const pitch = dims.bumpPitchMm * s * 10;
  const count = Math.min(8, Math.floor(dieSide / pitch));

  const bumps = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      bumps.push(
        <mesh
          key={`${r}-${c}`}
          position={[
            -dieSide / 2 + pitch + c * pitch,
            yPos,
            -dieSide / 2 + pitch + r * pitch,
          ]}
        >
          <cylinderGeometry args={[pitch * 0.2, pitch * 0.25, 0.008 * s * 10, 6]} />
          <meshStandardMaterial {...PBR.goldBump} />
        </mesh>
      );
    }
  }
  return <group>{bumps}</group>;
}

function DieBlock3D({
  block,
  dieSideMm,
  allBlocks,
  selected,
  yBase,
  dieThicknessMm,
  onSelect,
}: {
  block: EditableBlock;
  dieSideMm: number;
  allBlocks: EditableBlock[];
  selected: boolean;
  yBase: number;
  dieThicknessMm: number;
  onSelect?: (id: string) => void;
}) {
  const s = MM;
  const pos = blockToDieMm(block, dieSideMm, allBlocks);
  const colors = BLOCK_COLORS[block.type] || BLOCK_COLORS.default;
  const h = dieThicknessMm * s * 0.85;
  const powerRatio = (block.power_mw || 100) / Math.max(...allBlocks.map((b) => b.power_mw || 100), 1);

  return (
    <group
      position={[pos.xMm * s, yBase + h / 2 + 0.002, pos.zMm * s]}
      onClick={(e) => { e.stopPropagation(); onSelect?.(block.id); }}
    >
      <RoundedBox args={[pos.wMm * s, h, pos.dMm * s]} radius={0.004} smoothness={4} castShadow>
        <meshPhysicalMaterial
          color={colors.base}
          metalness={0.88}
          roughness={0.12}
          clearcoat={0.9}
          emissive={selected ? colors.emissive : "#000000"}
          emissiveIntensity={selected ? 0.35 : powerRatio * 0.08}
        />
      </RoundedBox>
      {/* Gold metal layer cap */}
      <mesh position={[0, h / 2 + 0.001, 0]}>
        <boxGeometry args={[pos.wMm * s * 0.94, 0.0015, pos.dMm * s * 0.94]} />
        <meshStandardMaterial {...PBR.goldBump} />
      </mesh>
      {(selected || pos.wMm > dieSideMm * 0.15) && (
        <Html position={[0, h + 0.015, 0]} center distanceFactor={8} style={{ pointerEvents: "none" }}>
          <div className="text-[8px] text-white/90 bg-black/80 px-1.5 py-0.5 rounded border border-white/10 whitespace-nowrap">
            {block.label.split("(")[0].trim()}
          </div>
        </Html>
      )}
    </group>
  );
}

function SiliconDie({
  blocks,
  dims,
  visible,
  yBase,
  selectedId,
  onSelectBlock,
}: {
  blocks: EditableBlock[];
  dims: PackageDimensions;
  visible: boolean;
  yBase: number;
  selectedId: string | null;
  onSelectBlock?: (id: string) => void;
}) {
  if (!visible) return null;
  const s = MM;
  const dieSide = dims.dieSideMm * s;
  const t = dims.dieThicknessMm * s;

  return (
    <group position={[0, yBase, 0]}>
      {/* Silicon substrate */}
      <RoundedBox args={[dieSide, t, dieSide]} radius={0.005} smoothness={4} castShadow receiveShadow>
        <meshPhysicalMaterial
          {...PBR.silicon}
          iridescence={0.4}
          iridescenceIOR={1.3}
        />
      </RoundedBox>
      {/* Die blocks */}
      {blocks.map((block) => (
        <DieBlock3D
          key={block.id}
          block={block}
          dieSideMm={dims.dieSideMm}
          allBlocks={blocks}
          selected={selectedId === block.id}
          yBase={t}
          dieThicknessMm={dims.dieThicknessMm}
          onSelect={onSelectBlock}
        />
      ))}
      {/* Laser scribe lines */}
      {[1, -1].map((sign) => (
        <mesh key={sign} position={[sign * dieSide * 0.48, t + 0.001, 0]}>
          <boxGeometry args={[0.001, 0.0005, dieSide * 0.9]} />
          <meshBasicMaterial color="#334155" transparent opacity={0.5} />
        </mesh>
      ))}
    </group>
  );
}

function BondWires({ dims, visible, yBase }: { dims: PackageDimensions; visible: boolean; yBase: number }) {
  if (!visible) return null;
  const s = MM;
  const dieSide = dims.dieSideMm * s;

  return (
    <group>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const angle = (i / 6) * Math.PI * 2;
        const r = dieSide * 0.45;
        return (
          <mesh
            key={i}
            position={[Math.cos(angle) * r * 0.3, yBase + 0.04, Math.sin(angle) * r * 0.3]}
            rotation={[0, angle, Math.PI / 5]}
          >
            <cylinderGeometry args={[0.0008, 0.0008, 0.035, 4]} />
            <meshStandardMaterial {...PBR.bondWire} />
          </mesh>
        );
      })}
    </group>
  );
}

function HeatSpreader({
  dims,
  visible,
  yPos,
  chipName,
  processNm,
}: {
  dims: PackageDimensions;
  visible: boolean;
  yPos: number;
  chipName: string;
  processNm: number;
}) {
  if (!visible) return null;
  const s = MM;
  const side = dims.ihsSideMm * s;
  const t = dims.ihsThicknessMm * s;

  return (
    <group position={[0, yPos + t / 2, 0]}>
      <RoundedBox args={[side, t, side]} radius={0.008} smoothness={6} castShadow>
        <meshPhysicalMaterial
          {...PBR.ihs}
          clearcoat={0.8}
          clearcoatRoughness={0.05}
          envMapIntensity={1.5}
        />
      </RoundedBox>
      {/* Brushed metal anisotropy simulation - fine lines */}
      {Array.from({ length: 20 }, (_, i) => (
        <mesh key={i} position={[0, t / 2 + 0.0003, (i - 10) * side * 0.04]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[side * 0.9, 0.0008]} />
          <meshBasicMaterial color="#71717a" transparent opacity={0.08} />
        </mesh>
      ))}
      {/* Laser engraved text */}
      <Text
        position={[0, t / 2 + 0.001, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={side * 0.06}
        color="#52525b"
        anchorX="center"
        anchorY="middle"
        maxWidth={side * 0.8}
      >
        {chipName.toUpperCase()}
      </Text>
      <Text
        position={[0, t / 2 + 0.001, side * 0.12]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={side * 0.025}
        color="#3f3f46"
        anchorX="center"
      >
        {processNm}nm · JARVIS SILICON
      </Text>
    </group>
  );
}

function MoldCompound({ dims, visible, yBase }: { dims: PackageDimensions; visible: boolean; yBase: number }) {
  if (!visible) return null;
  const s = MM;
  const side = dims.packageSideMm * s * 0.78;
  const t = 0.6 * s * 10;

  return (
    <mesh position={[0, yBase + t / 2, 0]}>
      <boxGeometry args={[side, t, side]} />
      <meshPhysicalMaterial {...PBR.moldCompound} />
    </mesh>
  );
}

export function PackageScene({
  blocks,
  dims,
  chipName,
  layers,
  selectedId,
  editMode,
  onSelectBlock,
}: {
  blocks: EditableBlock[];
  dims: PackageDimensions;
  chipName: string;
  layers: LayerVisibility;
  selectedId: string | null;
  editMode: boolean;
  onSelectBlock?: (id: string) => void;
}) {
  const s = MM;
  const yPcb = 0;
  const ySubstrate = dims.pcbThicknessMm * s + dims.bgaBallDiameterMm * s;
  const yDie = ySubstrate + dims.substrateThicknessMm * s;
  const yMold = yDie + dims.dieThicknessMm * s;
  const yTim = yMold + 0.6 * s * 10;
  const yIhs = yTim + 0.05 * s * 10;

  return (
    <>
      <color attach="background" args={["#030305"]} />
      <fog attach="fog" args={["#030305", 4, 15]} />

      <ambientLight intensity={0.15} />
      <directionalLight
        position={[5, 8, 5]}
        intensity={2}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-far={20}
      />
      <directionalLight position={[-3, 4, -2]} intensity={0.4} color="#6366f1" />
      <spotLight position={[0, 10, 0]} intensity={0.8} angle={0.5} penumbra={0.8} color="#f0f9ff" />

      <Environment preset="studio" environmentIntensity={0.8} />

      <PCB dims={dims} visible={layers.pcb} />
      <BGABalls dims={dims} visible={layers.bga} />
      <Passives dims={dims} visible={layers.passives} />
      <PackageSubstrate dims={dims} visible={layers.substrate} yBase={ySubstrate} />
      <Microbumps dims={dims} visible={layers.bumps} yPos={ySubstrate + dims.substrateThicknessMm * s} />
      <SiliconDie
        blocks={blocks}
        dims={dims}
        visible={layers.die}
        yBase={yDie}
        selectedId={selectedId}
        onSelectBlock={onSelectBlock}
      />
      <BondWires dims={dims} visible={layers.wires} yBase={yDie + dims.dieThicknessMm * s} />
      <MoldCompound dims={dims} visible={layers.mold} yBase={yMold} />
      {layers.ihs && (
        <mesh position={[0, yTim, 0]}>
          <boxGeometry args={[dims.ihsSideMm * s * 0.85, 0.05 * s * 10, dims.ihsSideMm * s * 0.85]} />
          <meshStandardMaterial {...PBR.tim} />
        </mesh>
      )}
      <HeatSpreader
        dims={dims}
        visible={layers.ihs}
        yPos={yIhs}
        chipName={chipName}
        processNm={dims.processNm}
      />

      <ContactShadows position={[0, 0, 0]} opacity={0.75} scale={15} blur={2.5} far={6} />

      <EffectComposer multisampling={4}>
        <SSAO intensity={25} radius={0.04} luminanceInfluence={0.5} />
        <Bloom intensity={0.3} luminanceThreshold={0.85} luminanceSmoothing={0.9} />
        <Vignette eskil={false} offset={0.1} darkness={0.8} />
      </EffectComposer>
    </>
  );
}

export type { LayerVisibility };
