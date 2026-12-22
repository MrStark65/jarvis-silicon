import {BufferGeometry,Mesh} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import type {Report} from "@/components/ChipWorkspace";
export type Asset={id:string;engine:"mini"|"tripo";faces:number;shells:number;watertight:boolean};
export const meshApi=(process.env.NEXT_PUBLIC_API_URL||"http://localhost:8001")+"/api/v1/chips/meshes";
export type LibraryItem=Asset&{name:string};
const key="jarvis.mesh.library.v1";
export function library():LibraryItem[]{
  try{
    const saved=JSON.parse(localStorage.getItem(key)??"[]");
    return saved.filter((item:LibraryItem)=>item&&typeof item.name==="string"&&/^[a-f0-9]{64}$/.test(item.id));
  }catch{return [];}
}
export function storeAsset(asset:LibraryItem){
  localStorage.setItem(key,JSON.stringify([asset,...library().filter(item=>item.id!==asset.id)].slice(0,100)));
}
export async function loadAssets(report:Report){
  const ids=new Set(report.blocks.flatMap(b=>b.asset?[b.asset.id]:[]));
  const assets=new Map<string,BufferGeometry>();
  for(const id of ids){
    if(!/^[a-f0-9]{64}$/.test(id))throw new Error("Invalid asset ID");
    const gltf=await new GLTFLoader().loadAsync(meshApi+"/"+id);
    const mesh=gltf.scene.getObjectByProperty("isMesh",true);
    if(!(mesh instanceof Mesh))throw new Error("Missing mesh geometry");
    if(!mesh.geometry.attributes.normal)mesh.geometry.computeVertexNormals();
    assets.set(id,mesh.geometry);
    mesh.material.dispose();
  }
  return assets;
}

type Block=Report["blocks"][number];
const preferenceKey="jarvis.mesh.preferences.v1";
const normalized=(name:string)=>name.toLowerCase().trim().replace(/\s+/g," ");
function preferences():Map<string,string>{
  try{return new Map(JSON.parse(localStorage.getItem(preferenceKey)??"[]"));}
  catch{return new Map();}
}
export function preferredMesh(name:string){
  return preferences().get(normalized(name));
}
export function preferMesh(name:string,id?:string){
  const saved=preferences();
  if(id)saved.set(normalized(name),id);
  else saved.delete(normalized(name));
  localStorage.setItem(preferenceKey,JSON.stringify([...saved]));
}
export function withAsset(block:Block,value:Asset):Block{
  const first=block.pieces![0];
  return {...block,asset:value,basePieces:block.basePieces??block.pieces,
    pieces:[{...first,shape:"box",finish:"white"}],origin:"Image reconstruction",
    specs:value.faces+" triangles · scaled to first shape"};
}
export function reuseAssets(report:Report):Report{
  if(!report.device||!report.layout)return report;
  const saved=preferences();
  if(!saved.size)return report;
  const items=library();
  const changes=[...(report.changes??[])];
  const blocks=report.blocks.map(block=>{
    if(block.asset||block.origin==="User edited")return block;
    const id=saved.get(normalized(block.name));
    const match=items.find(item=>item.id===id);
    if(!match)return block;
    changes.push("Reused saved mesh for "+block.name);
    return withAsset(block,match);
  });
  return {...report,blocks,changes};
}
