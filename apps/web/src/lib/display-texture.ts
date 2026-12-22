import {CanvasTexture,SRGBColorSpace} from "three";

// A locally drawn home screen, also embedded in the exported GLB.
export function displayTexture(tv=true){
  const canvas=document.createElement("canvas");
  canvas.width=1536;canvas.height=864;
  const ctx=canvas.getContext("2d")!;
  const bg=ctx.createLinearGradient(0,0,1536,864);
  bg.addColorStop(0,"#07132c");bg.addColorStop(.64,"#192768");bg.addColorStop(1,"#030619");
  ctx.fillStyle=bg;ctx.fillRect(0,0,1536,864);
  for(let i=0;i<180;i++){
    const t=i/180;
    ctx.beginPath();ctx.moveTo(360,670+t*220);
    ctx.bezierCurveTo(890,690-t*510,950+t*180,-220+t*1210,1660,100+t*200);
    ctx.lineWidth=3;ctx.strokeStyle="hsla("+(185+t*140)+",92%,65%,.72)";ctx.stroke();
  }
  const shade=ctx.createLinearGradient(0,430,0,840);
  shade.addColorStop(0,"#05071a00");shade.addColorStop(1,"#05071afa");
  ctx.fillStyle=shade;ctx.fillRect(0,430,1536,434);
  function label(text:string,x:number,y:number,size:number,color="#fff"){
    ctx.fillStyle=color;ctx.font="600 "+size+"px Arial";ctx.fillText(text,x,y);
  }
  if(!tv){
    label("JARVIS",80,90,34);label("Connected",1180,90,30,"#84ffdc");
    label("SYSTEM",80,298,24,"#8edfff");label("Ready",74,417,118);
    label("Overview      Controls      Settings",80,754,36);
  }else{
  label("JARVIS",80,90,34);label("Home",350,90,30);label("Live TV        Library        Settings",493,90,30,"#a5b3d9");
  label("AMBIENT   /   01",80,298,24,"#8edfff");label("Aurora",74,417,118);
  label("Light in motion",82,477,36,"#ccd9ff");
  ["Live TV","Cinema","Music","Photos","Inputs"].forEach((text,i)=>{
    const x=78+i*280;
    ctx.fillStyle=["#eeeefa","#5143ac","#a13766","#145579","#2b3452"][i];
    ctx.beginPath();ctx.roundRect(x,642,258,134,20);ctx.fill();
    label(text,x+34,722,36,i?"white":"#10152e");
  });
  }
  const texture=new CanvasTexture(canvas);
  texture.colorSpace=SRGBColorSpace;
  return texture;
}
