"""Isolated CadQuery validation of nominal device solids, all lengths in mm."""
import json
import sys
import cadquery as cq


def solid(piece, scale):
    x,y,z = (v*scale for v in piece["size"])
    shape = piece["shape"]
    direction = (0,1,0)
    if shape=="box":
        part=cq.Workplane().box(x,y,z).val()
    elif shape in ("cylinder","cone","tube") and abs(x-z)<1e-8:
        base=(0,-y/2,0)
        if shape=="cone":
            part=cq.Solid.makeCone(x/2,0,y,base,direction)
        else:
            part=cq.Solid.makeCylinder(x/2,y,base,direction)
            if shape=="tube":
                part=part.cut(cq.Solid.makeCylinder(x*.42,y,base,direction))
    elif shape=="ellipsoid":
        part=cq.Solid.makeSphere(.5,angleDegrees1=-90)
        part=part.transformGeometry(cq.Matrix([[x,0,0,0],[0,y,0,0],[0,0,z,0]]))
    else:
        return None
    # Three.js XYZ Euler rotations act on points in Z, Y, X order.
    for axis,angle in reversed(list(zip([(1,0,0),(0,1,0),(0,0,1)],piece["rotation"]))):
        if angle:
            part=part.rotate((0,0,0),axis,angle)
    return part.translate(tuple(n*scale for n in piece["center"]))


def check(data, path):
    assembly=cq.Assembly(name="Device")
    records=[]
    skipped=[]
    conflicts=[]
    invalid=[]
    for i,block in enumerate(data["blocks"]):
        for j,piece in enumerate(block["pieces"]):
            original=None if block.get("asset") else solid(piece,data["scale"])
            if original is None:
                skipped.append([i,j])
                continue
            for k in range(block["copies"]):
                obj=original.rotate((0,0,0),(0,1,0),360*k/block["copies"])
                if not obj.isValid() or obj.Volume()<=0:
                    invalid.append([i,j,k])
                    continue
                assembly.add(obj,name=f"Part_{i+1}_{j+1}_{k+1}")
                bounds=obj.BoundingBox()
                for other,box,index in records:
                    if index==i:
                        continue
                    if any(min(getattr(box,a+"max"),getattr(bounds,a+"max")) <=
                           max(getattr(box,a+"min"),getattr(bounds,a+"min"))+1e-7 for a in "xyz"):
                        continue
                    volume=sum(s.Volume() for s in obj.intersect(other).Solids())
                    if volume>1e-7:
                        conflicts.append([index,i,volume])
                records.append((obj,bounds,i))
    if path and records and not skipped and not invalid:
        assembly.export(path)
    return dict(solids=len(records),skipped=skipped,invalid=invalid,conflicts=conflicts)


if __name__=="__main__":
    print(json.dumps(check(json.load(sys.stdin),sys.argv[1] if len(sys.argv)>1 else None)))
