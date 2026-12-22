import type {Report} from "@/components/ChipWorkspace";
import type {Piece} from "./device";

type Vec = Piece["size"];
type Finish = Piece["finish"];
type Block = Report["blocks"][number];

function shape(shape:string, finish:Finish, center:Vec, size:Vec, rotation:Vec=[0,0,0]):Piece {
  return {shape,finish,center,size,rotation};
}
const box=(finish:Finish,center:Vec,size:Vec,angle=0)=>shape("box",finish,center,size,[0,angle,0]);
const cyl=(finish:Finish,center:Vec,diameter:number,height:number,rotation:Vec=[0,0,0])=>
  shape("cylinder",finish,center,[diameter,height,diameter],rotation);

// One local motor mount in the XZ plane. Three more are quarter turns around Y.
export function quadLayout(source:Report,query:string):Report {
  if(!source.device || source.layout || source.blocks.some(b=>b.origin==="User edited"))return source;
  const description=(source.name+" "+query).toLowerCase();
  if(!/quad[ -]?(copter|rotor)|\bdrone\b/.test(description) ||
     /hexacopter|octocopter|fixed.wing|underwater|helicopter|(six|eight|[68])[ -](rotors|motors)|tricopter|tiltrotor/.test(description))return source;
  if(!/quad[ -]?(copter|rotor)|\bdrone\b/i.test(source.name) &&
     !source.blocks.some(b=>/propeller|rotor|flight controller/i.test(b.name)))return source;
  const names=source.blocks.map(b=>b.name.toLowerCase());
  if(!/quad[ -]?(copter|rotor)/.test(description) &&
    !source.blocks.some(b=>/propeller|motor/i.test(b.name)&&b.copies===4))return source;

  const blocks:Block[]=[];
  const used=new Set<number>();
  const unmatched:string[]=[];
  function add(pattern:RegExp,name:string,role:string,copies:number,pieces:Piece[]){
    const index=names.findIndex((n,i)=>!used.has(i)&&pattern.test(n));
    const original=source.blocks[index];
    if(original)used.add(index);
    const id=blocks.length;
    blocks.push({name:original?.name??name,role:original?.role||role,inputs:original?.inputs||"",
      outputs:original?.outputs||"",specs:`${copies} × ${name} · relative dimensions`,evidence:[],
      origin:original?"Fitted to quadcopter layout":"Added by quadcopter layout",copies,pieces});
    return id;
  }

  const m=27;
  const radius=Math.SQRT2*m;
  const armStart=8;
  const mid=(radius+armStart)/2/Math.SQRT2;
  const diameter=43;
  add(/frame|body|chassis|fuselage/,"Frame","Holds the electronics between two horizontal plates.",1,[
    box("black",[0,0,0],[21,1.4,31]),box("black",[0,7.7,0],[20,1.4,30]),
    ...[-1,1].flatMap(x=>[-1,1].flatMap(z=>[
      cyl("gold",[9*x,3.85,13*z],1.5,6.3),cyl("steel",[9*x,8.6,13*z],1.65,.4)
    ]))
  ]);
  add(/arm|boom/,"Arms","Connect the central frame to each motor mount.",4,[
    box("black",[mid,2,mid],[radius-armStart,2.6,4.5],-45),
    cyl("black",[m,2,m],10,2.6),
    box("steel",[mid,3.35,mid],[radius-armStart-8,.1,.32],-45),
    box("red",[m,3.5,m],[6,.4,6],-45)
  ]);
  const motor=add(/^(?!.*(controller|driver|esc)).*(motor|brushless)/,"Brushless motor","Drives the propeller shaft.",4,[
    cyl("steel",[m,3.92,m],8.2,.64),cyl("copper",[m,5.1,m],7.1,1.75),
    cyl("black",[m,7.22,m],8.4,2.6),cyl("red",[m,8.74,m],8.5,.44),
    cyl("steel",[m,9.25,m],6.2,.6),cyl("black",[m,9.95,m],3.9,.8),
    cyl("steel",[m,11,m],1.6,2.3),
    ...[0,1,2].map(i=>box("black",[m,9.57,m],[5.6,.1,.54],i*60))
  ]);
  const rotor=add(/propeller|rotor|blade/,"Propellers","Rotate above the motor mounts.",4,[
    shape("blade","black",[m,11,m],[diameter,.68,4.6],[0,17,0]),
    cyl("black",[m,11,m],4.3,1.4),cyl("steel",[m,11.9,m],2.5,.55),
    ...[-1,1].map(k=>box("gold",[m+k*18.5,11.36,m-k*5.65],[1.45,.08,1.24],17))
  ]);
  add(/flight|autopilot|controller board|processor|mainboard/,"Flight controller","Processes sensor inputs and generates motor commands.",1,[
    box("green",[0,4.2,0],[15,.75,16]),box("black",[0,5.15,0],[7,1.15,7],45),
    ...[-1,1].flatMap(k=>[-1,0,1].map(i=>box("steel",[6*k,5,5*i],[1.4,.8,2.3])))
  ]);
  const esc=add(/esc|speed control|motor driver/,"ESCs","Regulate motor power.",4,[
    box("green",[15,3.65,15],[10,.7,4.1],-45),
    ...[13,15,17].map(p=>box("black",[p,4.4,p],[2.3,.8,3.4],-45)),
    ...[-1,0,1].map(k=>box(k===0?"copper":"rubber",[21+k*.48,3.64,21-k*.48],[7.5,.56,.52],-45))
  ]);
  const battery=add(/battery|lipo|power pack/,"Battery","Stores energy for the aircraft.",1,[
    box("steel",[0,12,1],[13,7.2,21]),box("black",[0,12,1],[13.3,7.45,19]),
    ...[-1,1].map(k=>box("rubber",[0,12,1+k*6],[13.7,7.9,2.1])),
    box("gold",[0,15.78,1],[8,.12,6]),
    ...[-1,0,1].map(i=>box("black",[0,15.86,1+i*1.4],[5,.06,.58]))
  ]);
  const distribution=add(/distribution|pdb|power management/,"Power distribution board","Distributes battery power.",1,[
    box("green",[0,1.18,0],[14,.94,18]),...[-1,1].map(k=>box("copper",[5*k,1.83,0],[2,.36,15]))
  ]);
  add(/landing|feet|skid/,"Landing gear","Supports the aircraft on the ground.",4,[
    cyl("black",[16,-4,16],1.6,9.4),cyl("rubber",[16,-9.35,16],3,1.4),
    cyl("steel",[16,-.05,16],2.2,1.5)
  ]);
  const wants=(pattern:RegExp)=>pattern.test(description)||names.some(n=>pattern.test(n));
  if(wants(/gps|gnss|navigation/))add(/gps|gnss|navigation/,"GPS","Provides position information.",1,[
    cyl("black",[0,12,-13],1.2,7.2),cyl("black",[0,16,-13],6,1.1),
    box("white",[0,16.96,-13],[4.2,.82,4.2]),cyl("gold",[0,17.42,-13],.75,.1)
  ]);
  if(wants(/camera|gimbal|video|optical|lens/)){
    add(/gimbal|stabiliz/,"Gimbal","Suspends the camera between two pivots.",1,[
      box("black",[0,2,15.5],[12,2.6,4]),
      ...[-1,1].flatMap(k=>[box("black",[5.3*k,-1.3,17],[1.4,7,4.5]),
        cyl("steel",[5.5*k,-3,17],4,2.1,[0,0,90])])
    ]);
    add(/camera|video|optical|lens/,"Camera","Captures images through the front lens.",1,[
      box("black",[0,-3,17],[9,7,6]),cyl("steel",[0,-3,20.5],6.8,1,[90,0,0]),
      cyl("black",[0,-3,22],6.4,2,[90,0,0]),cyl("steel",[0,-3,23],6.05,.25,[90,0,0]),
      cyl("black",[0,-3,23.3],5.7,.4,[90,0,0]),shape("ellipsoid","glass",[0,-3,23.5],[4.8,1.25,4.8],[90,0,0])
    ]);
  }
  if(wants(/antenna|radio|receiver|wireless/))add(/antenna|radio|receiver|wireless/,"Antennas","Provide a radio link.",1,
    [-1,1].flatMap(k=>[cyl("gold",[8*k,9,-12],1.6,2),cyl("rubber",[8*k,14,-12],.93,9)]));
  // Keep unplaced model output available in the original instead of inventing a mount.
  source.blocks.forEach((block,i)=>{if(!used.has(i))unmatched.push(block.name);});
  return {...source,layout:"quad-v1",original:source,blocks,flow:[battery,distribution,esc,motor,rotor],
    overview:"Four-arm X frame with a shared mounting axis for each motor and propeller. Workflow follows the power path.",
    limits:"Illustrative quadcopter layout in relative units. Clearances and materials require engineering validation."+
      (unmatched.length?" Unplaced parts in original draft: "+unmatched.join(", ")+".":"")};
}
