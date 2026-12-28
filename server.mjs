import http from 'node:http';
import {readFile} from 'node:fs/promises';
const map={'/':['public/index.html','text/html; charset=utf-8'],'/app.mjs':['public/app.mjs','text/javascript; charset=utf-8'],'/style.css':['public/style.css','text/css; charset=utf-8'],'/src/engine.mjs':['src/engine.mjs','text/javascript; charset=utf-8'],'/data/finance.json':['data/finance.json','application/json; charset=utf-8']};
const server=http.createServer(async(req,res)=>{const path=new URL(req.url,'http://localhost').pathname,item=map[path];if(req.method!=='GET'||!item){res.writeHead(404);return res.end('Not found');}try{const data=await readFile(new URL(item[0],import.meta.url));res.writeHead(200,{'Content-Type':item[1],'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});res.end(data);}catch{res.writeHead(500);res.end('File unavailable');}});
const port=Number(process.env.PORT)||3000;server.listen(port,'0.0.0.0',()=>console.log('Open http://localhost:'+port));
