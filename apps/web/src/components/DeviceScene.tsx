"use client";
import {Canvas,useThree} from "@react-three/fiber";
import {Bounds,Html,Environment,Lightformer,OrbitControls} from "@react-three/drei";
import {useEffect,useMemo,useState} from "react";
import {loadAssets} from "@/lib/component-assets";
import {Mesh,type BufferGeometry} from "three";
import {detachedParts} from "@/lib/assembly-check";
import {buildDevice,disposeDevice} from "@/lib/device";
import type {Report} from "./ChipWorkspace";
import {SceneErrorBoundary} from "./chip3d/SceneErrorBoundary";

type Props={report:Report;selected:number;spread:boolean;solo:boolean;xray:boolean;onCheck:(ids:number[])=>void;inspect:(id:number)=>void};
function isHousing(report:Report,id:number){return /housing|enclosure|body|shell/i.test(report.blocks[id].name); }
function Assembly({report,selected,spread,solo,xray,inspect,onCheck}:Props){
  const isolate=solo?selected:-1;
  const [loaded,save]=useState<{report:Report;assets?:Map<string,BufferGeometry>}>();
  const assets=loaded?.report===report?loaded.assets:undefined;
  const needsAssets=report.blocks.some(b=>b.asset);
  useEffect(()=>{
    if(!needsAssets)return;
    let stale=false;
    loadAssets(report).then(data=>{if(!stale)save({report,assets:data});})
      .catch(()=>{if(!stale)save({report});});
    return ()=>{stale=true;};
  },[report,needsAssets]);
  const root=useMemo(()=>buildDevice(report,spread,isolate,assets),[report,spread,isolate,assets]);
  useEffect(()=>{
    if(!spread&&!solo)onCheck(detachedParts(root,report));
  },[root,report,spread,solo,onCheck]);
  const invalidate=useThree(state=>state.invalidate);
  useEffect(()=>()=>disposeDevice(root),[root]);
  useEffect(()=>{
    root.traverse(obj=>{
      if(!(obj instanceof Mesh))return;
      const active=obj.userData.component===selected;
      const fade=xray&&!active&&!solo&&!spread;
      const mat=obj.material;
      mat.userData.baseOpacity??=mat.opacity;
      mat.opacity=fade?(mat.emissiveMap?0:report.blocks[obj.userData.component].internal?.32:.095):mat.userData.baseOpacity;
      mat.transparent=mat.opacity<1;
      mat.depthWrite=!fade;
      mat.emissive.set(mat.emissiveMap?"#ffffff":active&&!solo?(isHousing(report,selected)?"#160f07":"#854204"):"#000000");
      mat.needsUpdate=true;
    });
    invalidate();
  },[report,root,selected,invalidate,solo,xray,spread]);
  return <>{needsAssets&&!assets&&<Html center><span className="block w-60 rounded bg-black p-2 text-sm">
    {loaded?.report===report?"Mesh unavailable. Showing bounds. Restore shapes or reconnect the local API.":"Loading component meshes…"}
  </span></Html>}<primitive object={root} onClick={(event:{delta:number;object:Mesh;stopPropagation:()=>void})=>{
    if(event.delta<5){event.stopPropagation();inspect(event.object.userData.component);}
  }}/>
    {spread&&root.children.map((part,i)=><Html key={i} center position={part.userData.anchor.clone().setY(part.userData.anchor.y-.79)} zIndexRange={[4,0]}>
      <button className="max-w-24 truncate rounded bg-black/80 px-2 py-1 text-xs aria-pressed:text-amber-300"
        title={part.name} aria-pressed={selected===i} onClick={()=>inspect(i)}>{i+1} · {part.name}</button>
    </Html>)}
  </>;
}
export default function DeviceScene(props:Props){
  const tv=(props.report.layout==="tv-v1"||props.report.blocks.some(b=>b.pieces?.some(p=>p.finish==="display")))&&!props.spread&&!props.solo;
  const quad=props.report.layout==="quad-v1"&&!props.solo&&!props.spread;
  return <SceneErrorBoundary><Canvas frameloop="demand" dpr={[1,2]} camera={{position:props.spread?[0,0,900]:tv?[235,105,900]:quad?[220,900,900]:[480,820,900],fov:34}}>
    <Environment resolution={128}>
      <Lightformer position={[1,5,0]} rotation={[Math.PI/2,0,0]} intensity={4} scale={[9,6,1]}/>
      <Lightformer position={[-4,0,1]} rotation={[0,Math.PI/2,0]} intensity={3} scale={[6,6,1]}/>
      <Lightformer position={[0,0,-5]} intensity={3} scale={[6,4,1]}/>
    </Environment>
    <hemisphereLight args={["#f4faff","#98a9c9",1.35]}/>
    <directionalLight position={[5,6,3]} intensity={2.3}/>
    <directionalLight position={[-4,3,-6]} color="#bcdafa" intensity={2}/>
    <Bounds key={String(props.spread)+(props.solo?props.selected:"all")} fit clip observe margin={props.spread?1.4:tv?.84:quad?.86:1.02}>
      <Assembly {...props}/>
    </Bounds>
    <OrbitControls makeDefault enableDamping={false}/>
  </Canvas></SceneErrorBoundary>;
}
