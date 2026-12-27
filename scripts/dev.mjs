import http from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {extname} from 'node:path';
import handler from '../api/community.js';
await mkdir('.local',{recursive:true});
process.env.ATLAS_LOCAL_DB ||= '.local/atlas.sqlite';
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.pdf':'application/pdf','.webp':'image/webp','.png':'image/png'};
const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/api/community') return await handler(req,res);
    const file=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));
    if(!/^(?:[\w-]+\.html|(?:assets|downloads)\/[\w.-]+)$/.test(file)) {res.writeHead(404);return res.end();}
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'});res.end(data);
  } catch {res.writeHead(404);res.end();}
});
server.listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('Study Atlas: http://127.0.0.1:'+server.address().port));
