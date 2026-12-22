import {Box3,Euler,Matrix4,Quaternion,Vector3} from "three";
import type {Report} from "@/components/ChipWorkspace";
import type {Piece} from "./device";

type Block=Report["blocks"][number];
type Vec=Piece["center"];
const rad=Math.PI/180;
const rotation=(p:Piece)=>new Quaternion().setFromEuler(new Euler(...p.rotation.map(n=>n*rad) as Vec));
const families=[
  ["camera",/camera|webcam|optical lens/i],["speaker",/speaker|buzzer/i],
  ["display",/screen|display|lcd|oled/i],["motor",/^(?!.*(?:control|driver)).*motor/i],
  ["wheel",/wheel|tyre|tire/i],["battery",/batter(?:y|ies)|lipo/i],
  ["circuit board",/pcb|motherboard|mainboard|circuit board|controller board/i],
  ["fan",/\bfans?\b/i],["antenna",/antenna/i],["button",/button|switch/i],
  ["processor",/processor|\bcpu\b|\bnpu\b/i],["sensor",/sensor/i],
  ["microphone",/microphone|\bmics?\b/i],["charger",/charger/i],["connector",/connector/i],
  ["pump",/\bpump\b/i],["handle",/handle/i],["keyboard",/keyboard/i]
] as const;

function details(block:Block):Piece[]|undefined {
  if(block.pieces?.length!==1||block.asset)return;
  const p=block.pieces[0];
  const kind=families.find(([,test])=>test.test(block.name))?.[0];
  const [w,h,d]=p.size;
  const r=Math.min(w,h);
  const q=rotation(p);
  function local(shape:string,finish:Piece["finish"],offset:Vec,size:Vec,angle:Vec=[0,0,0]):Piece{
    const center=new Vector3(...offset).applyQuaternion(q).add(new Vector3(...p.center)).toArray();
    const e=new Euler().setFromQuaternion(q.clone().multiply(rotation({...p,rotation:angle})));
    return {shape,finish,center,size,rotation:[e.x/rad,e.y/rad,e.z/rad]};
  }
  const disc=(finish:Piece["finish"],z:number,width:number,depth:number)=>
    local("cylinder",finish,[0,0,z],[width,depth,width],[90,0,0]);
  if(kind==="display"&&p.shape==="box"&&w>d*2&&h>d*2)
    return [{...p,finish:"black"},local("box","display",[0,0,d*.5],[w*.96,h*.94,d*.06])];
  if(kind==="camera")return [{...p,finish:"black"},disc("steel",d*.53,r*.88,d*.12),
    disc("black",d*.67,r*.79,d*.2),disc("steel",d*.775,r*.64,d*.03),
    local("ellipsoid","glass",[0,0,d*.79],[r*.57,r*.57,d*.16])];
  if(kind==="speaker")return [{...p,finish:"black"},disc("steel",d*.51,r*.92,d*.045),
    disc("rubber",d*.54,r*.83,d*.06),disc("black",d*.58,r*.36,d*.08)];
  if(kind==="button")return [{...p,finish:"rubber"},local("box",p.finish,[0,0,d*.52],[w*.9,h*.82,d*.22])];
  if(kind==="wheel"||kind==="motor"){
    const wheel=kind==="wheel";
    const diameter=Math.min(w,d);
    return [{...p,shape:"cylinder",finish:wheel?"rubber":"steel"},
      ...[-1,1].flatMap(side=>[
        local("cylinder",wheel?"steel":"copper",[0,side*h*.49,0],[diameter*.68,h*.08,diameter*.68]),
        local("cylinder","black",[0,side*h*.55,0],[diameter*.27,h*.1,diameter*.27])
      ])];
  }
  if(kind==="battery"&&p.shape==="box")return [{...p,finish:"black"},
    ...[-1,1].map(k=>local("box",k===1?"red":"steel",[k*w*.28,h*.51,0],[w*.18,h*.05,d*.4])),
    local("box","gold",[0,0,d*.5],[w*.45,h*.32,d*.02])];
  if(kind==="circuit board"&&h<Math.min(w,d))return [{...p,finish:"green"},
    local("box","black",[0,h*.93,0],[w*.38,h*.86,d*.4]),
    ...[-1,1].flatMap(k=>[-1,0,1].map(j=>local("box","steel",[k*w*.38,h*.75,j*d*.28],[w*.13,h*.5,d*.16])))];
}

