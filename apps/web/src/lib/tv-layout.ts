import type {Report} from "@/components/ChipWorkspace";
import type {Piece} from "./device";

type Vec=Piece["center"];
const box=(finish:Piece["finish"],center:Vec,size:Vec,angle=0):Piece=>
  ({shape:"box",finish,center,size,rotation:[0,0,angle]});
const disc=(finish:Piece["finish"],center:Vec,d:number):Piece=>
  ({shape:"cylinder",finish,center,size:[d,.34,d],rotation:[90,0,0]});

export function tvLayout(source:Report,query:string):Report {
  if(!source.device||source.layout||source.blocks.some(b=>b.origin==="User edited"))return source;
  const tv=/\b(?:smart\s*)?(?:tv|television)\b/i;
  const names=source.blocks.map(b=>b.name);
  if(!tv.test(source.name+" "+query) ||
    !names.some(n=>/screen|display|panel/i.test(n)) ||
    !names.some(n=>/body|housing|chassis|speaker|audio|main\s*board|motherboard|enclosure|frame/i.test(n)) ||
    /(?:remote|bracket|stand|controller|soundbar|box|stick|mount|adapter|chip|board)\s+for\b|\btv\s+(?:remote|stick|box|stand|bracket|mount|controller)\b/i.test(query))return source;

  const blocks:Report["blocks"]=[];
  const used=new Set<number>();
  function add(match:RegExp,name:string,role:string,pieces:Piece[],internal=false,accessory=false){
    const index=names.findIndex((n,i)=>!used.has(i)&&match.test(n));
    const original=source.blocks[index];
    if(original)used.add(index);
    return blocks.push({name:original?.name??name,role,inputs:original?.inputs??"",outputs:original?.outputs??"",
      specs:name+" · relative dimensions",evidence:[],origin:original?"Fitted to TV layout":"Added by TV layout",
      copies:1,pieces,internal,accessory})-1;
  }
  // Front is +Z. The panel, backplane and rear shell share one center line.
  const width=96, height=width*9/16;
  add(/body|housing|chassis|enclosure|frame|bezel/i,"TV body","Supports the display and encloses the electronics.",[
    box("black",[0,0,0],[width+2,height+2,1.6]),
    box("black",[0,-7,-4.4],[76,36,.6]),
    ...[-1,1].flatMap(k=>[box("black",[37.7*k,-7,-2.45],[.6,35,3.3]),
      box("black",[0,-7+k*17.7,-2.45],[76,.6,3.3])]),
    box("steel",[0,-27.62,.86],[96,.28,.2]),disc("red",[44,-27.3,.85],.35)
  ]);
  const screen=add(/screen|display|panel/i,"Display","Shows video and the smart TV interface.",[
    box("display",[0,0,.92],[width,height,.24])
  ]);
  add(/motherboard|main\s*board|logic board/i,"Mainboard","Connects processing, audio and display electronics.",[
    box("green",[-13,-6,-1.04],[26,21,.48]),
    ...[-1,1].flatMap(k=>[-1,0,1].map(j=>box("black",[-13+9*k,-6+j*5,-1.7],[3,4,.84]))),
    box("gold",[-13,3,-1.45],[11,1,.4])
  ],true);
  const ai=/\bai\b|artificial intelligence|neural|npu/i.test(query+" "+source.name+" "+names.join(" "));
  const processor=add(/processor|soc|npu|neural|chipset|\bai\b/i,ai?"AI processor":"Video processor",
    ai?"The proposed NPU assists with upscaling and noise reduction before display.":"Decodes video for the display.",[
      box("black",[-13,-6,-1.92],[10,10,1.28]),box("steel",[-13,-6,-2.74],[8,8,.36]),
      ...Array.from({length:7},(_,i)=>box("steel",[-16+i,-6,-3.28],[.43,7,.72]))
    ],true);
  add(/power|psu/i,"Power supply","Provides regulated power to the TV electronics.",[
    box("green",[17,-6,-1.04],[22,20,.48]),box("gold",[17,-5,-2.43],[7,7,2.3]),
    ...[11,23].flatMap(x=>[-12,-6,0].map(y=>box("black",[x,y,-2.38],[3,4,2.2])))
  ],true);
  add(/speaker|audio|sound/i,"Stereo speakers","Reproduce left and right audio channels.",
    [-1,1].flatMap(k=>[box("rubber",[23*k,-20,-2.3],[24,6,3]),
      ...[-6,0,6].map(dx=>disc("steel",[23*k+dx,-20,-3.91],4.5))]),true);
  const input=add(/hdmi|input|ports|connectivity|wi-?fi|network/i,"Input board","Receives media for decoding and playback.",[
    box("green",[-32,-5,-1.1],[8,18,.6]),
    ...[-11,-5,1].flatMap(y=>[box("steel",[-33,y,-2.65],[5,2.6,2.5]),box("rubber",[-33,y,-3.95],[4,1.5,.2])])
  ],true);
  if(/bracket|wall.mount|vesa/i.test(query+" "+names.join(" ")))add(/bracket|mount|vesa/i,"Mounting bracket","Provides rear attachment points.",[
    ...[-1,1].flatMap(k=>[box("black",[14*k,-7,-5.25],[3,24,1.1]),
      ...[-1,1].map(j=>disc("steel",[14*k,-7+10*j,-5.9],1.3))])
  ]);
  if(!/wall.mount|without (?:a )?stand|no stand/i.test(query))add(/stand|feet|base/i,"Stand","Supports the panel on two feet.",
    [-1,1].flatMap(k=>[box("black",[33*k,-30,-.4],[1.8,7,3],k*27),
      box("black",[35*k,-33,0],[9,1,16]),box("steel",[35*k,-33,8],[8,.45,.1])]));
  if(!/no remote|without (?:a )?remote/i.test(query))add(/remote/i,"Remote control","Sends user commands to the TV.",[
    box("black",[55,-18,1],[7,30,2]),disc("red",[53.4,-6,2.06],1.3),
    disc("steel",[55,-13,2.06],5),disc("black",[55,-13,2.32],3.5),
    ...[-1,1].flatMap(k=>[-19,-23,-27].map(y=>box("rubber",[55+k*1.4,y,2.15],[1.9,2,.4])))
  ],false,true);
  const extra=names.filter((_,i)=>!used.has(i));
  return {...source,layout:"tv-v1",original:source,blocks,flow:[input,processor,screen],
    overview:"16:9 television with rear electronics. Select an internal component to see through the housing.",
    limits:"Illustrative assembly in relative units. The home screen is a texture. No firmware or AI inference is running."+
      (extra.length?" Unplaced parts in original draft: "+extra.join(", ")+".":"")};
}
