// Read-only, loopback-only view of ONE board. No general file serving.
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const {fork} = require("node:child_process");
const {randomBytes} = require("node:crypto");
const {openBoard} = require("./board.cjs");

function start(dir,title="Swarm 讨论组",idleMs=15*60*1000) {
  const base="/"+randomBytes(18).toString("hex")+"/";
  const nonce=randomBytes(18).toString("base64");
  const asset=name=>fs.readFileSync(path.join(__dirname,"../assets",name),"utf8");
  const template=asset("chat.html").replace("__SWARM_DATA__",JSON.stringify({
    live:true,title:"Swarm",members:[],messages:[]
  })).replace("<script>",'<script nonce="'+nonce+'">');
  const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Swarm</title>'+
    '<link rel="icon" href="data:,"><body>'+template+
    '<style>'+asset("live.css")+'</style><script nonce="'+nonce+'">'+asset("pool.js")+'\n'+asset("live.js")+'</script></body></html>';
  const clients=new Set();
  let key,frame,idle,tick,origin;
  function refresh() {
    // Posts, handoffs, dispatches, task revisions and receipts are immutable.
    const files=fs.readdirSync(dir).filter(f=>/^(?:\d+|seat-\d+|dispatch-\d+|pool-\d+|ack-[a-f0-9-]+)\.json$/.test(f)).sort().join(",");
    if(key===files)return;
    const view=openBoard(dir).publicView();
    frame="data: "+JSON.stringify({title,...view})+"\n\n";
    key=files;
    for(const res of clients)res.write(frame);
  }
  refresh();
  function poll() {
    try {refresh();}
    catch {
      key=undefined;
      frame="event: unavailable\ndata: {}\n\n";
      for(const res of clients)res.write(frame);
    }
  }
  function expire() {
    clearTimeout(idle);
    if(!clients.size)idle=setTimeout(()=>server.close(),idleMs);
  }
  const server=http.createServer((req,res)=>{
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("Cross-Origin-Resource-Policy","same-origin");
    res.setHeader("Content-Security-Policy","default-src 'none'; connect-src 'self'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-"+nonce+"'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if(req.method!=="GET" || "http://"+req.headers.host!==origin ||
      (req.headers.origin && req.headers.origin!==origin) ||
      (req.url!==base && req.url!==base+"events" && req.url!==base+"status")){
      res.writeHead(404);res.end();return;
    }
    if(req.url===base){
      expire();
      res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});res.end(html);return;
    }
    // Observe existing event streams without opening one or extending the room's lifetime.
    if(req.url===base+"status"){
      res.writeHead(200,{"Content-Type":"application/json; charset=utf-8"});
      res.end(JSON.stringify({connected:clients.size>0,available:key!==undefined}));
      return;
    }
    poll();
    res.writeHead(200,{"Content-Type":"text/event-stream; charset=utf-8","Connection":"keep-alive"});
    res.write("retry: 2000\n"+frame);
    clients.add(res);
    expire();
    res.once("close",()=>{clients.delete(res);expire();});
  });
  server.on("close",()=>{clearTimeout(idle);clearInterval(tick);});
  return new Promise((resolve,reject)=>{
    server.once("error",reject);
    server.listen(0,"127.0.0.1",()=>{
      origin="http://127.0.0.1:"+server.address().port;
      let counter=0;
      tick=setInterval(()=>{
        if(!clients.size)return;
        poll();
        if(++counter%15===0)for(const res of clients)res.write(": keepalive\n\n");
      },1000);
      expire();
      resolve({url:origin+base,close:()=>{for(const res of clients)res.end();server.close();}});
    });
  });
}
module.exports={start};
if(require.main===module){
  const [target,title]=process.argv.slice(2);
  if(!target)throw Error("Usage: node live.cjs DIR [TITLE]");
  const dir=path.resolve(target);
  if(process.send) {
    Promise.resolve().then(()=>start(dir,title)).then(({url})=>process.send({url})).catch(e=>{
      process.send({error:e.message});process.exitCode=1;
    });
  } else {
    const child=fork(__filename,[dir,...(title?[title]:[])],{
      windowsHide:true,detached:true,stdio:["ignore","ignore","ignore","ipc"]
    });
    child.once("message",result=>{
      child.disconnect();child.unref();
      if(result.error){console.error(result.error);process.exitCode=1;}
      else console.log(result.url);
    });
    child.once("exit",code=>{if(code)process.exitCode=code;});
  }
}