function bounds(b:Block){
  const box=new Box3();
  for(const p of b.pieces??[]){
    const transform=new Matrix4().compose(new Vector3(...p.center),rotation(p),new Vector3(...p.size));
    for(let j=0;j<(b.copies??1);j++){
      const pivot=new Matrix4().makeRotationY(j*2*Math.PI/(b.copies??1));
      box.union(new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5)).applyMatrix4(pivot.multiply(transform)));
    }
  }
  return box;
}
function volume(b:Box3){
  const v=b.getSize(new Vector3());
  return v.x*v.y*v.z;
}
const accessory=(b:Block)=>b.accessory||/\b(remote control|accessory|detachable|spare)\b/i.test(b.name);
const body=/body|housing|chassis|enclosure|case|frame|base|shell/i;
const screen=/display|screen|lcd|oled/i;

export function missingLabels(report:Report,query:string){
  const clauses=query.split(/[,.;]|\b(?:and|with|plus|but)\b/i);
  return families.filter(([,test])=>clauses.some(s=>test.test(s)&&
    !/\b(no|without|omit|exclude|excluding|remove|not)\b/i.test(s))&&
    !report.blocks.some(b=>test.test(b.name))).map(([name])=>name);
}

export function inspectAssembly(report:Report,query:string){
  const issues:string[]=[];
  if(!report.device)return issues;
  const boxes=report.blocks.map(bounds);
  for(const part of missingLabels(report,query))issues.push("Requested part without a matching label · "+part);
  report.blocks.forEach((b,i)=>{
    const a=boxes[i];
    if(b.copies!>1&&b.pieces?.every(p=>Math.hypot(p.center[0],p.center[2])<.001))
      issues.push("Radial copies share a center · "+b.name);
    if(accessory(b)||b.internal||body.test(b.name)||b.copies!==1)return;
    for(let j=0;j<i;j++){
      const other=report.blocks[j];
      if(other.internal||accessory(other)||body.test(other.name)||other.copies!==1)continue;
      const overlap=volume(a.clone().intersect(boxes[j]));
      if(overlap>.65*Math.min(volume(a),volume(boxes[j])))issues.push("Possible overlap · "+other.name+" / "+b.name);
    }
  });
  return issues;
}

// For rectangular control panels reserve a non-overlapping row below the display.
// Keep this conditional on structural features rather than product names.
function fitPanel(blocks:Block[],main:number,changes:string[]){
  const housing=blocks[main];
  const simple=(b:Block)=>b.copies===1&&b.pieces?.length===1&&!b.asset&&b.pieces[0].rotation.every(a=>a===0);
  if(!simple(housing)||!body.test(housing.name))return false;
  const base=housing.pieces![0];
  const [w,h,d]=base.size;
  const [x,y,z]=base.center;
  const panel=blocks.find(b=>b!==housing&&simple(b)&&screen.test(b.name));
  const controls=blocks.filter(b=>b!==housing&&b!==panel&&simple(b)&&!accessory(b)&&
    /speaker|button|camera|microphone|dial|switch|keypad|knob|webcam|indicator/i.test(b.name));
  if(!panel||!controls.length||base.shape!=="box"||d>Math.min(w,h)*.85||Math.min(w,h,d)<.2)return false;
  const display=panel.pieces![0];
  if(display.size[0]<.4*w||display.size[2]>.55*display.size[1])return false;
  const t=Math.min(w,h,d)*.04;
  const row=Math.min(.34*h,Math.max(.16*h,...controls.map(b=>b.pieces![0].size[1]+2*t)));
  const height=h-row-2*t;
  const scale=Math.min(1,(w-2*t)/display.size[0],height/display.size[1]);
  const depth=Math.min(display.size[2],t);
  const front=z+d/2;
  display.size=[display.size[0]*scale,display.size[1]*scale,depth];
  display.center=[x,y+row/2,front+depth/2];
  const cell=w/controls.length;
  controls.forEach((b,i)=>{
    const p=b.pieces![0];
    const circular=/camera|speaker|dial|knob|indicator/i.test(b.name);
    const ratio=Math.min(1,cell*.84/p.size[0],row*.78/p.size[1]);
    const diameter=Math.min(p.size[0],p.size[1])*ratio;
    const depth=Math.min(p.size[2],1.6*t);
    p.center=[x-w/2+(i+.5)*cell,y-h/2+row/2,front+depth/2];
    p.size=circular?[diameter,diameter,depth]:[p.size[0]*ratio,p.size[1]*ratio,depth];
    p.shape="box";
    b.origin="Aligned to control panel";
  });
  const shell=(center:Vec,size:Vec):Piece=>({...base,center,size});
  housing.pieces=[...[-1,1].flatMap(k=>[
    shell([x,y,z+k*(d-t)/2],[w,h,t]),
    shell([x+k*(w-t)/2,y,z],[t,h,d-2*t]),
    shell([x,y+k*(h-t)/2,z],[w-2*t,t,d-2*t])
  ])];
  housing.origin="Hollow enclosure";
  panel.origin="Aligned to control panel";
  const inside=blocks.filter(b=>b!==housing&&b!==panel&&!controls.includes(b)&&simple(b)&&
    /battery|mainboard|circuit board|motherboard|processor|\bpcb\b/i.test(b.name));
  const bay=(w-2*t)/inside.length;
  inside.forEach((b,i)=>{
    const p=b.pieces![0];
    if(p.size[0]>bay*.94||p.size[1]>h-3*t||p.size[2]>d-3*t)return;
    p.center=[x-w/2+t+bay*(i+.5),y,z-d/2+t+p.size[2]/2];
    if(/battery/i.test(b.name)&&p.shape==="cylinder"&&p.size[0]!==p.size[2])p.shape="box";
    b.internal=true;
    b.origin="Mounted inside enclosure";
  });
  for(const b of [housing,panel,...controls])b.specs="Relative layout · "+b.pieces!.length+" shape(s)";
  changes.push("Hollowed "+housing.name+" and fitted "+panel.name+" with "+controls.length+" front controls");
  return true;
}

