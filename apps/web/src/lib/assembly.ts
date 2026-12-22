import {checkPackage,type Material,type PackageModel,type PackageLayer} from "./package-model";

export type ChipBlock={name:string;role:string;inputs:string;outputs:string;specs:string};
export const exampleBlocks:ChipBlock[]=[
  ["CPU cores","Execute application instructions.","Instructions and operands","Results and control signals"],
  ["GPU","Processes parallel graphics workloads.","Commands and buffers","Rendered pixels"],
  ["NPU","Accelerates neural network inference.","Weights and input tensors","Output tensors"],
  ["SRAM / cache","Keeps frequently accessed data near processors.","Addresses and writes","Cached data"],
  ["Memory controller","Schedules external memory transactions.","Read and write requests","Data and status"],
  ["Power management","Coordinates power states.","Workload and power requests","Power state controls"],
  ["Clock generator","Supplies timing references.","Reference clock","Clock domains"],
  ["I/O controllers","Exchange data with external peripherals.","Interface signals","Data and interrupts"],
  ["Interconnect","Routes transactions between functional blocks.","Requests and data","Responses and data"]
].map(([name,role,inputs,outputs])=>({name,role,inputs,outputs,specs:"Example block · specifications undefined"}));

export function readBlocks(value:unknown):ChipBlock[]{
  if(value===undefined)return [];
  if(!Array.isArray(value)||value.length>64||value.some(b=>!b||!["name","role","inputs","outputs","specs"].every(k=>typeof b[k]==="string")))
    throw new Error("Invalid component list.");
  return value.map(({name,role,inputs,outputs,specs})=>({name,role,inputs,outputs,specs}));
}

export const base:PackageModel={name:"Example · 18 mm BGA", layers:[
  {name:"Substrate",material:"substrate",kind:"solid",width_mm:18,depth_mm:18,thickness_mm:.8,x_mm:0,y_mm:0,z_mm:0},
  {name:"Silicon die",material:"silicon",kind:"solid",width_mm:10,depth_mm:10,thickness_mm:.55,x_mm:0,y_mm:0,z_mm:.8}
]};

// Simplified flip-chip study. Preserve the original footprint and insert a bump gap.
export function assembly(model:PackageModel):PackageModel{
  const board=model.layers.find(l=>l.material==="substrate"&&l.kind==="solid");
  const die=model.layers.find(l=>l.material==="silicon"&&l.kind==="solid");
  if(!board||!die||model.layers.length!==2)throw new Error("Start with one substrate and one silicon die.");
  const w=board.width_mm,d=board.depth_mm,a=die.width_mm,b=die.depth_mm;
  const x=board.x_mm,y=board.y_mm,z=board.z_mm+board.thickness_mm;
  if(Math.min(a,b)<2||Math.min(w-a,d-b)<1.2||x!==die.x_mm||y!==die.y_mm||Math.abs(z-die.z_mm)>.0001)
    throw new Error("Template requires a centered die at least 2 mm wide and deep, seated on the substrate with 0.6 mm clearance per edge.");
  const solid=(name:string,material:Material,width_mm:number,depth_mm:number,thickness_mm:number,z_mm:number,dx=0,dy=0):PackageLayer=>
    ({name,material,kind:"solid",width_mm,depth_mm,thickness_mm,z_mm,x_mm:x+dx,y_mm:y+dy});
  const balls=(name:string,width:number,depth:number,size:number,pitch:number,bottom:number):PackageLayer=>({
    ...solid(name,"solder",width,depth,size,bottom),kind:"bga",pitch_mm:pitch,
    columns:Math.min(24,Math.floor(width/pitch)),rows:Math.min(24,Math.floor(depth/pitch))});
  const top=z+.12+die.thickness_mm;
  const offset=(w+a)/4;
  return checkPackage({name:model.name,layers:[
    board,{...die,z_mm:z+.12},
    balls("Solder balls",w,d,.55,1,board.z_mm-.55),
    balls("Microbumps",a-.5,b-.5,.12,.35,z),
    solid("Underfill · north","epoxy",a,.18,.12,z,0,b/2-.09),
    solid("Underfill · south","epoxy",a,.18,.12,z,0,-b/2+.09),
    solid("Underfill · east","epoxy",.18,b-.36,.12,z,a/2-.09),
    solid("Underfill · west","epoxy",.18,b-.36,.12,z,-a/2+.09),
    ...[-1,1].flatMap((side,i)=>[
      solid("Copper trace "+(i+1),"copper",.08,d*.66,.025,z,side*offset),
      solid("Bond pad "+(i+1),"copper",.42,.6,.025,z+.025,side*offset),
      solid("Capacitor "+(i+1),"ceramic",.35,.55,.25,z+.05,side*offset)
    ]),
    solid("Thermal interface","epoxy",a,b,.065,top),
    solid("Heat spreader / lid","copper",a+.3,b+.3,.55,top+.065)
  ]});
}
