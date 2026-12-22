"use client";

import { useEffect, useMemo } from "react";
import { useGLTF, Environment, ContactShadows, Html, RoundedBox, Text } from "@react-three/drei";
import { EffectComposer, SSAO, Bloom, Vignette, DepthOfField } from "@react-three/postprocessing";
import * as THREE from "three";
import {
  PBR,
  BLOCK_COLORS,
  blockToDieMm,
  type EditableBlock,
  type PackageDimensions,
} from "./constants";
import {
  createBrushedMetalNormal,
  createBrushedMetalRoughness,
  createSiliconNormal,
  createPcbNormal,
} from "./textures";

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

/** Map layer keys to GLB node name prefixes */
const LAYER_NODE_MAP: Record<keyof LayerVisibility, string> = {
  pcb: "Layer_PCB",
  bga: "Layer_BGA",
  substrate: "Layer_Substrate",
  die: "Layer_DieBase",
  bumps: "Layer_Bumps",
  mold: "Layer_Mold",
  ihs: "Layer_IHS",
  passives: "Layer_Passives",
  wires: "Layer_Wires",
};

/** Reference package dimensions used when GLB was authored */
const REF = {
  pcbSide: 22,
  dieSide: 12,
  totalHeight: 2.175, // scene units at S=0.1
};

useGLTF.preload("/models/semiconductor-package.glb");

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
  const powerRatio =
    (block.power_mw || 100) / Math.max(...allBlocks.map((b) => b.power_mw || 100), 1);

  return (
    <group
      position={[pos.xMm * s, yBase + h / 2 + 0.002, pos.zMm * s]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.(block.id);
      }}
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

function EditableDieOverlay({
  blocks,
  dims,
  visible,
  dieYBase,
  selectedId,
  onSelectBlock,
}: {
  blocks: EditableBlock[];
  dims: PackageDimensions;
  visible: boolean;
  dieYBase: number;
  selectedId: string | null;
  onSelectBlock?: (id: string) => void;
}) {
  if (!visible) return null;
  const s = MM;
  const dieT = dims.dieThicknessMm * s;

  return (
    <group position={[0, dieYBase, 0]}>
      {blocks.map((block) => (
        <DieBlock3D
          key={block.id}
          block={block}
          dieSideMm={dims.dieSideMm}
          allBlocks={blocks}
          selected={selectedId === block.id}
          yBase={dieT}
          dieThicknessMm={dims.dieThicknessMm}
          onSelect={onSelectBlock}
        />
      ))}
    </group>
  );
}

