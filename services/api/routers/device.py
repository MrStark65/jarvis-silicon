"""Generate bounded, declarative assemblies from arbitrary device descriptions."""
import json
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ValidationError, model_validator

from routers.package_model import local_worker
from services.assembly_fit import fit_parts
from services.llm.gemini import generate_json

router = APIRouter(prefix="/chips",tags=["device assembly"])
shapes = ["box","cylinder","ellipsoid","ring","cone","blade","tube"]
finishes = ["steel","black","white","glass","copper","green","blue","rubber","red","gold"]


class DeviceRequest(BaseModel):
    query: str = Field(min_length=2,max_length=1600)
    provider: Literal["gemini","qwen"]


class Piece(BaseModel):
    shape: str
    finish: str
    center: tuple[float,float,float]
    size: tuple[float,float,float]
    rotation: tuple[float,float,float]

    @model_validator(mode="after")
    def valid(self):
        if self.shape not in shapes or self.finish not in finishes:
            raise ValueError("unsupported geometry")
        if not all(abs(n)<=1000 for n in (*self.center,*self.rotation)) or not all(.001<=n<=1000 for n in self.size):
            raise ValueError("invalid transform")
        return self


class Part(BaseModel):
    name: str = Field(min_length=1,max_length=100)
    role: str
    inputs: str
    outputs: str
    copies: int = Field(ge=1,le=16)
    pieces: list[Piece] = Field(min_length=1,max_length=10)


class Assembly(BaseModel):
    name: str
    overview: str
    blocks: list[Part] = Field(min_length=1,max_length=24)
    flow: list[int] = Field(min_length=1,max_length=24)
    limits: str


def schema():
    def obj(**props):
        return dict(type="object",properties=props,required=list(props),additionalProperties=False)
    def array(item,lo,hi):
        return dict(type="array",items=item,minItems=lo,maxItems=hi)
    text={"type":"string"}
    vector=array({"type":"number"},3,3)
    piece=obj(shape={"enum":shapes},finish={"enum":finishes},center=vector,size=vector,rotation=vector)
    block=obj(name=text,role=text,inputs=text,outputs=text,copies={"type":"integer","minimum":1,"maximum":16},
              pieces=array(piece,1,10))
    return obj(name=text,overview=text,blocks=array(block,1,24),
               flow=array({"type":"integer"},1,24),limits=text)


SYSTEM="""Design the WHOLE physical object requested, including structure, moving parts, electronics,
power and accessories where relevant. For a single part, model its subparts. Only return JSON.
Use a common 3D coordinate system, Y up, X right, Z toward viewer. Center assembly at origin, overall
span about 100 units. Make parts touch at mounts. Do not stack everything at the origin.
Each block is one selectable component type with pieces in WORLD coordinates. center=[x,y,z],
size=[width,height,depth] full positive dimensions. rotation=[x,y,z] Euler degrees, zero by default.
Cylinder, tube, cone and ring axes are Y. Blade is elongated along X. copies=1 normally.
For radial symmetry copies=N repeats all pieces around the world Y axis every 360/N degrees.
For a quadcopter place one arm along +X, motor at its tip and rotor above it, each with copies=4.
For paired wheels use explicit positions. Include small features and contrasting materials.
Aim for 5-10 blocks and 12-24 pieces total. Short phrases for all text fields.
flow is a plausible signal, force or energy path using ZERO BASED block indices. State assumptions.
Use exactly this JSON schema: """


