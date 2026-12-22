import test from "node:test";
import assert from "node:assert/strict";
import {BoxGeometry,Group,Mesh} from "three";
import {tvLayout} from "../apps/web/src/lib/tv-layout.ts";
import {detachedParts} from "../apps/web/src/lib/assembly-check.ts";

const query="make a smart TV with ai intigration";
const source={name:"Smart TV",device:true,blocks:["TV Body","Screen","Audio System","AI Processor","Remote Control","Power Supply","Mounting Bracket"].map(name=>({name}))};

// Coordinates returned by local Qwen for the original prompt.
source.blocks[0].pieces=[{center:[0,0,0],size:[80,50,20]}];
source.blocks[1].pieces=[{center:[0,20,10],size:[70,40,5]}];
source.blocks[3].pieces=[{center:[0,0,15],size:[10,10,10]}];

test("TV panel is flush with front, processor is inside, accessory is separate",()=>{
  const fitted=tvLayout(source,query);
  assert.equal(fitted.original,source);
  assert.deepEqual(fitted.original.blocks[1].pieces[0].center,[0,20,10]);
  assert.equal(fitted.blocks.length,10);
  assert.equal(tvLayout(fitted,query),fitted);
  const get=name=>fitted.blocks.find(b=>b.name===name);
  const body=get("TV Body").pieces[0];
  const screen=get("Screen").pieces[0];
  assert.deepEqual(screen.center.slice(0,2),body.center.slice(0,2));
  assert.equal(screen.center[2]-screen.size[2]/2,body.center[2]+body.size[2]/2);
  assert.equal(screen.size[0]/screen.size[1],16/9);
  assert.ok(get("AI Processor").pieces.every(p=>p.center[2]+p.size[2]/2<-.8&&p.center[2]-p.size[2]/2>-4.1));
  assert.ok(get("Remote Control").accessory);
  assert.deepEqual(fitted.flow.map(id=>fitted.blocks[id].name),["Input board","AI Processor","Screen"]);
});

test("leave chips, manually edited reports, unrelated devices and TV remotes alone",()=>{
  assert.equal(tvLayout(source,"make a TV remote"),source);
  for(const report of [{...source,device:false},{...source,name:"Laptop"},{...source,blocks:[...source.blocks,{origin:"User edited",name:"Button"}]}]){
    assert.equal(tvLayout(report,report.name),report);
  }
});

test("detect isolated geometry but ignore accessories and pieces linked through intermediate mounts",()=>{
  const root=new Group();
  [0,2,1,8,12].forEach((x,id)=>{
    const mesh=new Mesh(new BoxGeometry());
    mesh.position.x=x;
    mesh.userData.component=id;
    root.add(mesh);
  });
  assert.deepEqual(detachedParts(root,{blocks:[{},{},{},{},{accessory:true}]}),[3]);
});
