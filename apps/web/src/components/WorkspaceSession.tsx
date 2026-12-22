"use client";

import {useEffect, useState} from "react";
import dynamic from "next/dynamic";
import ChipWorkspace from "./ChipWorkspace";

const PackageEditor=dynamic(()=>import("@/app/model-studio/ModelStudio"),{ssr:false});

import {restore,type Snapshot} from "@/lib/workspace-session";

export default function WorkspaceSession({studio=false,research=false}:{studio?:boolean;research?:boolean}){
  const [state,setState]=useState<{saved?:Snapshot}>();
  const [editor,setEditor]=useState(false);
  const [opened,setOpened]=useState<{draft?:Snapshot}>();
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>setState({saved:restore(studio,research)}));
    return ()=>cancelAnimationFrame(frame);
  },[research,studio]);
  if(!state)return <p className="p-6 text-zinc-400" role="status">Opening workspace…</p>;
  if(!studio)return <ChipWorkspace initial={state.saved} research={research}/>;
  const saved=state.saved;

  return <div className="mx-auto max-w-[1660px]">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
      <h1 className="text-xl font-semibold">3D Studio</h1>
      <button className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:border-amber-400"
        onClick={()=>{
          if(!opened){
            const current=restore(true,false);
            setOpened({draft:current&&!current.report.device?current:undefined});
          }
          setEditor(!editor);
        }}>
        {editor?"← Back to assembly":"Chip package editor"}
      </button>
    </header>
    <div hidden={editor}>
      <ChipWorkspace initial={saved} research={saved?.research??false} studio/>
    </div>
    {opened&&<div hidden={!editor}><PackageEditor draft={opened.draft}/></div>}
  </div>;
}
