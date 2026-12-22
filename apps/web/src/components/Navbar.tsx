"use client";

import Link from "next/link";
import {usePathname} from "next/navigation";
import {useRef} from "react";
import {Box, CircuitBoard, Compass, Cpu, Gauge, Layers, LayoutGrid, Lightbulb, MessagesSquare, SlidersHorizontal, X} from "lucide-react";

const tabs = [
  ["/","Design",CircuitBoard],
  ["/research","Research",Compass],
  ["/model-studio","3D Studio",Box]
] as const;
const tools = [
  ["/design/beginner","Guided design","Step-by-step interview",MessagesSquare],
  ["/design/expert","Expert design","Specify constraints",SlidersHorizontal],
  ["/components","Components","Build and test blocks",Cpu],
  ["/layout-explorer","Layout explorer","Inspect GDSII and OASIS",Layers],
  ["/ideas","Explore ideas","Compare architectures",Lightbulb],
  ["/optimize","Optimize","Review design tradeoffs",Gauge],
] as const;

export default function Navbar(){
  const path=usePathname();
  const dialog=useRef<HTMLDialogElement>(null);
  const close=()=>dialog.current?.close();
  return <header className="js-bar">
    <div className="js-nav">
      <Link href="/" className="js-brand" aria-label="Jarvis Silicon home">
        <svg width="34" height="36" viewBox="0 0 34 36" fill="none" aria-hidden="true">
          <path d="M17 2 33 11 17 20 1 11Z" fill="#ffb74a"/>
          <path d="m2 17 15 8 15-8M2 24l15 8 15-8" stroke="#ffb74a" strokeWidth="3"/>
          <path d="m11 11 6-3.5 6 3.5-6 3.5Z" fill="#10141a"/>
        </svg>
        <span>Jarvis <b>Silicon</b></span>
      </Link>
      <nav aria-label="Workspace">{tabs.map(([href,label,Icon])=>
        <Link key={href} href={href} aria-current={path===href?"page":undefined}><Icon size={16}/>{label}</Link>)}</nav>
      <button className="js-tools" onClick={()=>dialog.current?.showModal()} aria-haspopup="dialog"><LayoutGrid size={16}/>Tools</button>
    </div>
    <dialog ref={dialog} className="js-dialog" aria-label="All tools" onClick={e=>{if(e.target===dialog.current)close();}}>
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-semibold">Tools</h2>
          <button aria-label="Close tools" className="rounded-lg p-2 hover:bg-white/10" onClick={close}><X size={18}/></button></div>
        <div className="grid gap-2 sm:grid-cols-2">{tools.map(([href,label,subtitle,Icon])=>
          <Link key={href} href={href} onClick={close} aria-current={path===href?"page":undefined}>
            <Icon size={20}/><span>{label}<small>{subtitle}</small></span>
          </Link>)}</div>
      </div>
    </dialog>
  </header>;
}
