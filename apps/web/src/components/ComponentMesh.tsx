import {useState} from "react";
import type {Report} from "./ChipWorkspace";
import {library,meshApi,storeAsset,preferMesh,preferredMesh,withAsset,type LibraryItem} from "@/lib/component-assets";

type Block=Report["blocks"][number];
export default function ComponentMesh({block,apply}:{block:Block;apply:(block:Block)=>void}){
  const [items,setItems]=useState<LibraryItem[]>([]);
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const asset=block.asset;
  const [preferred,setPreferred]=useState(()=>preferredMesh(block.name));
  function changePreference(id?:string){
    try{preferMesh(block.name,id);setPreferred(id);}
    catch{setStatus("Cannot save the preference in this browser.");}
  }
  async function generate(form:FormData){
    const file=form.get("image");
    if(!(file instanceof File)||!file.size||file.size>8388608){setStatus("Choose a PNG, JPEG or WebP under 8 MiB.");return;}
    setBusy(true);setStatus("Reconstructing locally. CPU generation can take several minutes.");
    try{
      const res=await fetch(meshApi+"?engine="+form.get("engine"),{method:"POST",body:file});
      const data=await res.json();
      if(!res.ok)throw new Error(data.detail||"Reconstruction failed.");
      const item={...data,name:block.name};
      storeAsset(item);
      setItems(library());setStatus("Saved locally. Choose the mesh below to apply it.");
    }catch(error){setStatus(error instanceof Error?error.message:"Unable to reconstruct.");}
    finally{setBusy(false);}
  }
  return <details className="mt-3 rounded-lg border border-zinc-700 p-3 text-sm" onToggle={e=>{if(e.currentTarget.open)setItems(library())}}>
    <summary>Reference image & mesh library</summary>
    <p className="my-3 text-zinc-400">Use one centered object on a transparent background. The mesh replaces this group in the first shape’s envelope. You can restore the shapes.</p>
    <form className="flex flex-wrap items-center gap-3" onSubmit={e=>{e.preventDefault();void generate(new FormData(e.currentTarget));}}>
      <input type="file" name="image" accept="image/png,image/jpeg,image/webp" required className="max-w-full"/>
      <select name="engine" aria-label="Mesh generator" className="rounded bg-zinc-900 p-2"><option value="tripo">TripoSR · color</option><option value="mini">Hunyuan3D Mini · shape</option></select>
      <button className="rounded bg-amber-400 px-3 py-2 text-black" disabled={busy}>Generate mesh</button>
    </form>
    <p role="status" className="my-2">{status}</p>
    {asset&&<label className="my-3 flex items-center gap-2">
      <input type="checkbox" checked={preferred===asset.id} onChange={e=>changePreference(e.target.checked?asset.id:undefined)}/>
      Reuse for new components named “{block.name}”
    </label>}
    {!asset&&preferred&&<button className="block text-amber-300" onClick={()=>changePreference()}>Stop automatic reuse for {block.name}</button>}
    {asset&&<button className="text-amber-300" onClick={()=>apply({...block,asset:undefined,pieces:block.basePieces,basePieces:undefined,origin:"User edited",specs:"Restored component geometry"})}>Restore shapes</button>}
    <div className="max-h-40 overflow-auto">{items.map(item=><button key={item.id} className="block w-full border-b border-zinc-700 py-2 text-left text-amber-200" onClick={()=>apply(withAsset(block,item))}>
      Use {item.name} · {item.engine} · {item.faces} faces · {item.shells} shells · {item.watertight?"closed":"open"} · {item.id.slice(0,6)}
    </button>)}</div>
  </details>;
}
