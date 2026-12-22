// Run with node --experimental-strip-types --test tests/quad-layout.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {quadLayout} from "../apps/web/src/lib/quad-layout.ts";

const draft = {
  name: "Quadcopter Drone", device: true,
  blocks: ["Frame", "Motors", "Propellers", "Flight Controller", "ESCs", "Custom payload"]
    .map(name => ({name, copies: 1, pieces: [{size:[30,50,3]}, {size:[20,40,2]}]}))
};

test("multi-panel drafts share four arm, motor and rotor mounts", () => {
  const result = quadLayout(draft, "Quadcopter with GPS and camera");
  const find = name => result.blocks.find(b => b.name === name);
  assert.equal(result.original, draft);
  assert.equal(quadLayout(result, "Quadcopter"), result);
  assert.match(result.limits, /Custom payload/);
  assert.ok(find("Camera") && find("GPS"));
  assert.ok(find("Frame").pieces.slice(0,2).every(p => p.size[1] < p.size[2]));
  const [arm,motor,prop] = ["Arms","Motors","Propellers"].map(find);
  for (const block of [arm,motor,prop]) assert.equal(block.copies,4);
  const axis = p => [p.center[0],p.center[2]];
  assert.deepEqual(axis(arm.pieces[1]),axis(motor.pieces[0]));
  assert.deepEqual(axis(motor.pieces[0]),axis(prop.pieces[0]));
  assert.ok(prop.pieces[0].size[0] < 2*axis(motor.pieces[0])[0]);
});

test("skip manual changes, chips, other rotor counts and standalone accessories", () => {
  for (const source of [
    {...draft, device:false}, {...draft, name:"Hexacopter drone"},
    {...draft, blocks:[{name:"Frame",origin:"User edited"}]},
    {...draft, name:"Camera",blocks:[{name:"Lens"}]}
  ]) assert.equal(quadLayout(source,"for a quadcopter"),source);
});
