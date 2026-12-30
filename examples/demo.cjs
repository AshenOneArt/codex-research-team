// Synthetic board only. No agent, API token, project file or real usage record.
const {execFileSync}=require("node:child_process");
const path=require("node:path");
const board=path.join(__dirname,"../scripts/board.cjs");
const {start}=require("../scripts/live.cjs");
const {openBoard}=require(board);
const assert=require("node:assert/strict");
const run=(...args)=>execFileSync(process.execPath,[board,...args.map(String)],
  {encoding:"utf8",windowsHide:true}).trim();

async function main(){
  const dir=run("init","主,主理人,A,B","演示数据 · 接口变慢了吗？","--observer","主理人","--limit",3);
  const post=(...a)=>run("post",dir,...a);
  const pool=(...a)=>run("pool",dir,...a);
  run("model",dir,"主","主理人","inherit","inherit","示例 · 统筹判断");
  run("model",dir,"主","A","gpt-6.2-sol","medium","示例 · 核对样本");
  run("model",dir,"主","B","gpt-6.3-astra","high","示例 · 复核跨服务时间线");
  post(1,"主",1,"roadmap","用户多等了 300 毫秒，先查两张报表能否直接比较。");
  post(1,"A",2,"evidence","两边开始计时的位置不同，暂时不能把差值都算成网络开销。",
    "--details","客户端从发起请求开始，服务端从出队开始。","--key");
  post(1,"主理人",3,"challenge","如果把排队时间加回去，能解释全部差异吗？");
  post(1,"B",4,"dissent","还有重试。一笔请求可能被服务端统计了两次。",3);
  run("ack",dir,"A",1,4);
  run("ack",dir,"B",1,2);
  post(1,"主理人",5,"decision","先对齐时间窗口，再看请求数是否相同。",3,
    "--adopt","2 先统一计时起点","--defer","4 对齐后仍有计数差就查重试",
    "--recap","A 继续用 Sol Medium 对齐编号，B 留在 Astra High 复核时间线，避免重建跨服务上下文。");
  post(2,"A",6,"evidence","同一批 100 个请求产生了 102 条服务记录。",5,"--key");
  post(2,"主理人",7,"decision","现在值得回头查重试。",6,
    "--adopt","6 计数仍然不同","--revisit","4 复核多出的两条记录");
  pool("add","主","T01","按请求编号核对重试","逐项检查重复编号和尝试次数","--kind","test");
  pool("assign","主","T01","A","已有请求编号");
  pool("start","A","T01");
  pool("submit","A","T01","sample-v1","两条重复记录都带有重试标记");
  pool("assign","主","T01","B","独立核对原始时间线");
  pool("start","B","T01");
  pool("accept","B","T01","sample-v1","按时间与编号复核，均为同一请求的第二次尝试");
  post(2,"B",8,"acceptance","重复的两条都来自重试，去重后请求数一致。",7,"--key");
  post(2,"主理人",9,"decision","报表的计数差已解释，用户多等的时间还不能完全归因。",8,
    "--adopt","4,8 重试记录和请求编号相互印证",
    "--recap","只核实了口径差异。还缺客户端逐请求耗时，当前样本不足以分解这 300 毫秒，停止派发。");
  const view=openBoard(dir).publicView();
  assert.deepEqual(view.recaps,[5,9]);
  assert.ok(view.pool.tasks[0].done);
  assert.ok(view.suggestions.every(x=>x.status==="采纳"));
  const server=await start(dir,"示例 · 接口延迟排查");
  if(process.argv.includes("--check")){
    try {
      const response=await fetch(server.url);
      assert.ok(response.ok && (await response.text()).includes("swarm-room"));
      console.log("Demo OK");
    } finally { server.close(); }
  } else {
    console.log("本机演示 · Local demo\n"+server.url+"\n记录 · "+dir+"\nCtrl+C 退出");
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
