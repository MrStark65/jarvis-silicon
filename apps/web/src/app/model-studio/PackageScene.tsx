"use client";

import HardwareModel from "@/components/HardwareModel";
import type {Hardware} from "@/lib/hardware";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { Bounds, Html, OrbitControls, Environment, Lightformer } from "@react-three/drei";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { InstancedMesh, Object3D } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { finish } from "@/lib/package-finish";
import { SceneErrorBoundary } from "@/components/chip3d/SceneErrorBoundary";
import { ballCenters, materials, type PackageLayer, type PackageModel } from "@/lib/package-model";

function Body({layer, grid}: {layer: PackageLayer; grid?: PackageLayer}) {
  const {width_mm:w, thickness_mm:t, depth_mm:d, material} = layer;
  const surface = useMemo(() => finish(layer), [layer]);
  const bottom = useMemo(() => grid ? finish(layer, grid) : null, [layer, grid]);
  useEffect(() => () => { bottom?.map?.dispose(); bottom?.dispose(); }, [bottom]);
  const geometry = useMemo(() => new RoundedBoxGeometry(w,t,d,3,Math.min(w*.008,d*.008,t*.16)), [w,t,d]);
  useEffect(() => () => {
    surface.map?.dispose();
    surface.dispose();
  }, [surface]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh castShadow receiveShadow geometry={geometry}>
    {[0,1,2,3,4,5].map(face => face === 2 ?
      <primitive key={face} attach="material-2" object={surface} /> :
      face === 3 && bottom ? <primitive key={face} attach="material-3" object={bottom} /> :
      <meshStandardMaterial key={face} attach={`material-${face}`} {...materials[material]}
        color={material==="silicon"?"#202534":material==="substrate"?"#0c4033":materials[material].color} />)}
  </mesh>;
}

function BallGrid({ layer, onPick, active }: {
  layer: PackageLayer;
  onPick: (event: ThreeEvent<MouseEvent>) => void;
  active: boolean;
}) {
  const ref = useRef<InstancedMesh>(null);
  const centers = useMemo(() => ballCenters(layer), [layer]);
  const size = layer.thickness_mm;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const transform = new Object3D();
    centers.forEach(([x, y], i) => {
      transform.position.set(x, size / 2, -y);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }, [centers, size]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, centers.length]} onClick={onPick}>
      <sphereGeometry args={[size / 2, 20, 14]} />
      <meshStandardMaterial {...materials[layer.material]} metalness={0.91} roughness={0.19} emissive={active ? "#100b04" : "#000000"} />
    </instancedMesh>
  );
}

