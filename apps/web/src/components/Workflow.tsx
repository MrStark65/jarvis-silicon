"use client";
import {choices,identify,type Hardware} from "@/lib/hardware";
import dynamic from "next/dynamic";
import {useState,useMemo,useEffect} from "react";
import {Pause,Play, Sparkles} from "lucide-react";
import type {PackageModel} from "@/lib/package-model";
import type {Report} from "./ChipWorkspace";
const DeviceScene=dynamic(()=>import("./DeviceScene"),{ssr:false});
const Scene=dynamic(()=>import("@/app/model-studio/PackageScene"),{ssr:false});
const hidden=new Set<number>();

function layout(report:Report):PackageModel {
  const columns=Math.ceil(Math.sqrt(report.blocks.length));
  const rows=Math.ceil(report.blocks.length/columns);
  const w=14/columns,d=14/rows;
  return {name:report.name,layers:[
    ...report.blocks.map((b,i)=>({
      name:b.name,kind:"solid" as const,material:"silicon" as const,
      width_mm:w-.14,depth_mm:d-.14,thickness_mm:.48,z_mm:.8,
      x_mm:(i%columns-(Math.min(columns,report.blocks.length-Math.floor(i/columns)*columns)-1)/2)*w,
      y_mm:((rows-1)/2-Math.floor(i/columns))*d
    })),
    {name:"Substrate",kind:"solid",material:"substrate",width_mm:18,depth_mm:18,thickness_mm:.8,x_mm:0,y_mm:0,z_mm:0},
    {name:"BGA",kind:"bga",material:"solder",width_mm:18,depth_mm:18,thickness_mm:.65,x_mm:0,y_mm:0,z_mm:-.65,rows:11,columns:11,pitch_mm:1.4}
  ]};
}
type Advice={change:string;tradeoff:string;test:string};
const control="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm";
export default function Workflow({report,selected,pick,provider,research,studio=false}:{
  report:Report;selected:number;pick:(id:number)=>void;provider:string;research:boolean;studio?:boolean
}){
  const model=useMemo(()=>layout(report),[report]);
  const [overrides,setOverrides]=useState<Record<number,Hardware>>({});
  const models=report.blocks.map((b,i)=>overrides[i]??identify(b.name));
  const [manualXray,setXray]=useState<{id:number;value:boolean}>();
  const xray=manualXray?.id===selected?manualXray.value:!!report.blocks[selected].internal;
  const [gaps,setGaps]=useState<number[]>([]);
  const [solo,setSolo]=useState(false);
  const [exportError,setExportError]=useState(false);
  const [playing,play]=useState(false);
  const [step,setStep]=useState(()=>report.flow.indexOf(selected));
  const [goal,setGoal]=useState("power");
  const [pending,setPending]=useState("");
  const [answers,setAnswers]=useState<Record<string,Advice|string>>({});
  const [revision,reset]=useState(0);
  const [spread,spreadOut]=useState(false);
  const key=selected+"-"+goal;
  const answer=answers[key];
  const block=report.blocks[selected];
  const path=report.flow;
  useEffect(()=>{
    if(!playing)return;
    const timer=setTimeout(()=>{
      if(step+1===path.length){play(false);return;}
      setStep(step+1);
      pick(path[step+1]);
    },2000);
    return ()=>clearTimeout(timer);
  },[playing,step,path,pick]);
  function inspect(id:number,index=path.indexOf(id)){
    if(!report.blocks[id])return;
    play(false);setStep(index);pick(id);
  }
  async function suggest(){
    setPending(key);
    try{
      const res=await fetch((process.env.NEXT_PUBLIC_API_URL||"http://localhost:8001")+"/api/v1/chips/suggest",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({chip:report.name,block,path:path.map(i=>report.blocks[i].name),provider,goal,mode:research?"research":report.device?"device":"design"})
      });
      const data=await res.json();
      if(!res.ok)throw new Error(typeof data.detail==="string"?data.detail:"Suggestion unavailable");
      setAnswers(old=>({...old,[key]:data}));
    }catch(e){setAnswers(old=>({...old,[key]:e instanceof Error?e.message:"Try again"}));}
    finally{setPending("");}
  }
  return <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#101319]">
    <div className="grid md:grid-cols-[minmax(240px,32%)_1fr]">
      <div className="p-4">
        <div className="mb-4 flex items-center justify-between"><h3>{report.device?"Workflow":"Data flow"}</h3>
          <button className={control+" flex items-center gap-2"} onClick={()=>{
            if(playing){play(false);return;}
            if(step<0||step===path.length-1||path[step]!==selected){setStep(0);pick(path[0]);}
            play(true);
          }}>{playing?<Pause size={14}/>:<Play size={14}/>}{playing?"Pause":"Play"}</button>
        </div>
        <ol className="max-h-96 overflow-auto">{path.map((id,i)=>
          <li key={i}>{i>0&&<div className="ml-6 text-zinc-500">↓</div>}
          <button aria-pressed={selected===id && step===i} onClick={()=>inspect(id,i)}
            className="flex w-full items-center gap-3 rounded-lg border border-zinc-700 p-3 text-left text-sm aria-pressed:border-amber-400 aria-pressed:bg-amber-400/10 aria-pressed:text-amber-300">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-black/50">{id+1}</span>
            <span className="break-all">{report.blocks[id].name}</span>
          </button></li>)}</ol>
      </div>
      <div className="relative min-w-0 bg-[radial-gradient(ellipse_at_center,#243043,#090c12)]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
          <strong className="text-amber-300">{selected+1} · {block.name}{block.origin&&<small className="block font-normal text-zinc-400">{block.origin}</small>}</strong>
          <div className="flex flex-wrap gap-2">
            {report.device&&!solo&&!spread&&<button aria-pressed={xray} className={control+" aria-pressed:text-amber-300"} onClick={()=>setXray({id:selected,value:!xray})}>X-ray</button>}
            {report.device&&<button className={control} onClick={()=>{setSolo(!solo);spreadOut(false);}}>{solo?"Show all":"Isolate"}</button>}
            <button className={control} onClick={()=>{setSolo(false);spreadOut(!spread);}}>{spread?"Assemble":report.device?"Parts view":"Explode"}</button>
          <button className={control} onClick={()=>reset(v=>v+1)}>Fit view</button></div>
        </div>
        <div className={studio?"h-[clamp(400px,60vh,780px)]":"h-[clamp(340px,53vh,560px)]"}>
          {report.device?<DeviceScene onCheck={setGaps} key={revision+":"+spread} xray={xray} report={report} selected={selected} spread={spread} solo={solo} inspect={inspect}/>:<Scene key={revision} workflow={models} model={model} hidden={hidden} detailed selected={selected} onSelect={inspect} explode={spread?1.3:0}/>}
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 text-xs text-zinc-400">
          {report.device?<><button className={control} onClick={async()=>{
            try{setExportError(false);await (await import("@/lib/device")).saveDevice(report);}catch{setExportError(true);}
          }}>Export GLB</button>
          {exportError&&<span role="alert">Export failed.</span>}
          <span>{spread?"One example per component · scaled separately":"Concept model · relative scale · click a part to inspect"}</span></>:<><label>Visual model <select aria-label="Visual model" className="ml-1 rounded border border-zinc-700 bg-zinc-900 p-2 text-zinc-100"
            value={models[selected]} onChange={e=>{play(false);setOverrides({...overrides,[selected]:e.target.value as Hardware});}}>
            {choices.map(name=><option key={name}>{name}</option>)}
          </select></label>
          <span>Illustrative hardware · Not to scale · Drag to rotate</span></>}
        </div>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800 p-4">
      {report.device&&!solo&&!spread&&gaps.length>0&&<p className="w-full text-sm text-amber-300" role="status">
        Check placement · {gaps.map(id=>report.blocks[id]?.name).join(", ")} may be separate from the main assembly.
      </p>}
      <h3 className="mr-1 text-sm text-zinc-400">Components · {report.blocks.length}</h3>
      {report.blocks.map((b,i)=><button key={i} aria-pressed={selected===i} className={control+" aria-pressed:border-amber-400 aria-pressed:text-amber-300"} onClick={()=>inspect(i)}>{i+1} · {b.name}{b.copies&&b.copies>1?" × "+b.copies:""}</button>)}
    </div>
    <div className="space-y-3 border-t border-zinc-800 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="mr-auto text-sm">Optimize {block.name} · {provider==="qwen"?"Offline Qwen":"Gemini cloud"}</span>
        <select className={control} aria-label="Optimization goal" value={goal} onChange={e=>setGoal(e.target.value)}>
          <option value="power">Lower power</option>{report.device?<><option value="mass">Lower mass</option><option value="cost">Lower cost</option></>:<><option value="latency">Lower latency</option><option value="memory">Less memory</option></>}
        </select>
        <button disabled={!!pending} className="flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-black disabled:opacity-60"
          onClick={()=>{play(false);void suggest();}}><Sparkles size={16}/>{pending?"Analyzing…":"AI Suggestions"}</button>
      </div>
      {pending&&<p role="status" className="text-sm text-zinc-400">Analyzing {report.blocks[Number(pending.split("-")[0])].name} for {pending.split("-")[1]}. Results stay with that component and goal.</p>}
      {answer && (typeof answer==="string"?<p role="alert">{answer}</p>:<div className="grid gap-4 text-sm sm:grid-cols-3">
        {[["Proposed change",answer.change],["Tradeoff",answer.tradeoff],["How to verify",answer.test]].map(([title,value])=>
          <div key={title}><h4 className="mb-1 text-amber-300">{title}</h4>{value}</div>)}</div>)}
    </div>
  </div>;
}
