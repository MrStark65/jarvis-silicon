import {useState} from "react";
import type {Report} from "./ChipWorkspace";

type Summary={solids:number;skipped:number[][];invalid:number[][];conflicts:number[][]};
export default function SolidReview({report}:{report:Report}){
  const [scale,setScale]=useState("1");
  const [result,setResult]=useState<{source:Report;scale:string;summary:Summary}>();
  const summary=result?.source===report&&result.scale===scale?result.summary:undefined;
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function run(exportStep:boolean){
    setBusy(true);setMessage("");
    try{
      const blocks=report.blocks.map(b=>({copies:b.copies,asset:!!b.asset,pieces:b.pieces!.map(p=>({...p,finish:p.finish==="display"?"black":p.finish}))}));
      const res=await fetch((process.env.NEXT_PUBLIC_API_URL||"http://localhost:8001")+"/api/v1/chips/solids?export="+exportStep,{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({scale:Number(scale),blocks})});
      if(!res.ok){
        const data=await res.json();
        throw new Error(typeof data.detail==="string"?data.detail:"Check scale and geometry limits.");
      }
      if(!exportStep)setResult({source:report,scale,summary:await res.json()});
      else{
        const link=document.createElement("a");
        link.href=URL.createObjectURL(await res.blob());link.download="assembly.step";link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      }
    }catch(error){setMessage(error instanceof Error?error.message:"Unable to run CadQuery.");}
    finally{setBusy(false);}
  }
  const name=(id:number)=>report.blocks[id].name;
  return <section className="mt-4 border-t border-zinc-700 pt-3">
    <p className="font-semibold">CadQuery · solid intersections</p>
    <p className="my-2 text-zinc-400">Confirm the scale. Checks use sharp boxes and nominal solids across component groups. Intentional fits can overlap. This does not test tolerances, loads or electrical behavior.</p>
    <div className="flex flex-wrap items-center gap-3">
      <label>mm per unit <input className="w-24 rounded bg-zinc-900 p-2" type="number" min=".01" max="1000" step="any" disabled={busy} value={scale} onChange={e=>setScale(e.target.value)}/></label>
      <button className="text-amber-300" disabled={busy||Number(scale)<.01||Number(scale)>1000} onClick={()=>run(false)}>Check solids</button>
      {summary&&!summary.skipped.length&&!summary.invalid.length&&<button disabled={busy} className="text-amber-300" onClick={()=>run(true)}>Export nominal STEP</button>}
    </div>
    <p role="status">{busy?"Running CadQuery…":message}</p>
    {summary&&<div className="max-h-48 overflow-auto">
      <p>{summary.solids} valid solids · {summary.conflicts.length} intersections · {summary.skipped.length} unsupported shapes · {summary.invalid.length} invalid solids</p>
      {summary.skipped.map(([i,j])=><p key={i+"-"+j}>Skipped {name(i)} · {report.blocks[i].asset?"mesh":report.blocks[i].pieces![j].shape} #{j+1}</p>)}
      {summary.invalid.map(([i,j,k])=><p key={i+"-"+j+"-"+k}>Invalid {name(i)} · shape {j+1} · copy {k+1}</p>)}
      {summary.conflicts.map(([i,j,v],n)=><p className="text-amber-300" key={n}>{name(i)} / {name(j)} · {v.toPrecision(4)} mm³</p>)}
    </div>}
  </section>;
}