export default function PackageScene({ model, selected, hidden, explode, onSelect, detailed, workflow, zones }: {
  workflow?: Hardware[];
  zones?: {die:number; names:string[]; active:number; select:(index:number)=>void};
  detailed: boolean;
  model: PackageModel;
  selected: number;
  hidden: ReadonlySet<number>;
  explode: number;
  onSelect: (index: number) => void;
}) {
  const elevations = [...new Set(model.layers.map(layer => layer.z_mm))].sort((a, b) => a - b);
  const footprint = Math.max(...model.layers.flatMap(layer => [layer.width_mm, layer.depth_mm]));
  return (
    <SceneErrorBoundary>
      <Canvas
        camera={{ position: workflow ? [3, 12, 10] : [5, 8, 10], fov: 30, near: 0.001, far: 4000 }}
        shadows="percentage" gl={{ antialias: true }} dpr={[1, 2]}
        frameloop="demand"
        fallback={<p className="p-6 text-zinc-300">WebGL is unavailable. You can edit and export the model from the inspector.</p>}
      >
        <Environment resolution={128}>
          <Lightformer intensity={2.6} position={[0,5,0]} rotation={[Math.PI/2,0,0]} scale={[8,6,1]} />
          <Lightformer intensity={4} position={[-4,1,0]} rotation={[0,Math.PI/2,0]} scale={[9,2,1]} />
          <Lightformer intensity={4} position={[0,-4,0]} rotation={[-Math.PI/2,0,0]} scale={[6,5,1]} />
          <Lightformer intensity={2.2} position={[0,2,-5]} scale={[8,3,1]} />
        </Environment>
        <hemisphereLight args={["#fff6ed", "#889fbe", 0.85]} />
        <directionalLight position={[footprint, footprint*2, footprint]} intensity={1.7}
          castShadow shadow-mapSize={[2048,2048]} shadow-bias={-0.0001}
          shadow-camera-left={-footprint} shadow-camera-right={footprint}
          shadow-camera-top={footprint} shadow-camera-bottom={-footprint} shadow-camera-far={footprint*6} />
        <directionalLight position={[-5, 3, -6]} color="#b1c7f9" intensity={1.1} />
        <Bounds fit clip observe margin={zones ? 1.48 : 1.23}>
          {model.layers.map((layer, index) => {
            if (hidden.has(index)) return null;
            const lift = elevations.indexOf(layer.z_mm) * footprint * 0.11 * explode;
            const pick = (event: ThreeEvent<MouseEvent>) => {
              if (event.delta <= 5) {
                event.stopPropagation();
                onSelect(index);
              }
            };
            const size=Math.min(layer.width_mm,layer.depth_mm);
            if(workflow?.[index])return (
              <group key={index} position={[layer.x_mm,layer.z_mm+lift,-layer.y_mm]} onClick={pick}>
                <HardwareModel kind={workflow[index]} size={size} active={selected===index}/>
                <Html center zIndexRange={[5,0]} position={[-size*.435,size*.045,size*.435]}>
                  <button type="button" aria-label={`Inspect ${layer.name}`} aria-pressed={selected===index}
                    onClick={()=>onSelect(index)} className={`size-6 rounded-full border text-xs font-bold shadow-lg ${selected===index?"bg-amber-400 text-black border-white":"bg-black/75 text-white border-white/50"}`}>{index+1}</button>
                </Html>
              </group>
            );
            return (
              <group key={index} position={[layer.x_mm, layer.z_mm + lift, -layer.y_mm]}>
                {layer.kind === "bga" ? <BallGrid key={`${layer.rows}x${layer.columns}`} layer={layer} active={selected === index} onPick={pick} /> : (
                  <group position={[0, layer.thickness_mm / 2, 0]} onClick={pick}>
                    {detailed ? <Body layer={layer} grid={layer.material === "substrate" ? model.layers.find(item =>
                      item.kind === "bga" && Math.abs(item.z_mm + item.thickness_mm - layer.z_mm) < .0001) : undefined} /> : <mesh>
                    <boxGeometry args={[layer.width_mm, layer.thickness_mm, layer.depth_mm]} />
                    <meshStandardMaterial {...materials[layer.material]} emissive={selected === index ? "#2c210e" : "#000000"} />
                  </mesh>}
                    {zones && zones.die===index && zones.names.map((name,i)=>{
                      const cols=Math.ceil(Math.sqrt(zones.names.length));
                      const rows=Math.ceil(zones.names.length/cols);
                      const w=layer.width_mm/cols,d=layer.depth_mm/rows;
                      const active=i===zones.active;
                      return <group key={i} position={[(i%cols-(cols-1)/2)*w,layer.thickness_mm/2+.002,(Math.floor(i/cols)-(rows-1)/2)*d]}>
                        <mesh rotation={[-Math.PI/2,0,0]} onClick={event=>{event.stopPropagation();if(event.delta<=5)zones.select(i);}}>
                          <planeGeometry args={[w*.95,d*.95]}/>
                          <meshBasicMaterial color={active?"#ffaa00":"#193449"} transparent opacity={active?.62:.33}/>
                        </mesh>
                        <Html center occlude zIndexRange={[4,0]} position={[0,.01,0]}>
                          <button title={name} aria-label={`Inspect ${name}`} onClick={()=>zones.select(i)}
                            className={`size-6 rounded-full text-xs font-bold ${active?"bg-amber-400 text-black":"bg-black/80 text-white"}`}>{i+1}</button>
                        </Html>
                      </group>;
                    })}
                  </group>
                )}
              </group>
            );
          })}
        </Bounds>
        <OrbitControls makeDefault enableDamping={false} />
      </Canvas>
    </SceneErrorBoundary>
  );
}
