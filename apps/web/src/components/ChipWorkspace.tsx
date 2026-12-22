"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ChipPlate from "./ChipPlate";
import { ArrowRight } from "lucide-react";

import type {Piece} from "@/lib/device";
import PartEditor from "./PartEditor";
import {remember,type Snapshot} from "@/lib/workspace-session";
import {quadLayout} from "@/lib/quad-layout";
import {tvLayout} from "@/lib/tv-layout";
import SolidReview from "./SolidReview";
import ComponentMesh from "./ComponentMesh";
import {assemble,inspectAssembly,inventory,missingLabels,placeSuggestion} from "@/lib/assembly-engine";
import {reuseAssets,type Asset} from "@/lib/component-assets";
import Workflow from "./Workflow";

export type Report = {
  name:string; overview:string; limits:string; package_prompt:string; local?:boolean;
  changes?:string[];layout?:"assembly-v1"|"quad-v1"|"tv-v1"; original?:Report;
  flow:number[]; device?:boolean;
  blocks:{asset?:Asset;basePieces?:Piece[];internal?:boolean;accessory?:boolean;origin?:string;copies?:number;pieces?:Piece[];name:string; role:string; inputs:string; outputs:string; specs:string; evidence:number[]}[];
  notes:{url:string;title:string;text:string}[];
};
function fitDevice(report:Report,query:string){
  return assemble(quadLayout(tvLayout(report,query),query));
}
const panel="rounded-xl border border-zinc-800 bg-[#101319] p-5";
const accent="text-xs font-mono uppercase tracking-widest text-amber-400";
const primary="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-400 px-5 py-3 text-sm font-semibold text-black disabled:opacity-50";
const drone="A battery powered camera chip for a drone with object detection";