// Move only isolated, single-instance components. Require a shared footprint
// on two axes. Preserve assemblies, intentionally separate accessories and edits.
export function assemble(source:Report):Report{
  if(!source.device||source.layout||source.blocks.some(b=>b.origin==="User edited")||!source.blocks.length)return source;
  const blocks=structuredClone(source.blocks);
  const changes:string[]=[];
  const boxes=blocks.map(bounds);
  const order=blocks.map((_,i)=>i).filter(i=>!accessory(blocks[i])).sort((a,b)=>volume(boxes[b])-volume(boxes[a]));
  const main=order[0];
  if(main===undefined)return source;
  const base=boxes[main], span=base.getSize(new Vector3());
  const eps=span.length()*.001;
  let count=blocks.reduce((n,b)=>n+b.pieces!.length*b.copies!,0);
  const fitted=count<=507&&fitPanel(blocks,main,changes);
  if(fitted){
    count+=5;
    blocks.forEach((b,i)=>boxes[i]=bounds(b));
  }
  for(const i of order){
    const block=blocks[i];
    const box=boxes[i];
    const size=box.getSize(new Vector3());
    const before=box.getCenter(new Vector3());
    const delta=new Vector3();
    if(!fitted&&i!==main&&block.copies===1&&!block.internal){
      if(body.test(blocks[main].name)&&screen.test(block.name)&&size.z<Math.min(size.x,size.y)*.4&&
        size.x<=span.x&&size.y<=span.y&&size.x>=.5*span.x&&size.y>=.4*span.y&&span.z<span.x*.5){
        delta.x=Math.max(base.min.x-box.min.x,Math.min(0,base.max.x-box.max.x));
        delta.y=Math.max(base.min.y-box.min.y,Math.min(0,base.max.y-box.max.y));
        delta.z=base.max.z-box.min.z;
      }else if(!order.some(j=>i!==j&&boxes[j].intersectsBox(box))){
        let best=span.length()*.22;
        for(const j of order){
          if(j===i||volume(boxes[j])<volume(box))continue;
          const target=boxes[j];
          const gap=target.clampPoint(before,new Vector3()).sub(before);
          gap.set(...gap.toArray().map((v,k)=>Math.sign(v)*Math.max(0,Math.abs(v)-size.getComponent(k)/2)) as Vec);
          if(gap.toArray().filter(v=>Math.abs(v)>eps).length===1&&gap.length()<best){
            best=gap.length();delta.copy(gap);
          }
        }
      }
      if(delta.length()>eps){
        block.pieces!.forEach(p=>p.center=new Vector3(...p.center).add(delta).toArray());
        box.translate(delta);changes.push("Aligned "+block.name);
        block.origin="Aligned to nearby mount";
      }
    }
    const pieces=details(block);
    if(pieces&&count+(pieces.length-1)*block.copies!<=512){
      count+=(pieces.length-1)*block.copies!;
      block.pieces=pieces;
      block.origin="Local component library";
      block.specs=block.copies+" instance(s) · "+pieces.length+" shapes per instance";
      changes.push("Detailed "+block.name);
    }
  }
  return {...source,blocks,layout:"assembly-v1",original:source,changes};
}

type Face="front"|"back"|"left"|"right"|"top"|"bottom";
type Suggestion={needed:false}|{needed:true;mount:number;face:Face;part:Block};
const faces:Record<Face,[number,number]>={front:[2,1],back:[2,-1],left:[0,-1],right:[0,1],top:[1,1],bottom:[1,-1]};

