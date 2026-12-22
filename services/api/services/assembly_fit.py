"""Conservative display repairs for common degenerate AI assemblies. Relative units only."""
import math


def fit_parts(report):
    blocks=report["blocks"]
    changes=[]

    def single(term):
        return next((b for b in blocks if term in b["name"].lower() and len(b["pieces"])==1),None)

    def piece(shape,finish,center,size,rotation=(0,0,0)):
        return dict(shape=shape,finish=finish,center=center,size=size,rotation=rotation)

    def extra(name,role,copies,pieces):
        if len(blocks)<24 and not any(name.lower() in b["name"].lower() for b in blocks):
            blocks.append(dict(name=name,role=role,copies=copies,pieces=pieces,inputs="",outputs=""))
            changes.append("Added illustrative "+name.lower())

    core=single("body") or single("frame")
    motor=single("motor")
    rotor=single("propeller") or single("rotor")
    if core and motor and rotor and 2<=motor["copies"]<=8 and rotor["copies"]==motor["copies"]:
        hub=core["pieces"][0]
        m=motor["pieces"][0]
        n=motor["copies"]
        if math.hypot(m["center"][0],m["center"][2])<=max(hub["size"])*.75 and not single("arm"):
            s=max(hub["size"])
            hub.update(center=[0,-.2*s,0],size=[s,.05*s,s])
            core["pieces"].append(piece("box","black",[0,.222*s,0],[s,.035*s,s]))
            for x in (-.443,.443):
                for z in (-.443,.443):
                    core["pieces"].append(piece("cylinder","steel",[x*s,0,z*s],[.072*s,.41*s,.072*s]))
            r=1.85*s
            m.update(center=[r,.09*s,0],size=[.43*s,.34*s,.43*s],rotation=[0,0,0])
            motor["pieces"].extend([
                piece("cylinder","steel",[r,.26*s,0],[.35*s,.05*s,.35*s]),
                piece("cylinder","steel",[r,.32*s,0],[.11*s,.13*s,.11*s])])
            span=min(1.9*s,1.7*r*math.sin(math.pi/n))
            rotor["pieces"]=[piece("blade","black",[r,.32*s,0],[span,.047*s,.19*s]),
                             piece("cylinder","steel",[r,.35*s,0],[.17*s,.065*s,.17*s])]
            changes.append("Spread embedded motors and aligned rotors around a resized body")
            extra("Support arms","Carry the motors from the frame.",n,[
                piece("box","black",[(r+.4*s)/2,-.1*s,0],[r-.4*s,.14*s,.18*s]),
                piece("cylinder","black",[r,-.15*s,0],[.49*s,.14*s,.49*s])])
            extra("Battery","Supplies electrical power.",1,[piece("box","blue",[0,0,0],[.67*s,.28*s,.7*s])])
            extra("Controller board","Processes sensor signals and commands the motors.",1,[
                piece("box","green",[0,.18*s,0],[.81*s,.04*s,.81*s]),
                piece("box","black",[0,.21*s,0],[.33*s,.02*s,.33*s])])
            if not any("landing" in b["name"].lower() for b in blocks):
                extra("Landing feet","Cushion the frame when it rests on a surface.",n,[
                    piece("cylinder","steel",[1.3*s,-.32*s,0],[.08*s,.33*s,.08*s]),
                    piece("cylinder","rubber",[1.3*s,-.51*s,0],[.16*s,.075*s,.16*s])])
            if not any("esc" in b["name"].lower() or "speed control" in b["name"].lower() for b in blocks):
                extra("Motor speed controllers","Regulate power to the motors.",n,[
                    piece("box","green",[.92*s,-.012*s,0],[.51*s,.036*s,.2*s]),
                    piece("box","black",[.92*s,.03*s,0],[.34*s,.054*s,.15*s]),
                    piece("cylinder","copper",[1.4*s,-.006*s,.04*s],[.026*s,.5*s,.026*s],[0,0,90]),
                    piece("cylinder","black",[1.4*s,-.006*s,-.04*s],[.026*s,.5*s,.026*s],[0,0,90])])
            camera=single("camera")
            if camera:
                camera["pieces"]=[piece("box","black",[0,.39*s,.25*s],[.52*s,.34*s,.44*s]),
                    piece("cylinder","steel",[0,.4*s,.49*s],[.33*s,.08*s,.33*s],[90,0,0]),
                    piece("cylinder","black",[0,.4*s,.57*s],[.29*s,.11*s,.29*s],[90,0,0]),
                    piece("ellipsoid","glass",[0,.4*s,.63*s],[.235*s,.235*s,.07*s])]
                changes.append("Fitted a forward-facing camera lens")
    base=single("base")
    stand=single("stand")
    if base and stand:
        foot=base["pieces"][0]
        post=stand["pieces"][0]
        if foot["shape"]=="cylinder" and foot["size"][0]==foot["size"][1]>foot["size"][2] and not any(foot["rotation"]):
            w,_,t=foot["size"]
            foot["size"]=[w,t,w]
            delta=foot["center"][1]+t/2+post["size"][1]/2-post["center"][1]
            for b in blocks:
                if b!=base:
                    for p in b["pieces"]:
                        x,y,z=p["center"]
                        p["center"]=[x,y+delta,z]
            changes.append("Aligned round base and stand along Y")
    if changes:
        report["limits"]+=" · Automatic concept adjustments: "+"; ".join(changes)+"."
    return report