export default function ChipWorkspace({research=false,studio=false,initial}:{research?:boolean;studio?:boolean;initial?:Snapshot}) {
  const [query,setQuery]=useState(initial?.query??(research?"RP2040":""));
  const [scope,setScope]=useState(initial?.scope??(studio?"device":"auto"));
  const [parents,setParents]=useState<{report:Report;selected:number}[]>(initial?.parents??[]);
  const subject=query.split(/\s+(?:with|containing|including|using|equipped with|powered by)\s+/i,1)[0];
  const device=!research && (scope==="device" || (scope==="auto" && !/\b(chips?|chipset|microcontroller|soc|asic|fpga|semiconductor|processor|cpu|gpu|npu|silicon|bga|rtl)\b/i.test(subject)));
  const [provider,setProvider]=useState(initial?.provider??"qwen");
  const [current,setReport]=useState<Report|undefined>(()=>
    initial && !research && !initial.parents.length ? fitDevice(initial.report,initial.query) : initial?.report);
  const [showDraft,setDraft]=useState(false);
  const [draftSelection,pickDraft]=useState(0);
  const [selection,select]=useState(current===initial?.report ? initial?.selected??0 : 0);
  const raw=showDraft && !!current?.original;
  const report=raw?current.original:current;
  const selected=raw?draftSelection:selection;
  const pick=raw?pickDraft:select;
  const [requestPart,setRequestPart]=useState("");
  const [checking,setChecking]=useState(false);
  const [repair,setRepair]=useState<{before:Report;after:Report;previous:number}>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [storageWarning,warn]=useState(false);
  useEffect(()=>{
    if(!raw&&report&&!remember({report,selected,provider,scope,query,research,parents})){
      const frame=requestAnimationFrame(()=>warn(true));
      return ()=>cancelAnimationFrame(frame);
    }
  },[raw,report,selected,provider,scope,query,research,parents]);
  const part=report?.blocks[selected];
  const issues=report?.device?inspectAssembly(report,parents.length?"":query):[];
  const local=research && /^(raspberrypi)?rp2040$|^(espressif)?esp32s3$/i.test(query.replace(/[ -]/g,""));
  async function complete(base:Report,requested:string,previous:number){
    setChecking(true);setError("");
    try{
      const res=await fetch((process.env.NEXT_PUBLIC_API_URL||"http://localhost:8001")+"/api/v1/chips/device/suggest-part",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({query:parents.length?base.name+" "+base.overview.slice(0,900):query,provider,
          inventory:inventory(base),requested:requested.trim()})
      });
      const data=await res.json();
      if(!res.ok)throw new Error(typeof data.detail==="string"?data.detail:"Unable to review this inventory.");
      const after=placeSuggestion(base,data);
      setRepair({before:base,after,previous});
      setReport(after);select(base.blocks.length);setRequestPart("");
    }catch(e){setError(e instanceof Error?e.message:"Component review failed.");}
    finally{setChecking(false);}
  }
  async function run(child=false){
    if(busy || query.trim().length<2)return;
    setBusy(true);setError("");setRepair(undefined);setRequestPart("");
    if(!child){setDraft(false);pickDraft(0);setReport(undefined);setParents([]);}
    const useDevice=child||device;
    const request=child&&part&&report ? ("Model only the "+part.name+" from "+report.name+". Show its internal subassemblies. Function: "+part.role).slice(0,1500):query.trim();
    try{
      const res=await fetch((process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001")+"/api/v1/chips/"+(useDevice?"device":"brief"),{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({query:request,mode:research?"research":"design",provider:research?"gemini":provider})
      });
      const data=await res.json();
      if(!res.ok)throw new Error(typeof data.detail==="string"?data.detail:"Unable to build this report.");
      if(child&&report)setParents(old=>[...old,{report,selected}]);
      const next=research?data:reuseAssets(child?assemble(data):fitDevice(data,request));
      const first=next.layout?0:next.flow[0];
      select(first);setReport(next);
      if(!child&&!research&&next.device&&provider==="qwen"&&next.blocks.length<24){
        const missing=missingLabels(next,request);
        if(missing.length&&!/\b(?:without|except|omit|excluding|no|not|remove)\b/i.test(request)){
          await complete(next,missing[0],first);
        }
      }
    }catch(e){setError(e instanceof Error?e.message:"Request failed");}
    finally{setBusy(false);}
  }
  return <div className={studio?"space-y-4 px-4 py-4 md:px-7":"mx-auto max-w-6xl space-y-6 px-4 py-10"}>
    {storageWarning&&<p role="alert">This tab could not save your model for refresh. Export before leaving.</p>}
    {studio&&report?<div className="flex items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">{report.name}</h2>
      <Link className="text-sm text-amber-300" href={research?"/research":"/"}>Edit prompt →</Link>
    </div>:<>
    <div className={report?"js-launch compact":"js-launch"}>
    <form onSubmit={e=>{e.preventDefault();run();}}>
      <span className="js-caption">{research?"Component research":"Product & chip design"}</span>
      <h1><label htmlFor="brief">{research?"Which chip are you studying?":"What do you want to build?"}</label></h1>
      <div className="js-input">
      <textarea id="brief" rows={report?2:3} required minLength={2} maxLength={1200}
        disabled={busy} value={query} placeholder={research?"Manufacturer and part number":"Describe a device, individual part or chip…"}
        onChange={e=>{setQuery(e.target.value);setReport(undefined);setError("");}}/>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {research?<span className="text-sm text-zinc-400">{local?"Local reference · manufacturer specs":"Online · sends this query to Gemini Search"}</span>:
          <><select aria-label="Design type" className="rounded-lg p-3 text-sm" value={scope} disabled={busy} onChange={e=>{setScope(e.target.value);setReport(undefined);}}>
            <option value="auto">Auto detect</option><option value="device">Device or part</option><option value="chip">Chip</option>
          </select>
          <select aria-label="Design provider" className="rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-sm" value={provider} disabled={busy} onChange={e=>{setProvider(e.target.value);setReport(undefined);}}>
            <option value="qwen">Offline · Qwen 7B</option><option value="gemini">Cloud · Gemini</option>
          </select></>}
        <button className={primary} disabled={busy||query.trim().length<2}>{busy?"Working…":research?"Study chip":device?"Build 3D device":"Create architecture"}<ArrowRight size={16}/></button>
      </div>
      </div>
      <div className="js-examples">
        {(research?["RP2040","ESP32-S3"]:["Drone","Desk lamp","Smart watch","Camera chip"]).map((label,i)=>
          <button type="button" key={label} disabled={busy} className="example"
            onClick={()=>{setScope("auto");setQuery(research?label:["A quadcopter drone with a camera","A desk lamp with a round base and adjustable shade","A smartwatch with a display, battery, heart rate sensor and strap",drone][i]);setReport(undefined);setError("");}}>{label}</button>)}
      </div>
    </form>
    {!report&&<ChipPlate research={research}/>}
    </div>
    </>}
    {busy && <p role="status" className="animate-pulse border-l-2 border-amber-400 pl-3">{checking?"Reviewing components and checking mounting space…":research?"Collecting component details…":"Generating components and geometry. Local CPU generation may take several minutes."}</p>}
    {error && <p role="alert" className="text-amber-300">{error}</p>}
    {report && part && <section className="space-y-5">
      {parents.length>0&&<button className="text-amber-300" disabled={busy} onClick={()=>{
        const prev=parents[parents.length-1];setParents(parents.slice(0,-1));setReport(prev.report);pick(prev.selected);setError("");
      }}>← Back to {parents[parents.length-1].report.name}</button>}
      {!studio&&<div className={panel}>
        <span className={accent}>{research?(report.local?"Manufacturer reference":"AI summary · check cited sources"):report.layout==="tv-v1"?"Parametric TV · concept":report.layout==="assembly-v1"?"Component assembly · concept":report.layout?"Parametric X-frame · concept":report.device?"AI assembly · conceptual geometry":"Proposed architecture · untested"}</span>
        <h2 className="mt-2 text-2xl font-semibold">{report.name}</h2>
        <p className="mt-2 text-zinc-300">{report.overview}</p>
        <Link href="/model-studio" className={primary+" mt-4"}>Open in 3D Studio <ArrowRight size={16}/></Link>
      </div>}
      {current?.original&&<div className="flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-300">
        <span>{raw?"Original AI draft · read only":current.layout==="tv-v1"?"TV concept · relative dimensions · video path shown":current.layout==="assembly-v1"?"Component assembly · relative dimensions":"X-frame concept · relative dimensions · power path shown"}</span>
        <button disabled={busy} className="text-amber-300" onClick={()=>setDraft(!raw)}>
          {raw?(current.layout==="tv-v1"?"Return to TV":current.layout==="assembly-v1"?"Return to assembly":"Return to X-frame"):"View original draft"}
        </button>
      </div>}
      {!raw&&repair?.after===report&&<div className="flex flex-wrap justify-between gap-2 text-sm" role="status">
        <span>Added {report.blocks.at(-1)?.name} · check placement before export. Workflow unchanged.</span>
        <button className="text-amber-300" disabled={busy} onClick={()=>{setReport(repair.before);select(repair.previous);setRepair(undefined);setError("");}}>Undo addition</button>
      </div>}
      {report.device&&<details className="rounded-lg border border-zinc-700 p-3 text-sm">
        <summary>Assembly review · {report.changes?.length??0} adjustments · {issues.length} flags</summary>
        <p className="my-2 text-zinc-400">Label and bounding box checks are approximate. Internal parts and intentional overlaps may need manual review.</p>
        {report.changes?.map((change,i)=><p key={i}>{change}</p>)}
        {issues.map((issue,i)=><p className="text-amber-300" key={i}>{issue}</p>)}
        {!raw&&!research&&report.blocks.length<24&&<form className="mt-3 space-y-2" onSubmit={async e=>{
          e.preventDefault();if(busy)return;
          setBusy(true);
          try{await complete(report,requestPart,selected);}finally{setBusy(false);}
        }}>
          <label className="block" htmlFor="missing-part">Missing component · {provider==="qwen"?"local Qwen":"sends the brief and inventory to Gemini"}</label>
          <div className="flex flex-wrap gap-2">
            <input id="missing-part" className="min-w-0 flex-1 rounded bg-zinc-900 p-2" placeholder="Leave blank for AI discovery or enter a part name" disabled={busy} value={requestPart} maxLength={100} onChange={e=>setRequestPart(e.target.value)}/>
            <button className={primary} disabled={busy}>{requestPart.trim()?"Add requested part":"Find and add one part"}</button>
          </div>
          <p className="text-zinc-400">Adds one surface-mounted group if space is available. Undo before making further edits.</p>
        </form>}
        <SolidReview report={report}/>
      </details>}
      <Workflow studio={studio} key={parents.length+"-"+raw+"-"+report.blocks.length} report={report} selected={selected} pick={pick} provider={provider} research={research}/>
      <div>
        <article aria-live="polite" className={panel}>
          <h3 className="text-xl font-semibold">{part.name}</h3><p className="mt-2 text-zinc-300">{part.role}</p>
          {!raw&&report.device&&<button className={primary+" mt-4"} disabled={busy} onClick={()=>run(true)}>Explore parts inside {part.name} →</button>}
          {!raw&&report.device&&!busy&&<PartEditor key={parents.length+"-"+selected} report={report} selected={selected} update={(next,id)=>{setReport(next);pick(id);}}/>}
          {!raw&&report.device&&!busy&&<ComponentMesh key={"mesh"+parents.length+"-"+selected+part.name} block={part} apply={block=>{
            setReport({...report,blocks:report.blocks.map((b,id)=>id===selected?block:b)});
          }}/>}
          <dl>{[["Inputs",part.inputs],["Outputs",part.outputs],["Specifications",part.specs]].map(([key,value])=>
            <div key={key} className="mt-4 border-t border-zinc-800 pt-3"><dt className={accent}>{key}</dt><dd className="mt-1">{value || "Unspecified"}</dd></div>)}</dl>
          {research && part.evidence.map((id,i)=>{const note=report.notes[id];return <div key={i} className="mt-4 text-sm">
            <a className="text-amber-300 underline" href={note.url} target="_blank" rel="noreferrer">{note.title} ↗</a>
            {note.text&&<p className="mt-1 text-zinc-400">{note.text}</p>}</div>;})}
        </article>
      </div>
      <p className="text-sm text-zinc-400">{report.limits}</p>
      {studio&&<p className="text-sm text-zinc-400">{report.overview}</p>}
    </section>}

  </div>;
}