@router.post("/device")
def device(req:DeviceRequest):
    spec=schema()
    instructions=SYSTEM+json.dumps(spec,separators=(",",":"))
    data=(local_worker("draft",dict(context=req.query,instructions=instructions,schema=spec))
          if req.provider=="qwen" else generate_json(req.query,instructions))
    try:
        result=Assembly.model_validate(data)
    except ValidationError as exc:
        raise HTTPException(502,"Invalid assembly geometry. Try describing the object and its parts more precisely.") from exc
    count=len(result.blocks)
    originals=result.blocks
    if max(result.flow)==count and min(result.flow)>=1:
        result.flow=[i-1 for i in result.flow]
    if any(i<0 or i>=count for i in result.flow):
        result.flow=list(range(count))
        result.limits+=" · The generated path was invalid. Steps follow the component list."

    try:
        result=Assembly.model_validate(fit_parts(result.model_dump()))
    except ValidationError:
        pass  # Retain the validated original if a fit exceeds the scene bounds.
    if sum(b.copies*len(b.pieces) for b in result.blocks)>512:
        raise HTTPException(502,"Assembly is too dense. Split it into subassemblies.")
    report=result.model_dump()
    for index,b in enumerate(report["blocks"]):
        b["origin"]=("Added by fit rules" if index>=count else
                     "Adjusted by fit rules" if originals[index]!=result.blocks[index] else "AI generated")
        b.update(specs=f'{b["copies"]} instance(s) · {len(b["pieces"])} shapes per instance',evidence=[])
    return dict(**report,device=True,notes=[],package_prompt="")


class InventoryItem(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    size: tuple[float, float, float]

    @model_validator(mode="after")
    def valid_size(self):
        if not all(0 < n <= 10000 for n in self.size):
            raise ValueError("Invalid component bounds")
        return self


class CompletionRequest(DeviceRequest):
    inventory: list[InventoryItem] = Field(min_length=1, max_length=23)
    requested: str = Field(default="", max_length=100)


class Proposal(BaseModel):
    needed: bool
    mount: int
    face: Literal["front","back","left","right","top","bottom"]
    part: Part


@router.post("/device/suggest-part")
def suggest_part(req: CompletionRequest):
    """Return one candidate, never a replacement assembly."""
    part = schema()["properties"]["blocks"]["items"]
    part["properties"]["copies"] = {"enum":[1]}
    part["properties"]["pieces"]["maxItems"] = 5
    requested = req.requested.strip()
    existing = {item.name.strip().casefold() for item in req.inventory}
    if requested and requested.casefold() in existing:
        raise HTTPException(409, "That part is already in this assembly.")
    if requested:
        part["properties"]["name"] = {"enum":[requested]}
    props = {"needed":{"type":"boolean"}, "mount":{"enum":list(range(len(req.inventory)))},
             "face":{"enum":["front","back","left","right","top","bottom"]}, "part":part}
    spec = {"type":"object","properties":props,"required":list(props),"additionalProperties":False}
    instructions = """Review the product description against the existing inventory. Return one missing
physical component. When requested is nonempty, propose exactly that component. Otherwise prioritize
explicit omissions, then a necessary supporting component. Never duplicate a synonym. If none is
needed return needed=false and a placeholder part which will be ignored. Choose a zero-based mount
index and a face of that component. Design 1-5 pieces centered near local origin at the scale of
the inventory. The app translates the group onto that face. X right, Y up, Z front. Size is full
width, height, depth. Cylinder axis is Y. Rotation is XYZ Euler degrees. Keep text short.
Return only JSON conforming to this schema. """ + json.dumps(spec,separators=(",",":"))
    context = req.model_dump_json(exclude={"provider"})
    data = (local_worker("draft",dict(context=context,instructions=instructions,schema=spec))
            if req.provider=="qwen" else generate_json(context,instructions))
    if isinstance(data,dict) and data.get("needed") is False:
        return {"needed":False}
    try:
        proposal = Proposal.model_validate(data)
    except ValidationError as exc:
        raise HTTPException(502,"Invalid part proposal. Your design is unchanged.") from exc
    candidate = proposal.part
    if (not 0 <= proposal.mount < len(req.inventory) or candidate.copies!=1 or
            len(candidate.pieces)>5 or not candidate.name.strip() or
            (requested and candidate.name.strip().casefold()!=requested.casefold())):
        raise HTTPException(502,"The proposed part did not match the request.")
    if candidate.name.strip().casefold() in existing:
        return {"needed":False}
    return proposal.model_dump()