function PackageGLBModel({
  dims,
  chipName,
  layers,
  scale,
}: {
  dims: PackageDimensions;
  chipName: string;
  layers: LayerVisibility;
  scale: number;
}) {
  const { scene } = useGLTF("/models/semiconductor-package.glb");
  const clone = useMemo(() => scene.clone(true), [scene]);

  const textures = useMemo(
    () => ({
      brushedNormal: createBrushedMetalNormal(),
      brushedRoughness: createBrushedMetalRoughness(),
      siliconNormal: createSiliconNormal(),
      pcbNormal: createPcbNormal(),
    }),
    []
  );

  useEffect(() => {
    // Toggle layer group visibility
    for (const [layerKey, nodeName] of Object.entries(LAYER_NODE_MAP)) {
      const group = clone.getObjectByName(nodeName);
      if (group) group.visible = layers[layerKey as keyof LayerVisibility];
    }

    clone.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const name = child.name;
      const mat = child.material as THREE.MeshStandardMaterial;
      if (!mat?.isMeshStandardMaterial && !(mat as THREE.Material)?.type?.includes("Material")) return;
      if (child.material && !(child.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        // already upgraded
      }

      if (name.includes("HeatSpreader") || name.includes("IHS_Fin")) {
        child.material = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(name.includes("Fin") ? 0x71717a : PBR.ihs.color),
          metalness: 0.98,
          roughness: name.includes("Fin") ? 0.15 : 0.12,
          clearcoat: 0.85,
          clearcoatRoughness: 0.04,
          normalMap: textures.brushedNormal,
          roughnessMap: textures.brushedRoughness,
          anisotropy: 0.85,
          envMapIntensity: 2,
        });
      } else if (name.includes("Silicon")) {
        child.material = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(PBR.silicon.color),
          metalness: 0.92,
          roughness: 0.08,
          clearcoat: 1,
          clearcoatRoughness: 0.05,
          normalMap: textures.siliconNormal,
          iridescence: 0.35,
          iridescenceIOR: 1.3,
        });
      } else if (name.includes("PCB")) {
        child.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(PBR.pcbFr4.color),
          metalness: 0.05,
          roughness: 0.85,
          normalMap: textures.pcbNormal,
        });
      } else if (name.startsWith("BGA_")) {
        child.material = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(PBR.solderBall.color),
          metalness: 0.98,
          roughness: 0.12,
          clearcoat: 0.3,
        });
      } else if (name.startsWith("Bump_")) {
        child.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(PBR.goldBump.color),
          metalness: 1,
          roughness: 0.1,
        });
      } else if (name.includes("Mold")) {
        child.material = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(PBR.moldCompound.color),
          metalness: 0.05,
          roughness: 0.65,
          transmission: 0.15,
          thickness: 0.5,
          transparent: true,
          opacity: 0.88,
        });
      } else if (name.includes("Trace") || name.includes("Routing")) {
        child.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(PBR.copperTrace.color),
          metalness: 1,
          roughness: 0.22,
        });
      } else if (name.includes("BondWire")) {
        child.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(PBR.bondWire.color),
          metalness: 1,
          roughness: 0.06,
        });
      } else if (name.includes("Passive")) {
        child.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(name.includes("0") || name.includes("1") || name.includes("4") ? PBR.capacitor.color : PBR.resistor.color),
          metalness: 0.5,
          roughness: 0.5,
        });
      } else if (name.includes("Substrate") && !name.includes("Routing")) {
        child.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(PBR.substrate.color),
          metalness: 0.1,
          roughness: 0.6,
        });
      } else if (name.includes("ThermalInterface")) {
        child.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(PBR.tim.color),
          metalness: 0.3,
          roughness: 0.4,
        });
      }
    });
  }, [clone, layers, textures]);

  const ihsGroup = clone.getObjectByName("Layer_IHS");
  const ihsMesh = ihsGroup?.getObjectByName("HeatSpreader") as THREE.Mesh | undefined;

  return (
    <group scale={scale}>
      <primitive object={clone} />
      {/* Laser-engraved branding on IHS (runtime text overlay) */}
      {layers.ihs && ihsMesh && (
        <Text
          position={[
            ihsMesh.position.x,
            (ihsGroup?.position.y ?? 0) + (dims.ihsThicknessMm * MM) / 2 + 0.002,
            ihsMesh.position.z,
          ]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={dims.ihsSideMm * MM * 0.06}
          color="#52525b"
          anchorX="center"
          anchorY="middle"
          maxWidth={dims.ihsSideMm * MM * 0.8}
        >
          {chipName.toUpperCase()}
        </Text>
      )}
    </group>
  );
}

export function PackageGLBScene({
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

  // Scale GLB reference (22mm PCB) to match computed package
  const scale = useMemo(() => {
    const refPcb = REF.pcbSide * s;
    const targetPcb = dims.pcbSideMm * s;
    return targetPcb / refPcb;
  }, [dims.pcbSideMm]);

  // Die Y position in scaled coordinates
  const dieYBase = useMemo(() => {
    const ySubstrate = dims.pcbThicknessMm * s + dims.bgaBallDiameterMm * s;
    return (ySubstrate + dims.substrateThicknessMm * s) * scale;
  }, [dims, scale]);

  return (
    <>
      <color attach="background" args={["#030305"]} />
      <fog attach="fog" args={["#030305", 4, 15]} />

      <ambientLight intensity={0.12} />
      <directionalLight
        position={[5, 8, 5]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-far={20}
      />
      <directionalLight position={[-3, 4, -2]} intensity={0.5} color="#6366f1" />
      <directionalLight position={[2, 2, -4]} intensity={0.3} color="#fbbf24" />
      <spotLight position={[0, 10, 0]} intensity={1} angle={0.45} penumbra={0.85} color="#f0f9ff" />

      <Environment preset="warehouse" environmentIntensity={1.0} background={false} />

      <PackageGLBModel dims={dims} chipName={chipName} layers={layers} scale={scale} />

      <group scale={scale}>
        <EditableDieOverlay
          blocks={blocks}
          dims={dims}
          visible={layers.die}
          dieYBase={dieYBase / scale}
          selectedId={selectedId}
          onSelectBlock={onSelectBlock}
        />
      </group>

      <ContactShadows position={[0, 0, 0]} opacity={0.8} scale={15} blur={2.8} far={6} />

      <EffectComposer multisampling={4}>
        <SSAO intensity={30} radius={0.05} luminanceInfluence={0.6} />
        <Bloom intensity={0.35} luminanceThreshold={0.82} luminanceSmoothing={0.9} />
        <DepthOfField focusDistance={0.02} focalLength={0.015} bokehScale={2} height={480} />
        <Vignette eskil={false} offset={0.12} darkness={0.85} />
      </EffectComposer>
    </>
  );
}
