import {loadAssets} from "./component-assets";
import {BufferGeometry,CanvasTexture,RepeatWrapping} from "three";
import {displayTexture} from "./display-texture";
import { Box3, Vector3, BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, Path, Shape, SphereGeometry, TorusGeometry } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import type { Report } from "@/components/ChipWorkspace";

type XYZ=[number,number,number];
const palette={display:"#ffffff",steel:"#99a7b4",black:"#272b32",white:"#ebe9e2",glass:"#325e87",copper:"#dc773b",green:"#177960",blue:"#2261a2",rubber:"#151619",red:"#bd3830",gold:"#e6ae4b"};
export type Piece={shape:string;finish:keyof typeof palette;size:XYZ;center:XYZ;rotation:XYZ};

function geometry(shape:string){
  switch(shape){
    case "ellipsoid":return new SphereGeometry(.5,36,24);
    case "cylinder":return new CylinderGeometry(.5,.5,1,48);
    case "cone":return new ConeGeometry(.5,1,48);
    case "ring":return new TorusGeometry(.41,.09,12,48).rotateX(Math.PI/2).scale(1,1/.18,1);
    case "tube":{
      const wall=new Shape(),hole=new Path();
      wall.absarc(0,0,.5,0,Math.PI*2,false);
      hole.absarc(0,0,.42,0,Math.PI*2,true);
      wall.holes.push(hole);
      return new ExtrudeGeometry(wall,{depth:1,bevelEnabled:false,curveSegments:24}).center().rotateX(-Math.PI/2);
    }
    case "blade":{
      const blade=new Shape();
      blade.moveTo(-.5,0);
      blade.bezierCurveTo(-.42,-.7,.22,-.45,.5,0);
      blade.bezierCurveTo(.42,.7,-.22,.45,-.5,0);
      const g=new ExtrudeGeometry(blade,{depth:1,bevelEnabled:false}).rotateX(-Math.PI/2).center();
      g.computeBoundingBox();
      return g.scale(1,1,1/(g.boundingBox!.max.z*2));
    }
    case "box":return new RoundedBoxGeometry(1,1,1,2,.045);
    default:return new BoxGeometry();
  }
}

// Tileable microscopic roughness. Brushed metal has directional grain.
function grain(metal:boolean){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext("2d")!;
  let seed=7301;
  for(let y=0;y<128;y++)for(let x=0;x<128;x+=metal?16:1){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const v=145+(seed%110);
    ctx.fillStyle="rgb(255,"+v+",255)";
    ctx.fillRect(x,y,metal?16:1,1);
  }
  const tex=new CanvasTexture(canvas);
  tex.wrapS=tex.wrapT=RepeatWrapping;
  tex.repeat.set(3,3);
  return tex;
}

export function buildDevice(report:Report,spread=false,isolated=-1,assets=new Map<string,BufferGeometry>()){
  const grains=new Map<boolean,CanvasTexture>();
  const root=new Group();
  root.name=report.name;
  const tray=spread && isolated<0;
  report.blocks.forEach((block,i)=>{
    if(isolated>=0 && i!==isolated)return;
    const part=new Group();
    part.name=block.name;

    root.add(part);
    for(const piece of block.pieces!){
      const {finish,center,size,rotation,shape}=piece;
      const metal=["steel","copper","gold"].includes(finish);
      const glass=finish==="glass";
      const material=new MeshPhysicalMaterial({color:palette[finish],metalness:metal?.84:.13,
        roughness:glass?.07:metal?.27:finish==="rubber"?.84:.45,clearcoat:glass?1:0,
        transparent:glass,opacity:glass?.75:1,side:DoubleSide});
      if(finish==="display"){
        material.map=displayTexture(report.layout==="tv-v1");
        material.color.setScalar(.06);
        material.emissiveMap=material.map;
        material.emissive.set("white");
        material.toneMapped=false;
      }
      const replacement=block.asset&&assets.get(block.asset.id);
      if(replacement?.attributes.color){
        material.vertexColors=true;
      }
      if(!glass&&finish!=="display"&&!replacement){
        if(!grains.has(metal))grains.set(metal,grain(metal));
        material.metalnessMap=material.roughnessMap=grains.get(metal)!;
        material.roughness*=1.2;
      }
      const geo=replacement?replacement.clone():finish==="display"&&shape==="box"?new BoxGeometry():geometry(shape);
      const count=tray?1:block.copies!;
      for(let j=0;j<count;j++){
        const pivot=new Group();
        pivot.rotation.y=j*2*Math.PI/count;
        const mesh=new Mesh(geo,material);
        mesh.position.set(...center);
        mesh.rotation.set(rotation[0]*Math.PI/180,rotation[1]*Math.PI/180,rotation[2]*Math.PI/180);
        mesh.scale.set(...size);
        mesh.userData.component=i;
        pivot.add(mesh);
        part.add(pivot);
      }
    }
  });
  if(tray){
    const cols=Math.ceil(Math.sqrt(root.children.length));
    root.children.forEach((part,i)=>{
      part.rotation.set(.42,-.38,0);
      const bounds=new Box3().setFromObject(part);
      const center=bounds.getCenter(new Vector3());
      const scale=1.45/bounds.getSize(new Vector3()).length();
      const cell=new Vector3((i%cols)*2,-Math.floor(i/cols)*2,0);
      part.scale.setScalar(scale);
      part.position.copy(cell).sub(center.multiplyScalar(scale));
      part.userData.anchor=cell;
    });
  }
  return root;
}

export function disposeDevice(root:Group){
  root.traverse(obj=>{if(obj instanceof Mesh){obj.geometry.dispose();obj.material.roughnessMap?.dispose();obj.material.map?.dispose();obj.material.dispose();}});
}

export async function saveDevice(report:Report){
  const root=buildDevice(report,false,-1,await loadAssets(report));
  try{
    const data=await new GLTFExporter().parseAsync(root,{binary:true,trs:true});
    if(!(data instanceof ArrayBuffer))throw new Error("GLB export failed");
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([data],{type:"model/gltf-binary"}));
    link.download="concept.glb";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  }finally{disposeDevice(root);}
}
