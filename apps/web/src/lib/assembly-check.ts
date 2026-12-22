import {Box3,Mesh,Vector3,type Group} from "three";
import type {Report} from "@/components/ChipWorkspace";

// A gap between world-space bounds is conclusive. Overlap alone cannot prove contact.
export function detachedParts(root:Group,report:Report){
  const shapes:{id:number;bounds:Box3;volume:number}[]=[];
  root.updateMatrixWorld(true);
  root.traverse(obj=>{
    if(!(obj instanceof Mesh))return;
    const id=obj.userData.component;
    if(report.blocks[id].accessory)return;
    const bounds=new Box3().setFromObject(obj);
    const size=bounds.getSize(new Vector3());
    shapes.push({id,bounds,volume:size.x*size.y*size.z});
  });
  if(shapes.length<2)return [];
  shapes.sort((a,b)=>b.volume-a.volume);
  const tolerance=shapes[0].bounds.getSize(new Vector3()).length()*.002;
  for(const shape of shapes)shape.bounds.expandByScalar(tolerance);
  const connected=new Set([shapes[0]]);
  for(const shape of connected){
    for(const other of shapes){
      if(!connected.has(other)&&shape.bounds.intersectsBox(other.bounds))connected.add(other);
    }
  }
  return [...new Set(shapes.filter(s=>!connected.has(s)).map(s=>s.id))];
}