export function inventory(report:Report){
  return report.blocks.map(b=>({name:b.name,size:bounds(b).getSize(new Vector3()).toArray().map(n=>Number(n.toPrecision(6)))}));
}

// Search the proposed face only. Changing a connector's side silently could
// make an otherwise sensible design unusable. Existing parts never move.
export function placeSuggestion(report:Report,proposal:Suggestion){
  if(!proposal.needed)throw new Error("No additional component identified.");
  const {mount,face,part}=proposal;
  const target=report.blocks[mount];
  if(!report.device||!target||!Object.hasOwn(faces,face)||part.copies!==1||!part.pieces?.length)
    throw new Error("Invalid mount or component geometry.");
  if(report.blocks.some(b=>b.name.trim().toLowerCase()===part.name.toLowerCase().trim()))
    throw new Error("This component is already present.");
  const count=report.blocks.reduce((n,b)=>n+b.pieces!.length*b.copies!,0);
  if(report.blocks.length>=24||count+part.pieces.length>512)throw new Error("Assembly size limit reached.");
  const [normal,sign]=faces[face];
  const u=(normal+1)%3,v=(normal+2)%3;
  // Mount a single round capsule by its flat end rather than its curved side.
  const first=part.pieces[0];
  const local:Piece[]=part.pieces.length===1&&first.shape==="cylinder"&&
    first.rotation.every(angle=>angle===0)&&/mic(rophone)?|button|camera|speaker|lens|knob/i.test(part.name)
    ? [{...first,rotation:normal===2?[90*sign,0,0]:normal===0?[0,0,-90*sign]:[0,0,0]}]
    : part.pieces;
  const candidate=bounds({...part,pieces:local});
  const size=candidate.getSize(new Vector3());
  const center=candidate.getCenter(new Vector3());
  const obstacles=report.blocks.flatMap(b=>b.pieces!.flatMap(p=>
    Array.from({length:b.copies!},(_,j)=>{
      const transform=new Matrix4().compose(new Vector3(...p.center),rotation(p),new Vector3(...p.size));
      const pivot=new Matrix4().makeRotationY(j*2*Math.PI/b.copies!);
      return {block:b,box:new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5)).applyMatrix4(pivot.multiply(transform))};
    })));
  const outer=bounds(target);
  const edge=(box:Box3)=>(sign>0?box.max:box.min).getComponent(normal);
  const area=(box:Box3)=>{const s=box.getSize(new Vector3());return s.getComponent(u)*s.getComponent(v);};
  const mounts=obstacles.filter(o=>o.block===target&&Math.abs(edge(o.box)-edge(outer))<1e-6)
    .sort((a,b)=>area(b.box)-area(a.box));
  const offset=[0,-.25,.25,-.5,.5,-.75,.75,-.92,.92,-1,1];
  for(const {box} of mounts){
    const slack=box.getSize(new Vector3()).sub(size).multiplyScalar(.5);
    if(slack.getComponent(u)<0||slack.getComponent(v)<0)continue;
    const samples=offset.flatMap(a=>offset.map(b=>[a,b]));
    samples.sort(([a,b],[c,d])=>Math.max(Math.abs(a),Math.abs(b))-Math.max(Math.abs(c),Math.abs(d)));
    for(const [a,b] of samples){
      const pos=box.getCenter(new Vector3());
      pos.setComponent(normal,edge(box)+sign*size.getComponent(normal)*.5);
      pos.setComponent(u,pos.getComponent(u)+a*slack.getComponent(u));
      pos.setComponent(v,pos.getComponent(v)+b*slack.getComponent(v));
      const delta=pos.sub(center);
      const placed=candidate.clone().translate(delta);
      if(obstacles.some(o=>volume(placed.clone().intersect(o.box))>1e-8))continue;
      const pieces=local.map(p=>({...p,center:new Vector3(...p.center).add(delta).toArray()}));
      if(pieces.some(p=>p.center.some(n=>!Number.isFinite(n)||Math.abs(n)>1000)))continue;
      const added:Block={...part,pieces,evidence:[],origin:"AI addition · check fit",
        specs:pieces.length+(pieces.length===1?" shape · ":" shapes · ")+face+" of "+target.name};
      return {...report,blocks:[...report.blocks,added],changes:[...(report.changes??[]),
        "Added "+part.name+" on "+face+" of "+target.name+" · workflow unchanged"]};
    }
  }
  throw new Error("No clear mounting space for "+part.name+" on the "+face+" of "+target.name+". Try a smaller part or edit the geometry.");
}
