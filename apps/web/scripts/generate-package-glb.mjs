/**
 * Generates a reference semiconductor BGA package GLB with named layer nodes.
 * Run: node scripts/generate-package-glb.mjs
 */
import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { writeFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

// Node.js polyfills for GLTFExporter (uses FileReader + Blob)
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class FileReader {
    result = null;
    readAsArrayBuffer(blob) {
      Promise.resolve(blob.arrayBuffer()).then((buf) => {
        this.result = buf;
        const ev = { target: { result: buf } };
        this.onload?.(ev);
        this.onloadend?.(ev);
      });
    }
  };
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "../public/models/semiconductor-package.glb");

// Reference dimensions in mm — scaled at runtime
const REF = {
  pcbSide: 22,
  pcbT: 1.0,
  bgaPitch: 0.8,
  bgaD: 0.4,
  substrateSide: 19,
  substrateT: 0.8,
  dieSide: 12,
  dieT: 0.775,
  moldSide: 15,
  moldT: 0.6,
  timT: 0.05,
  ihsSide: 17.5,
  ihsT: 0.9,
  bumpPitch: 0.08,
};

const S = 0.1; // 1 unit = 10mm

function roundedBox(w, h, d, radius = 0.015) {
  return new THREE.BoxGeometry(w, h, d, 8, 4, 8);
}

function addMesh(parent, name, geo, color, metalness, roughness, pos = [0, 0, 0]) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    name: `${name}_mat`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.set(...pos);
  parent.add(mesh);
  return mesh;
}

