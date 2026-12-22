import test from "node:test";
import assert from "node:assert/strict";
import {assemble,inspectAssembly} from "../apps/web/src/lib/assembly-engine.ts";

function part(name,center,size,copies=1){
  return {name,copies,pieces:[{shape:"box",finish:"black",center,size,rotation:[0,0,0]}]};
}
const report=(...blocks)=>({device:true,blocks,flow:[0]});

test("align a detached front panel and preserve the source",()=>{
  const draft=report(part("housing",[0,0,0],[40,60,10]),part("touchscreen",[5,25,18],[36,40,2]));
  const fitted=assemble(draft);
  assert.deepEqual(fitted.blocks[1].pieces[0].center,[2,10,6]);
  assert.equal(fitted.blocks[1].pieces[1].finish,"display");
  assert.deepEqual(draft.blocks[1].pieces[0].center,[5,25,18]);
  assert.equal(assemble(fitted),fitted);
});
test("snap across one small axial gap and preserve accessories",()=>{
  const draft=report(part("cabinet",[0,0,0],[22,40,22]),part("knob",[1,2,14],[3,3,2]),part("remote control",[17,0,0],[2,6,2]));
  const fitted=assemble(draft);
  assert.deepEqual(fitted.blocks[1].pieces[0].center,[1,2,12]);
  assert.deepEqual(fitted.blocks[2],draft.blocks[2]);
});
test("use local offsets for rotated cameras",()=>{
  const camera=part("Camera",[0,0,0],[6,6,2]);
  camera.pieces[0].rotation=[0,90,0];
  const fitted=assemble(report(camera));
  assert.ok(fitted.blocks[0].pieces.at(-1).center[0]>1);
  assert.equal(fitted.blocks[0].pieces.at(-1).finish,"glass");
});
test("report interference, radial duplicates and requested components",()=>{
  const draft=report(part("cell",[0,0,0],[4,4,4]),part("board",[0,0,0],[4,4,4]),part("fans",[0,0,0],[2,2,2],4));
  assert.equal(inspectAssembly(draft,"with a camera").length,3);
});
test("respect user geometry and assembly budget",()=>{
  const edited=report({...part("motor",[0,0,0],[1,1,1]),origin:"User edited"});
  assert.equal(assemble(edited),edited);
  const large=assemble(report(...Array.from({length:24},()=>part("motor",[2,0,0],[1,1,1],16))));
  assert.ok(large.blocks.reduce((n,b)=>n+b.copies*b.pieces.length,0)<=512);
});
test("fit generic front controls without overlap, including inside electronics",()=>{
  const source=report(part("Housing",[0,0,0],[50,30,20]),part("Touchscreen",[0,15,10],[40,20,5]),
    part("Camera",[0,15,5],[5,5,5]),part("Doorbell Button",[0,15,15],[10,5,5]),
    part("Speaker",[0,15,25],[5,10,10]),part("Battery",[0,15,-5],[5,5,10]));
  const fitted=assemble(source);
  assert.equal(fitted.blocks[0].pieces.length,6);
  assert.equal(fitted.blocks[5].internal,true);
  assert.equal(fitted.blocks[2].pieces.at(-1).finish,"glass");
  assert.deepEqual(inspectAssembly(fitted,"camera speaker touchscreen battery"),[]);
  assert.equal(source.blocks[0].pieces.length,1);
});

import {missingLabels,inventory,placeSuggestion} from "../apps/web/src/lib/assembly-engine.ts";
test("find missing components and respect simple exclusions",()=>{
  const base=report(part("Touchscreen",[0,0,0],[12,8,1]));
  assert.deepEqual(missingLabels(base,"touchscreen with microphone, without a camera"),["microphone"]);
  assert.deepEqual(inventory(base),[{name:"Touchscreen",size:[12,8,1]}]);
});
test("attach a group on clear space without changing edited parts or workflow",()=>{
  const base=report({...part("Housing",[0,0,0],[20,10,4]),origin:"User edited"},part("Camera",[0,0,3],[4,4,2]));
  const original=structuredClone(base);
  const addition=part("Microphone",[8,9,10],[2,2,1]);
  const result=placeSuggestion(base,{needed:true,part:addition,mount:0,face:"front"});
  assert.deepEqual(base,original);
  assert.deepEqual(result.blocks.slice(0,2),original.blocks);
  assert.deepEqual(result.flow,base.flow);
  const [x,y,z]=result.blocks[2].pieces[0].center;
  assert.equal(z,2.5);
  assert.ok(Math.abs(x)>=3||Math.abs(y)>=3);
});
test("reject duplicates, oversize groups and occupied faces",()=>{
  const base=report(part("Box",[0,0,0],[20,10,4]),part("Display",[0,0,3],[20,10,2]));
  const add=(name,width)=>placeSuggestion(base,{needed:true,part:part(name,[0,0,0],[width,2,1]),mount:0,face:"front"});
  assert.throws(()=>add("display",2),/already/);
  assert.throws(()=>add("sensor",25),/No clear/);
  assert.throws(()=>add("sensor",2),/No clear/);
});
