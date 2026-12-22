"use client";

import type {Snapshot} from "@/lib/workspace-session";
import { assembly, base, exampleBlocks, readBlocks } from "@/lib/assembly";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Box, Download, Eye, EyeOff, Layers, Plus, Sparkles, Upload } from "lucide-react";
import {
  checkPackage, dimensionFields, draftPackage, exportPackageGlb, exportPackageScad, materials,
  type DraftOperation, type Material, type PackageLayer, type PackageModel,
} from "@/lib/package-model";

const PackageScene = dynamic(() => import("./PackageScene"), { ssr: false });
const field = "w-full min-w-0 rounded-md border border-[#292f3a] bg-[#0b0e14] px-2.5 py-2 text-sm text-zinc-100";
const button = "inline-flex items-center justify-center gap-2 rounded-md border border-[#333945] px-3 py-2 text-sm font-medium text-zinc-200 hover:border-[#b68744] disabled:opacity-40";
const sample = "Design an 18 × 18 mm BGA package with a 0.8 mm substrate, an 11 × 11 solder ball grid on 1 mm pitch, and a centered 8 × 8 mm silicon die.";
const fieldNames = ["Center X", "Center Y", "Base Z", "Width", "Depth", "Thickness"];

function LayerEditor({ layer, onSave, onRemove, pending }: {
  layer: PackageLayer;
  onSave: (next: PackageLayer) => void;
  onRemove: () => void;
  pending: boolean;
}) {
  const [kind, setKind] = useState<PackageLayer["kind"]>(layer.kind);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const dimensions = Object.fromEntries(dimensionFields.map(key => [key, Number(form.get(key))]));
    const geometry = kind === "bga"
      ? { rows: Number(form.get("rows")), columns: Number(form.get("columns")), pitch_mm: Number(form.get("pitch_mm")) }
      : { rows: null, columns: null, pitch_mm: null };
    onSave({ ...layer, ...dimensions, ...geometry, kind, name: String(form.get("name")), material: form.get("material") as Material });
  }
  return (
    <form className="space-y-3" onSubmit={save}>
      <label className="block text-xs text-zinc-400">Layer name
        <input className={field} name="name" defaultValue={layer.name} required maxLength={80} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-zinc-400">Geometry
          <select className={field} name="kind" value={kind} onChange={event => setKind(event.target.value as PackageLayer["kind"])}>
            <option value="solid">Solid</option><option value="bga">BGA grid</option>
          </select>
        </label>
        <label className="text-xs text-zinc-400">Material
          <select className={field} name="material" defaultValue={layer.material}>
            {Object.keys(materials).map(value => <option value={value} key={value}>{value}</option>)}
          </select>
        </label>
        {dimensionFields.map((key, index) => (
          <label className="text-xs text-zinc-400" key={key}>
            {kind === "bga" && key === "thickness_mm" ? "Ball diameter" : fieldNames[index]} (mm)
            <input className={field} name={key} type="number" step="any" min={index < 3 ? -200 : 0.001}
              max={200} defaultValue={layer[key]} required />
          </label>
        ))}
        {kind === "bga" && (
          <>
            <label className="text-xs text-zinc-400">Rows
              <input className={field} name="rows" type="number" min={1} max={64} defaultValue={layer.rows ?? 5} required />
            </label>
            <label className="text-xs text-zinc-400">Columns
              <input className={field} name="columns" type="number" min={1} max={64} defaultValue={layer.columns ?? 5} required />
            </label>
            <label className="col-span-2 text-xs text-zinc-400">Pitch (mm)
              <input className={field} name="pitch_mm" type="number" step="any" min={0.001} max={200} defaultValue={layer.pitch_mm ?? 1} required />
            </label>
          </>
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <button disabled={pending} className={button}>Apply dimensions</button>
        <button type="button" disabled={pending} className="px-2 text-sm text-red-300 disabled:opacity-40" onClick={onRemove}>Remove</button>
      </div>
    </form>
  );
}

function download(name: string, body: BlobPart, mime: string) {
  const url = URL.createObjectURL(new Blob([body], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function ModelStudio({draft}:{draft?:Snapshot}) {
  const exportMenu=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    function dismiss(event:PointerEvent){
      const menu=exportMenu.current;
      if(menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open=false;
    }
    document.addEventListener("pointerdown",dismiss);
    return ()=>document.removeEventListener("pointerdown",dismiss);
  },[]);
  const [detailed, setDetailed] = useState(true);
  const [model, setModel] = useState<PackageModel | null>(()=>assembly(base));
  const [blocks,setBlocks]=useState(()=>draft?readBlocks(draft.report.blocks):exampleBlocks);
  const [source,setSource]=useState(draft?.report.name??"Example SoC");
  const [component,setComponent]=useState<number|null>(draft?.selected??null);
  const [template,setTemplate]=useState(true);
  const [original,setOriginal]=useState<PackageModel|null>(null);
  const [provider, setProvider] = useState(draft?.provider??"gemini");
  const [prompt, setPrompt] = useState(draft?.report.package_prompt?.slice(0,3000)??"");
  const [layerPrompt, setLayerPrompt] = useState("");
  const [selected, setSelected] = useState(0);
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [explode, setExplode] = useState(0);
  const [revision, setRevision] = useState(0);
  const [zoomRevision, setZoomRevision] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const layer = model?.layers[selected];
  const die=model?.layers.findIndex(l=>l.material==="silicon" && l.kind==="solid") ?? -1;
  const active=component===null?null:blocks[component];
  function chooseBlock(i:number){
    setComponent(i);
    if(die>=0)setSelected(die);
  }
  function chooseLayer(i:number){
    setComponent(null);
    setSelected(i);
  }

  function replace(next: PackageModel) {
    setModel(next);
    setRevision(value => value + 1);
    setError("");
  }

  function open(next: PackageModel) {
    setOriginal(null);
    setTemplate(false);
    setComponent(null);
    replace(next);
    setSelected(0);
    setHidden(new Set());
    setExplode(0);
    setZoomRevision(value => value + 1);
  }

  async function generate(event: FormEvent, operation: DraftOperation) {
    event.preventDefault();
    const text = (operation === "generate" ? prompt : layerPrompt).trim();
    if (text.length < 4) {
      setError("Describe the model or the layer change in at least four characters.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await draftPackage(text, operation, operation === "generate" ? undefined : model ?? undefined,
        operation === "edit" ? selected : undefined, provider);
      if (operation === "generate") open(result);
      else {
        setComponent(null);
        replace(result);
        if (operation === "add") setSelected(result.layers.length - 1);
        setLayerPrompt("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI generation failed.");
    } finally {
      setPending(false);
    }
  }

  function edit(next: PackageLayer) {
    if (!model) return;
    try {
      replace(checkPackage({ ...model, layers: model.layers.map((layer, index) => index === selected ? next : layer) }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Those layer dimensions are invalid.");
    }
  }

  function addSolid() {
    setComponent(null);
    if (!model || model.layers.length >= 16) return;
    const z = Math.max(...model.layers.map(layer => layer.z_mm + layer.thickness_mm));
    try {
      replace(checkPackage({ ...model, layers: [...model.layers, {
        name: "New solid", kind: "solid", material: "ceramic", x_mm: 0, y_mm: 0, z_mm: z,
        width_mm: layer?.width_mm ?? 1, depth_mm: layer?.depth_mm ?? 1, thickness_mm: 0.15,
      }] }));
      setSelected(model.layers.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add a layer.");
    }
  }

  function remove() {
    if (!model || model.layers.length < 2) {
      setError("Keep at least one layer in the model.");
      return;
    }
    replace({ ...model, layers: model.layers.filter((_, index) => index !== selected) });
    setHidden(previous => new Set([...previous].filter(index => index !== selected).map(index => index > selected ? index - 1 : index)));
    setSelected(Math.min(selected, model.layers.length - 2));
  }

  async function exportGlb() {
    if (!model) return;
    setPending(true);
    try {
      download("package.glb", await exportPackageGlb(model), "model/gltf-binary");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to export GLB.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="js-studio mx-auto max-w-[1660px] space-y-4 px-4 py-6 md:px-7">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Chip package editor</h2>
          <p className="mt-1 text-sm text-zinc-400">Generate a dimensioned chip package and edit its layers in millimeters.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className={`${button} cursor-pointer focus-within:outline focus-within:outline-accent`}>
            <Upload size={15} /> Open model
            <input type="file" className="sr-only" accept=".json,application/json" disabled={pending} onChange={async event => {
              const source = event.target.files?.[0];
              event.target.value = "";
              if (!source) return;
              try {
                if (source.size > 1024 * 1024) throw new Error("Package JSON must be 1 MiB or smaller.");
                const file=JSON.parse(await source.text());
                const next=checkPackage(file);
                const items=readBlocks(file.blocks);
                open(next);
                setBlocks(items);
                setSource(typeof file.architecture==="string"?file.architecture:"Imported");
                setTemplate(file.template===true);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Could not open model.");
              }
            }} />
          </label>
          {model && <>
            <button disabled={pending} className={button} onClick={() => download("package.json", JSON.stringify({...model,blocks,architecture:source,template}, null, 2), "application/json")}>Save model</button>
            <details className="js-export" ref={exportMenu}
              onBlur={event=>{if(event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;}}
              onKeyDown={event=>{
                if(event.key==="Escape"){
                  event.currentTarget.open=false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}>
              <summary className={button}><Download size={15}/> Export</summary>
              <div onClickCapture={()=>{
                if(exportMenu.current) exportMenu.current.open=false;
              }}>
            <button disabled={pending} className={button} onClick={() => download("package.scad", exportPackageScad(model), "text/plain")}>OpenSCAD</button>
            <button disabled={pending} className={button} onClick={async () => {
              setPending(true);
              setError("");
              try {
                const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001";
                const res = await fetch(api + "/api/v1/package-models/step", {
                  method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(model)
                });
                if (!res.ok) throw new Error((await res.json()).detail || "STEP export failed");
                download("package.step", await res.arrayBuffer(), "model/step");
              } catch (err) {
                setError(err instanceof Error ? err.message : "STEP export failed");
              } finally { setPending(false); }
            }}>STEP</button>
            <button disabled={pending} className={button} onClick={exportGlb}>GLB</button>
              </div>
            </details>
          </>}
        </div>
      </header>

      <details className="js-draft" key={source} open={source!=="Example SoC" && template}>
      <summary><Sparkles size={16}/> AI package designer <span>{provider==="qwen"?"Qwen · offline":"Gemini · cloud"}</span></summary>
      <form onSubmit={event => generate(event, "generate")} className="rounded-xl border border-[#252b36] bg-[#11151c] p-4">
        <label className="mb-3 block text-sm">AI for drafting and edits
          <select className={field + " ml-3"} disabled={pending} value={provider} onChange={e => setProvider(e.target.value)}>
            <option value="gemini">Gemini · cloud</option>
            <option value="qwen">Qwen 7B · offline CPU</option>
          </select>
        </label>
        <label htmlFor="package-prompt" className="mb-2 block text-sm font-medium">Describe the 3D package</label>
        <div className="flex flex-col gap-3 md:flex-row">
          <textarea id="package-prompt" className={`${field} min-h-16 grow`} minLength={4} maxLength={3000} required
            disabled={pending} value={prompt} onChange={event => setPrompt(event.target.value)} placeholder={sample} />
          <button disabled={pending} className="eda-btn-primary inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-md px-4 py-2.5 text-sm disabled:opacity-40">
            <Sparkles size={16} /> {pending ? "Working…" : "Generate 3D model"}
          </button>
        </div>
        {!prompt && <button type="button" className="mt-2 text-sm text-accent underline underline-offset-4" onClick={() => setPrompt(sample)}>Use example prompt</button>}
      </form>
      </details>
      {error && <p role="alert" className="rounded-md border border-red-800 bg-red-950/30 px-3 py-2 text-sm text-red-300">{error}</p>}

      {model && <div className="flex flex-wrap items-center gap-3 text-sm">
        <button className={button} aria-pressed={!active} onClick={()=>setComponent(null)}>Package · {model.layers.length} parts</button>
        {blocks.length>0 && <button className={button} aria-pressed={!!active} onClick={()=>chooseBlock(component??0)}>Inside die · {blocks.length} blocks</button>}
        <span className="text-zinc-400">{blocks.length>0?source:"No linked architecture"} · {template?"Illustrative package template":"Custom package"}</span>
        {!blocks.length&&<Link href="/" className="text-amber-300">Create a linked architecture →</Link>}
        {model.layers.length===2 && <button disabled={pending} className={button} onClick={()=>{
          try{
            const expanded=assembly(model);
            open(expanded);setTemplate(true);setOriginal(model);setExplode(.32);
          }catch(err){setError((err as Error).message);}
        }}>Add package parts</button>}
        {original&&<button className={button} disabled={pending} onClick={()=>open(original)}>Restore original two layers</button>}
        {template&&<p className="w-full text-xs text-zinc-400">Example flip-chip stack with simplified contacts, edge underfill, capacitor bodies and a combined lid / spreader. Dimensions are assumptions. Adding parts lifts the die 0.12 mm.</p>}
      </div>}
      <div className="grid overflow-hidden rounded-xl border border-[#252b36] bg-[#10141b] lg:grid-cols-[225px_minmax(0,1fr)_270px]">
        <aside className="max-h-56 overflow-y-auto lg:max-h-[70vh] space-y-3 border-b border-[#252b36] p-4 lg:border-r lg:border-b-0">
          {active&&<div className="space-y-1 pb-3">
            <h2 className="mb-2 font-medium">Components</h2>
            {blocks.map((block,i)=><button key={i} onClick={()=>chooseBlock(i)} aria-pressed={component===i}
              className="block w-full rounded p-1 text-left text-sm hover:bg-zinc-800 aria-pressed:bg-amber-400/10 aria-pressed:text-amber-300">{i+1} · {block.name}</button>)}
          </div>}
          {!active&&<>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-medium"><Layers size={16} /> Layers</h2>
            {model && <button aria-label="Add solid layer" disabled={pending || model.layers.length >= 16} className={button} onClick={addSolid}><Plus size={14} /></button>}
          </div>
          {!model && <p className="text-sm text-zinc-400">Generate or open a model to see its layers.</p>}
          {model?.layers.map((item, i) => (
            <div key={i} className={`flex items-center gap-1 rounded-md border p-1 ${selected === i ? "border-[#a37840] bg-[#2c241a]" : "border-transparent"}`}>
              <button className="flex min-w-0 grow items-center gap-2 p-1.5 text-left text-sm" disabled={pending} onClick={() => chooseLayer(i)}>
                <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: materials[item.material].color }} />
                <span className="min-w-0 break-words">{item.name}</span>
              </button>
              <button aria-label={`${hidden.has(i) ? "Show" : "Hide"} ${item.name}`} className="shrink-0 p-1 text-zinc-400 hover:text-zinc-100"
                onClick={() => { setComponent(null);setHidden(previous => {
                  const next = new Set(previous);
                  if (next.has(i)) next.delete(i); else next.add(i);
                  return next;
                });}}>{hidden.has(i) ? <EyeOff size={15} /> : <Eye size={15} />}</button>
            </div>
          ))}
          </>}
        </aside>

        <section className="min-w-0 overflow-hidden bg-[#0a0d12] max-lg:order-first">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252b36] px-3 py-2">
            <span className="break-words text-sm font-medium">{model?.name ?? "Package viewport"}</span>
            <button className={button} aria-pressed={detailed} onClick={()=>setDetailed(v=>!v)}>{detailed?"Surface detail on":"Surface detail off"}</button>
            {model && <button className={button} onClick={() => setZoomRevision(value => value + 1)}>Fit view</button>}
          </div>
          <div className="relative h-[min(59vh,720px)] min-h-[360px] bg-[radial-gradient(ellipse_at_center,#243043_0%,#101620_57%,#0a0d12_100%)]">
            {!model || (!active && hidden.size === model.layers.length) || (active && die<0) ? (
              <div className="grid size-full place-content-center px-5 text-center text-sm text-zinc-300">
                <Box className="mx-auto mb-3 text-zinc-500" size={36} />
                {active ? "Add a silicon die to view the component map." : model ? "Show a layer to bring it back into the viewport." : "Your generated model will appear here."}
              </div>
            ) : <PackageScene detailed={detailed} key={zoomRevision+"-"+!!active} model={model} selected={selected}
              zones={active?{die,names:blocks.map(b=>b.name),active:component!,select:chooseBlock}:undefined}
              hidden={active?new Set(model.layers.map((_,i)=>i).filter(i=>i!==die)):hidden} explode={active?0:explode}
              onSelect={index => { if (!pending && !active) chooseLayer(index); }} />}
          </div>
          {detailed && model && <p className="px-4 py-2 text-xs text-zinc-400">Illustrative surface patterns · CAD and GLB exports use base geometry and colors.</p>}
          {active&&<p className="p-3 text-sm text-amber-300">Illustrative map on the first silicon die. Blocks are saved in JSON. Physical exports contain only package parts.</p>}
          {!active && model && <label className="flex items-center gap-3 border-t border-[#252b36] bg-[#10141b] px-4 py-3 text-sm text-zinc-300">
            Explode view <input type="range" min={0} max={3} step={0.1} className="min-w-0 grow accent-amber-400"
              value={explode} onChange={event => setExplode(Number(event.target.value))} />
            <span className="text-xs text-zinc-400">{explode === 0 ? "Assembled" : "Spread"}</span>
          </label>}
        </section>

        <aside className="space-y-5 border-t border-[#252b36] p-4 lg:border-t-0 lg:border-l">
          {active?<article className="space-y-3 text-sm">
            <h2 className="text-lg text-amber-300">{active.name}</h2>
            <p>{active.role}</p>
            <h3 className="text-zinc-400">Inputs</h3><p>{active.inputs}</p>
            <h3 className="text-zinc-400">Outputs</h3><p>{active.outputs}</p>
            <h3 className="text-zinc-400">Specifications</h3><p>{active.specs}</p>
            <button className={button} onClick={()=>setComponent(null)}>Back to package</button>
          </article>:<>
          <h2 className="font-medium">Layer inspector</h2>
          {layer && model ? <>
            <div className="rounded-lg bg-zinc-900 p-3 text-sm text-zinc-300">
              <strong className="block mb-2 text-white">{layer.name}</strong>
              {layer.kind === "bga" ? `${(layer.rows ?? 1)*(layer.columns ?? 1)} balls form a contact grid at ${layer.pitch_mm} mm pitch.` : {
                substrate:"Supports the die and typically routes signals and power to the board.",
                silicon:"The die contains the active circuits that process or store information.",
                copper:"Conducts current or spreads heat, depending on the package design.",
                solder:"Joins surfaces and carries current between contacts.",
                epoxy:"Typically bonds or protects the die and helps distribute mechanical stress.",
                ceramic:"Provides electrical insulation and mechanical support."
              }[layer.material]}
              <p className="mt-2 text-xs">{layer.material} · {layer.width_mm} × {layer.depth_mm} × {layer.thickness_mm} mm</p>
            </div>
            <LayerEditor key={`${selected}-${revision}`} layer={layer} onSave={edit} onRemove={remove} pending={pending} />
            <form className="space-y-2 border-t border-[#252b36] pt-4" onSubmit={event => generate(event, "edit")}>
              <label htmlFor="layer-prompt" className="text-sm font-medium">Change a layer with AI</label>
              <textarea id="layer-prompt" className={`${field} min-h-20`} value={layerPrompt} minLength={4} maxLength={3000}
                placeholder="Make this die 6 × 6 mm and 0.3 mm thick" onChange={event => setLayerPrompt(event.target.value)} required />
              <div className="flex flex-wrap gap-2">
                <button disabled={pending} className={button}>Edit selected</button>
                <button type="button" disabled={pending || model.layers.length >= 16} className={button}
                  onClick={event => generate(event, "add")}>Add AI layer</button>
              </div>
            </form>
          </> : <p className="text-sm text-zinc-400">Select a layer to edit its material and geometry.</p>}
          </>}
        </aside>
      </div>
    </div>
  );
}