function buildPackage() {
  const root = new THREE.Group();
  root.name = "SemiconductorPackage";

  const s = S;
  const r = REF;

  // ── PCB ──
  const pcbGroup = new THREE.Group();
  pcbGroup.name = "Layer_PCB";
  const pcbSide = r.pcbSide * s;
  const pcbT = r.pcbT * s;
  addMesh(pcbGroup, "PCB_Board", roundedBox(pcbSide, pcbT, pcbSide), 0x1a4d2e, 0.05, 0.85, [0, pcbT / 2, 0]);

  // Copper traces
  for (let i = -1; i <= 1; i++) {
    const trace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.12, pcbSide * 0.85),
      new THREE.MeshStandardMaterial({ color: 0xb87333, metalness: 1, roughness: 0.25, name: "CopperTrace" })
    );
    trace.name = `PCB_Trace_H${i}`;
    trace.rotation.x = -Math.PI / 2;
    trace.position.set(i * pcbSide * 0.15, pcbT + 0.002, 0);
    pcbGroup.add(trace);
  }
  root.add(pcbGroup);

  // ── BGA Balls ──
  const bgaGroup = new THREE.Group();
  bgaGroup.name = "Layer_BGA";
  const pitch = r.bgaPitch * s;
  const count = Math.floor(pcbSide / pitch) - 2;
  const ballR = r.bgaD * s * 0.5;
  const bgaY = pcbT + ballR;
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      const x = -pcbSide / 2 + pitch + col * pitch;
      const z = -pcbSide / 2 + pitch + row * pitch;
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(ballR, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.98, roughness: 0.15, name: "SolderBall" })
      );
      ball.name = `BGA_${row}_${col}`;
      ball.position.set(x, bgaY, z);
      ball.castShadow = true;
      bgaGroup.add(ball);
    }
  }
  root.add(bgaGroup);

  // ── Passives ──
  const passivesGroup = new THREE.Group();
  passivesGroup.name = "Layer_Passives";
  const passiveY = pcbT + 0.008;
  [
    { x: -0.35, z: -0.35, cap: true },
    { x: 0.35, z: -0.35, cap: true },
    { x: -0.35, z: 0.35, cap: false },
    { x: 0.35, z: 0.35, cap: false },
    { x: 0, z: -0.42, cap: true },
  ].forEach((p, i) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.025, 0.03),
      new THREE.MeshStandardMaterial({
        color: p.cap ? 0x1e293b : 0x292524,
        metalness: p.cap ? 0.6 : 0.4,
        roughness: 0.5,
      })
    );
    mesh.name = `Passive_${i}`;
    mesh.position.set(p.x * pcbSide, passiveY, p.z * pcbSide);
    mesh.castShadow = true;
    passivesGroup.add(mesh);
  });
  root.add(passivesGroup);

  const ySubstrate = pcbT + r.bgaD * s;

  // ── Substrate ──
  const subGroup = new THREE.Group();
  subGroup.name = "Layer_Substrate";
  const subSide = r.substrateSide * s;
  const subT = r.substrateT * s;
  addMesh(subGroup, "Substrate", roundedBox(subSide, subT, subSide), 0x2d1b0e, 0.1, 0.6, [0, ySubstrate + subT / 2, 0]);
  [0.2, 0.5, 0.8].forEach((layer, i) => {
    const plane = new THREE.Mesh(
      new THREE.BoxGeometry(subSide * 0.95, 0.003, subSide * 0.95),
      new THREE.MeshStandardMaterial({ color: 0xb87333, metalness: 1, roughness: 0.3, transparent: true, opacity: 0.6 })
    );
    plane.name = `Substrate_Routing_${i}`;
    plane.position.set(0, ySubstrate + subT * layer, 0);
    subGroup.add(plane);
  });
  root.add(subGroup);

  const yDie = ySubstrate + subT;

  // ── Microbumps ──
  const bumpGroup = new THREE.Group();
  bumpGroup.name = "Layer_Bumps";
  const dieSide = r.dieSide * s;
  const bumpPitch = r.bumpPitch * s * 10;
  const bumpCount = Math.floor(dieSide / bumpPitch);
  for (let row = 0; row < bumpCount; row++) {
    for (let col = 0; col < bumpCount; col++) {
      const bump = new THREE.Mesh(
        new THREE.CylinderGeometry(bumpPitch * 0.2, bumpPitch * 0.25, 0.008, 8),
        new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 1, roughness: 0.1 })
      );
      bump.name = `Bump_${row}_${col}`;
      bump.position.set(
        -dieSide / 2 + bumpPitch + col * bumpPitch,
        yDie,
        -dieSide / 2 + bumpPitch + row * bumpPitch
      );
      bumpGroup.add(bump);
    }
  }
  root.add(bumpGroup);

  // ── Silicon die base (static shell — blocks added at runtime) ──
  const dieGroup = new THREE.Group();
  dieGroup.name = "Layer_DieBase";
  const dieT = r.dieT * s;
  addMesh(dieGroup, "Silicon_Substrate", roundedBox(dieSide, dieT, dieSide), 0x0a0818, 0.92, 0.08, [0, yDie + dieT / 2, 0]);
  root.add(dieGroup);

  // ── Bond wires ──
  const wireGroup = new THREE.Group();
  wireGroup.name = "Layer_Wires";
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const wire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0008, 0.0008, 0.04, 6),
      new THREE.MeshStandardMaterial({ color: 0xfcd34d, metalness: 1, roughness: 0.08 })
    );
    wire.name = `BondWire_${i}`;
    wire.position.set(Math.cos(angle) * dieSide * 0.35, yDie + dieT + 0.02, Math.sin(angle) * dieSide * 0.35);
    wire.rotation.set(0, angle, Math.PI / 5);
    wireGroup.add(wire);
  }
  root.add(wireGroup);

  const yMold = yDie + dieT;

  // ── Mold compound ──
  const moldGroup = new THREE.Group();
  moldGroup.name = "Layer_Mold";
  const moldSide = r.moldSide * s;
  const moldT = r.moldT * s;
  addMesh(moldGroup, "MoldCompound", roundedBox(moldSide, moldT, moldSide), 0x1c1917, 0.05, 0.7, [0, yMold + moldT / 2, 0]);
  root.add(moldGroup);

  const yTim = yMold + moldT;

  // ── TIM ──
  const timGroup = new THREE.Group();
  timGroup.name = "Layer_TIM";
  addMesh(
    timGroup,
    "ThermalInterface",
    roundedBox(r.ihsSide * s * 0.85, r.timT * s * 10, r.ihsSide * s * 0.85),
    0x52525b,
    0.3,
    0.4,
    [0, yTim + r.timT * s * 5, 0]
  );
  root.add(timGroup);

  const yIhs = yTim + r.timT * s * 10;

  // ── IHS (Integrated Heat Spreader) ──
  const ihsGroup = new THREE.Group();
  ihsGroup.name = "Layer_IHS";
  const ihsSide = r.ihsSide * s;
  const ihsT = r.ihsT * s;
  addMesh(ihsGroup, "HeatSpreader", roundedBox(ihsSide, ihsT, ihsSide, 0.008), 0x8b8b8f, 0.98, 0.12, [0, yIhs + ihsT / 2, 0]);

  // Fin grooves on IHS top
  for (let i = 0; i < 24; i++) {
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(ihsSide * 0.88, 0.002, 0.008),
      new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.95, roughness: 0.15 })
    );
    fin.name = `IHS_Fin_${i}`;
    fin.position.set(0, yIhs + ihsT + 0.001, (i - 12) * ihsSide * 0.035);
    ihsGroup.add(fin);
  }
  root.add(ihsGroup);

  // Store reference metadata on root
  root.userData.reference = REF;
  root.userData.totalHeight = yIhs + ihsT;

  return root;
}

async function main() {
  const scene = buildPackage();
  const exporter = new GLTFExporter();
  const buffer = await exporter.parseAsync(scene, { binary: true });
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, Buffer.from(buffer));
  console.log(`✓ Wrote ${OUT} (${(buffer.byteLength / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error("Export failed:", err);
  process.exit(1);
});
