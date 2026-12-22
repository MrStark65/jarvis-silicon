import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const cover=process.argv.includes('--cover');
const preview=cover||process.argv.includes('--preview');
const tmp=mkdtempSync('/private/tmp/js-launch-');
const server=createServer(async(req,res)=>{
 try{
 const path=req.url.slice(1).replace('?preview','').replace('?cover','');
 if(req.method==='POST'&&path.startsWith('frame/')){
   const chunks=[];for await (const p of req)chunks.push(p);
   const data=Buffer.concat(chunks);if(Number(path.split('/')[1])%135===0)console.log('render',path);
   if(preview)writeFileSync(tmp+'/'+Number(path.split('/')[1])+'.jpg',data);
   else if(!encoder.stdin.write(data))await once(encoder.stdin,'drain');
   res.end('ok');return;
 }
 if(path==='done'){res.end('ok');finish();return}
 if(path.startsWith('fail?')){console.log(decodeURIComponent(path));res.end('fail');finish(true);return;}
 if(['package.json.data','counter.json','workflow-preview.png','studio.png','workspace.png'].includes(path)){
  res.setHeader('Content-Type',path.endsWith('png')?'image/png':'application/json');
  res.end(readFileSync((path.endsWith('png')?'../':'')+path));return;
 }
 if(!path.match(/^(?:three\/[a-zA-Z0-9_\-./]+\.js|film\.html|intercom.glb|smart-tv.glb|quadcopter-fixed.glb|component-review.png)$/)||path.includes('..'))throw Error();
 const data=readFileSync(path.startsWith('three/')?'../../node_modules/'+path:path==='film.html'?path:'../'+path);
 res.setHeader('Content-Type',path.endsWith('js')?'text/javascript':path.endsWith('html')?'text/html':path.endsWith('png')?'image/png':'model/gltf-binary');
 res.end(data);
 }catch{res.writeHead(404).end()}
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port;
console.log(tmp);
const encoder=preview?null:spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','-','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','16','-pix_fmt','yuv420p',tmp+'/silent.mp4'],{stdio:['pipe','inherit','inherit']});
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless','--enable-unsafe-swiftshader','--disable-background-networking','--disable-background-timer-throttling','--user-data-dir='+tmp+'/browser',url+'/film.html'+(cover?'?cover':preview?'?preview':'')],{stdio:'ignore'});
const timeout=setTimeout(()=>finish(true),900000);
async function finish(failed=false){
 clearTimeout(timeout);chrome.kill();server.close();
 if(encoder){encoder.stdin.end();await once(encoder,'exit')}
 console.log(failed?'error':'finished',tmp);process.exit(failed?1:0);
}
