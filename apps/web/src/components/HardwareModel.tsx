import {Fragment} from "react";
import {RoundedBox} from "@react-three/drei";
import type {Hardware} from "@/lib/hardware";

const dark="#161921",steel="#b4bdc4",gold="#efb556",board="#103e41";
const range=(n:number)=>Array.from({length:n},(_,i)=>i);
type XYZ=[number,number,number];
function box(pos:XYZ,size:XYZ,color=dark,metal=.24,radius=0){
  const finish=<meshStandardMaterial color={color} roughness={metal>.6?.28:.49} metalness={metal}/>;
  return radius ? <RoundedBox args={size} radius={radius} smoothness={2} position={pos} castShadow receiveShadow>{finish}</RoundedBox>:
    <mesh position={pos} castShadow receiveShadow><boxGeometry args={size}/>{finish}</mesh>;
}
function disc(y:number,r:number,h:number,color=dark,metal=.6){
  return <mesh position={[0,y,0]} castShadow receiveShadow>
    <cylinderGeometry args={[r,r,h,48]}/><meshStandardMaterial color={color} metalness={metal} roughness={.31}/>
  </mesh>;
}
function ring(y:number,r:number,t:number,color:string){
  return <mesh position={[0,y,0]} rotation={[-Math.PI/2,0,0]}>
    <torusGeometry args={[r,t,10,56]}/><meshStandardMaterial color={color} roughness={.22} metalness={.86}/>
  </mesh>;
}
function Camera(){
  return <>
    {box([0,.04,0],[.87,.08,.87],dark,.24,.045)}
    {disc(.133,.404,.11,"#30343b")}
    {disc(.26,.356,.18)}
    {range(4).map(i=><Fragment key={i}>{ring(.195+i*.038,.353,.013,"#353944")}</Fragment>)}
    {disc(.366,.38,.072,"#12151b")}
    {ring(.404,.363,.011,steel)}
    {ring(.403,.308,.016,"#363842")}
    {disc(.407,.283,.012,"#0b1523")}
    {ring(.417,.243,.009,"#36769a")}
    {disc(.424,.18,.015,"#02060e")}
    <mesh position={[0,.431,0]} scale={[1,.24,1]}>
      <sphereGeometry args={[.232,48,32]}/>
      <meshPhysicalMaterial color="#123777" transparent opacity={.66} roughness={.08} metalness={.34}
        clearcoat={1} clearcoatRoughness={.035} iridescence={.9} iridescenceIOR={1.65}/>
    </mesh>
    {[-1,1].flatMap(x=>[-1,1].map(z=><group key={x+":"+z} position={[x*.36,0,z*.36]}>
      {disc(.085,.033,.014,steel)}{box([0,.093,0],[.047,.002,.009])}
    </group>))}
  </>;
}
function Pins({count=9}:{count?:number}){
  return <>{range(4).map(i=><group rotation={[0,i*Math.PI/2,0]} key={i}>
    {range(count).map(j=><Fragment key={j}>{box([.392,.034,(j-(count-1)/2)*.6/count],[.13,.065,.32/count],steel,.8)}</Fragment>)}
  </group>)}</>;
}
function Part({kind}:{kind:Hardware}){
  switch(kind){
    case "Camera":return <Camera/>;
    case "Radio module":return <>
      {box([0,.028,0],[.82,.056,.91],"#112c47")}
      {box([0,.115,.127],[.735,.135,.592],steel,.82,.026)}
      {range(6).map(i=><Fragment key={i}>
        {box([-.324+i*.118,.06,-.307],[.022,.008,.19],gold,.78)}
        {box([-.265+i*.118,.06,i%2?-.391:-.223],[.131,.008,.022],gold,.78)}
      </Fragment>)}
      {[-1,1].map(k=><group key={k}>{range(8).map(i=><Fragment key={i}>{box([.41*k,.039,-.145+i*.08],[.045,.082,.042],gold,.8)}</Fragment>)}</group>)}
      {box([0,.184,.13],[.3,.004,.025],"#62747b")}
      {box([0,.184,.2],[.19,.004,.02],"#62747b")}
    </>;
    case "Power regulator":return <>
      <group position={[-.117,0,-.095]}>
        {box([0,.055,0],[.565,.11,.565],"#2c3036",.4,.035)}
        {disc(.187,.13,.16,"#33353a")}
        {range(5).map(i=><Fragment key={i}>{ring(.12+i*.033,.202,.021,"#e67832")}</Fragment>)}
        {disc(.273,.144,.04,"#444650")}
      </group>
      {[-.27,.09].map(x=><group key={x} position={[x,0,.32]}>
        {disc(.121,.126,.242,"#202227")}{disc(.246,.119,.022,steel,.85)}
        {box([0,.258,0],[.16,.002,.01])}{box([0,.258,0],[.01,.002,.16])}
      </group>)}
      {range(4).map(i=><group position={[.319,0,i*.192-.312]} key={i}>
        {box([0,.06,0],[.206,.12,.108],steel,.8)}{box([0,.061,0],[.118,.125,.111],"#c59866")}
      </group>)}
    </>;
    case "Memory":return <>{[-1,1].map(k=><group key={k} position={[k*.225,0,0]}>
      {box([0,.066,0],[.382,.132,.77],"#21232a",.16,.018)}
      {range(5).map(i=><Fragment key={i}>{box([0,.133,i*.044-.12],[.19-i*.017,.003,.014],"#858b90")}</Fragment>)}
      <group position={[-.134,0,.31]}>{disc(.134,.021,.004,steel)}</group>
    </group>)}</>;
    case "USB connector":return <>
      {[-1,1].map(k=><Fragment key={k}>
        {box([0,.18+k*.148,0],[.86,.044,.72],steel,.87)}
        {box([k*.411,.18,0],[.038,.28,.72],steel,.87)}
      </Fragment>)}
      {box([0,.18,-.32],[.78,.26,.08])}
      {box([0,.138,.01],[.675,.06,.654],"#103570")}
      {range(10).map(i=><Fragment key={i}>{box([-.27+i*.06,.17,.22],[.029,.006,.21],gold,.8)}</Fragment>)}
    </>;
    case "Pin header":return <>{[-1,1].map(k=><group key={k} position={[0,0,k*.115]}>
      {box([0,.078,0],[.916,.156,.214])}
      {range(4).map(i=><Fragment key={i}>{box([-.337+i*.225,.23,0],[.055,.44,.055],gold,.89)}</Fragment>)}
    </group>)}</>;
    case "Oscillator":return <>
      {box([0,.04,0],[.81,.08,.53])}
      {box([0,.129,0],[.75,.16,.465],steel,.86,.07)}
    </>;
    case "Microphone":case "Sensor":return <>
      <Pins count={4}/>{box([0,.085,0],[.72,.16,.72],kind==="Sensor"?dark:steel,.69,.026)}
      {kind==="Sensor"?box([0,.172,0],[.435,.027,.435],"#214674",.72):disc(.166,.078,.006,"#07090c")}
    </>;
    default:return <>
      <Pins/>{box([0,.07,0],[.738,.125,.738],kind==="Processor"?board:dark,.21,.014)}
      {kind==="Processor"&&box([0,.155,0],[.615,.065,.615],steel,.8,.023)}
      {kind==="Image processor"&&<>
        {box([0,.146,0],[.56,.03,.56],"#c89e55",.8)}
        {box([0,.174,0],[.523,.038,.523],"#303e68",.82,.012)}
        {range(6).map(i=><Fragment key={i}>{box([-.191+i*.076,.195,0],[.065,.005,.453],i%2?"#51688d":"#405479",.71)}</Fragment>)}
      </>}
      {kind==="Accelerator"&&range(9).map(i=><Fragment key={i}>{box([-.28+i*.07,.215,0],[.038,.17,.61],"#556571",.87)}</Fragment>)}
      <group position={[-.315,0,.315]}>{disc(.135,.022,.005,gold)}</group>
    </>;
  }
}

export default function HardwareModel({kind,size,active}:{kind:Hardware;size:number;active:boolean}){
  return <group scale={size}>
    <Part kind={kind}/>
    {active&&range(4).map(i=><group key={i} rotation={[0,i*Math.PI/2,0]}>
      {box([.487,.007,.34],[.018,.014,.31],"#ffae16")}
      {box([.34,.007,.487],[.31,.014,.018],"#ffae16")}
    </group>)}
  </group>;
}
