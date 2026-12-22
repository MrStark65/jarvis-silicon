import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from "three";
import { ballCenters, materials, type PackageLayer } from "./package-model";

// Visual surface treatment only. No electrical nets are inferred from the package.
export function finish(layer: PackageLayer, grid?: PackageLayer) {
  const kind = layer.material;
  const die = kind === "silicon";
  const board = kind === "substrate";
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext("2d")!;
  let seed = 35;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function rect(x:number,y:number,w:number,h:number,color:string) {
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
  }
  rect(0,0,1024,1024,board?"#073e32":die?"#191d32":materials[kind].color);
  if (board && grid) {
    // Box bottom UVs run in the opposite depth direction to the top face.
    const sx = 1024/layer.width_mm, sy = 1024/layer.depth_mm;
    for(const [x,y] of ballCenters(grid)){
      const u=512+(grid.x_mm+x-layer.x_mm)*sx;
      const v=512+(grid.y_mm+y-layer.y_mm)*sy;
      for(const [radius, color] of [[.62,"#09291f"],[.55,"#dbad5d"],[.45,"#b89a60"]] as const){
        c.beginPath();
        c.ellipse(u,v,radius*grid.thickness_mm*sx,radius*grid.thickness_mm*sy,0,0,2*Math.PI);
        c.fillStyle=color;
        c.fill();
      }
    }
  } else if (board) {
    // Repeated 45 degree fan-out and plated vias under a translucent mask.
    for(let side=0;side<4;side++){
      c.translate(1024,0); c.rotate(Math.PI/2);
      for(let i=0;i<96;i++){
        const x=84+i*9;
        const shift=(512-x)*.31;
        const y=47+Math.abs(shift)+random()*26;
        const end=340+random()*114;
        c.beginPath(); c.moveTo(x,y); c.lineTo(x,y+48);
        c.lineTo(x+shift,y+48+Math.abs(shift)); c.lineTo(x+shift,end);
        c.strokeStyle=i%5?"#17614a":"#28785b"; c.lineWidth=3; c.stroke();
        for(const [px,py] of [[x,y],[x+shift,end]]){
          c.beginPath(); c.arc(px,py,4,0,Math.PI*2); c.fillStyle="#458368"; c.fill();
          rect(px-2,py-2,4,4,"#052820");
        }
      }
      for(let i=0;i<24;i++){
        const x=68+i*38;
        rect(x,24,19,11,"#03271f"); rect(x+2,26,15,7,"#dba95d");
      }
      rect(18,18,94,3,"#d2dfbb"); rect(18,18,3,94,"#d2dfbb");
      rect(34,42,19,19,"#d7a354"); rect(37,45,13,13,"#ffe290");
    }
    c.fillStyle="#e3e8ce"; c.beginPath(); c.moveTo(68,70);c.lineTo(110,70);c.lineTo(68,112);c.fill();
  } else if(die){
    const colors=["#334468","#51455f","#26445a","#293251","#5a5067","#3c5165","#30526b"];
    for(let x=0;x<4;x++) for(let y=0;y<4;y++){
      c.save(); c.translate(152+x*240,152+y*240); c.scale(x%2?-1:1,y%2?-1:1);
      for(let i=0;i<6;i++) for(let j=0;j<4;j++){
        const u=-116+i*39,v=-116+j*59;
        rect(u,v,36,55,colors[Math.floor(random()*colors.length)]);
        for(let n=0;n<17;n++)rect(u+2,v+2+n*3,31,1,n%4?"#c9dfed55":"#101020");
        rect(u+3,v+4,4,47,"#c28b6666");
      }
      for(let n=0;n<6;n++){
        rect(-114,-110+n*16,102,12,"#151f37");
        rect(-110,-108+n*16,95,2,"#917260");
        rect(5,-110+n*16,102,12,"#19263a");
      }
      rect(-119,-118,2,237,"#bd9566");rect(-118,117,236,1,"#c89d71");
      c.restore();
    }
    for(let s=0;s<4;s++){
      for(let i=0;i<100;i++) rect(14+i*10,9,6,11,"#e8bc81");
      c.translate(1024,0); c.rotate(Math.PI/2);
    }
    const sheen=c.createLinearGradient(0,0,1024,740);
    ["#153a6811","#28a2ae44","#b2588822","#edbf7344","#33468e44"].forEach((v,i)=>sheen.addColorStop(i/4,v));
    c.fillStyle=sheen;c.fillRect(0,0,1024,1024);
  } else if(kind==="copper"){
    for(let i=0;i<1024;i++) rect(0,i,1024,1,random()>.5?"#fff2":"#3111");
  }
  const pixels=c.getImageData(0,0,1024,1024);
  for(let i=0;i<pixels.data.length;i+=4){
    const noise=(random()-.5)*(die?10:28);
    for(let j=0;j<3;j++)pixels.data[i+j]+=noise;
  }
  c.putImageData(pixels,0,0);
  const map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace;
  map.anisotropy=8;
  return new MeshStandardMaterial({map,metalness:die?.62:materials[kind].metalness,
    roughness:die?.29:board?.63:materials[kind].roughness,bumpMap:map,bumpScale:Math.min(layer.width_mm,layer.depth_mm)*(die?.00018:.00045)});
}
