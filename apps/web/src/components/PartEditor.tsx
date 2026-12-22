import {useState,type FormEvent} from "react";
import type {Piece} from "@/lib/device";
import type {Report} from "./ChipWorkspace";

const field="w-full rounded border border-zinc-700 bg-zinc-900 p-2 text-sm";
const vectors=["center","size","rotation"] as const;
type Vector=[number,number,number];

export default function PartEditor({report,selected,update}:{report:Report;selected:number;update:(next:Report,id:number)=>void}){
  const [mode,choose]=useState("0");
  const block=report.blocks[selected];
  const pieces=block.pieces!;
  const add=mode==="part";
  const piece=pieces[Number(mode)];
  const [error,setError]=useState("");
  function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    function vector(key:string):Vector{
      return [0,1,2].map(i=>Number(form.get(key+i))) as Vector;
    }
    const item:Piece={shape:String(form.get("shape")),finish:form.get("finish") as Piece["finish"],
      center:vector("center"),size:vector("size"),rotation:vector("rotation")};
    const name=String(form.get("name")).trim();
    const copies=Number(form.get("copies"));
    const blocks=[...report.blocks];
    const next=add?[item]:piece?pieces.map((p,i)=>i===Number(mode)?item:p):[...pieces,item];
    const id=add?blocks.length:selected;
    blocks[id]={...(add?{role:"User-added component",inputs:"",outputs:"",evidence:[]}:block),
      name,copies,origin:"User edited",pieces:next,specs:copies+" instance(s) · "+next.length+" shapes per instance"};
    if(!name||blocks.reduce((total,b)=>total+b.copies!*b.pieces!.length,0)>512){
      setError("Supply a name and keep the assembly within 512 shapes.");return;
    }
    setError("");choose("0");update({...report,blocks},id);
  }
  return <details className="mt-4 rounded-lg border border-zinc-700 p-3">
    <summary>Edit geometry or add a part</summary>
    <label className="mt-3 block text-sm">Editing
      <select className={field} value={mode} onChange={e=>choose(e.target.value)}>
        {pieces.map((p,i)=><option key={i} value={i}>{block.name} · {i+1} {p.shape}</option>)}
        {!block.asset&&pieces.length<10&&<option value="shape">Add shape to this component</option>}
        {report.blocks.length<24&&<option value="part">Add new component</option>}
      </select>
    </label>
    <form key={mode} onSubmit={save} className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
      <label>Component name<input required maxLength={100} name="name" className={field} defaultValue={add?"":block.name}/></label>
      <label>Radial copies<input type="number" name="copies" className={field} required min={1} max={16} defaultValue={add?1:block.copies}/></label>
      <label>Shape<select name="shape" className={field} defaultValue={piece?.shape}>{(block.asset&&!add?["box"]:["box","cylinder","cone","tube","ring","ellipsoid","blade"]).map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Finish<select name="finish" className={field} defaultValue={piece?.finish}>{["display","steel","black","white","glass","copper","green","blue","rubber","red","gold"].map(x=><option key={x}>{x}</option>)}</select></label>
      {vectors.map(key=><fieldset className="sm:col-span-2" key={key}>
        <legend>{key==="rotation"?"Rotation in degrees":key==="size"?"Size in relative units":"Center in relative units"} · X, Y, Z</legend>
        <div className="grid grid-cols-3 gap-2">{["X","Y","Z"].map((axis,i)=>
          <input className={field} aria-label={key+" "+axis} required type="number" step="any" min={key==="size"?.001:-1000} max={1000} key={axis} name={key+i} defaultValue={piece?.[key][i]??(key==="size"?5:0)}/>)}</div>
      </fieldset>)}
      {error&&<p role="alert">{error}</p>}
      <button className="rounded-lg bg-amber-400 p-2 text-black">{add?"Add component":"Apply geometry"}</button>
    </form>
  </details>;
}
