import json, trimesh, numpy as np
from pathlib import Path
path=Path('lab')
data=[]
for name in ['tripo','mini']:
    m=trimesh.load(path/(name+'.glb'),force='mesh')
    m.apply_transform(np.linalg.inv(m.bounding_box_oriented.primitive.transform))
    v=m.vertices[:,[2,0,1]]/m.extents.max()
    data.append([v.round(6).flatten().tolist(),m.faces.flatten().tolist()])
js=Path('node_modules/three/build/three.cjs').read_text().replace('</script>',r'<\/script>')
html="""<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Jarvis Silicon • Package comparison</title>
<style>
body{background:#0a1018;color:#eaf1f7;margin:5vw;font:16px system-ui}small,b{color:#66dfbf;letter-spacing:1px}h1{font-size:clamp(28px,4vw,56px);margin:.3em 0}p{color:#aabccd;line-height:1.6}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:28px 0}article{border:1px solid #2b3949;border-radius:16px;background:#121e2b;padding:20px}h2{font-size:20px}canvas{width:100%;touch-action:none;cursor:grab}button{color:white;background:#203247;border:1px solid #36506b;border-radius:8px;padding:10px 18px;cursor:pointer}button:hover{background:#30536c}
</style>
<small>JARVIS SILICON &nbsp; / &nbsp; LOCAL MODEL TEST</small>
<h1>One chip, three outputs</h1>
<p>10 × 10 × 0.8 mm substrate with a 5 × 5 × 0.3 mm silicon die. Drag any view to rotate all three.</p>
<button onclick="pose(.56,.65)">Reset</button> <button onclick="pose(0,0)">Side</button> <button onclick="pose(1.57,0)">Top</button> <button onclick="explode()">Separate CAD layers</button>
<main>
<article><small>01 &nbsp; / &nbsp; TEXT TO CAD</small><h2>Qwen 7B + CadQuery</h2><canvas></canvas><b>2 solids · exact dimensions</b><p>107.8 s to draft. Both solids passed STEP reimport. This view uses the editable JSON.</p></article>
<article><small>02 &nbsp; / &nbsp; IMAGE TO MESH</small><h2>TripoSR</h2><canvas></canvas><b>1 mesh · 8,936 faces</b><p>25.0 s · Closed surface. Relative thickness was 62% above target.</p></article>
<article><small>03 &nbsp; / &nbsp; IMAGE TO MESH</small><h2>Hunyuan3D 2 Mini Fast</h2><canvas></canvas><b>1 mesh · 45,540 faces</b><p>223.9 s · Closed surface. Relative thickness was 35% above target.</p></article>
</main>
<p>Mesh views use neutral shading and align the longest bounding-box edge to 10 mm for comparison. Original GLBs remain unscaled. Relative thickness is the shortest oriented bounding-box edge divided by the longest. Timings are single CPU runs with different inputs and overlapping workloads.</p>
<script>const exports={};</script><script>"""+js+"""</script><script>
const T=exports, models="""+json.dumps(data,separators=(',',':'))+""", layers="""+(path/'qwen.json').read_text()+""".layers;
let x=.56,y=.65,die,views=[];
function pose(a,b){x=a;y=b;for(let draw of views)draw()}
function explode(){die.position.y=die.position.y>.1?.04:.25;pose(x,y)}
document.querySelectorAll('canvas').forEach((canvas,i)=>{
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-.86,.86,.78,-.78,.01,20), renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
 renderer.setSize(780,708,false);camera.position.z=4;
 const group=new T.Group();scene.add(group,new T.HemisphereLight(0xe2efff,0x91a4bb,1.55));
 const sun=new T.DirectionalLight(0xfff5e0,2.4);sun.position.set(3,6,4);scene.add(sun);
 if(i===0)layers.forEach((l,k)=>{
 const mesh=new T.Mesh(new T.BoxGeometry(l.width_mm/10,l.thickness_mm/10,l.depth_mm/10),new T.MeshStandardMaterial({color:k?0xb5c4dd:0x28896b}));
 mesh.position.y=(l.z_mm+l.thickness_mm/2-.55)/10;group.add(mesh);if(k)die=mesh;
 });else{
 let [v,f]=models[i-1],g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(f);g.computeVertexNormals();
 group.add(new T.Mesh(g,new T.MeshStandardMaterial({color:0x9fbbce,side:T.DoubleSide})));
 }
 views.push(()=>{group.rotation.set(x,y,0);renderer.render(scene,camera)});
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))pose(x+e.movementY*.012,y+e.movementX*.012)};
});pose(x,y)
</script>"""
(path/'compare.html').write_text(html)
