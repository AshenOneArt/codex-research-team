// Per-board work queue. Publishing a new revision is a compare-and-set operation.
// Agents do the work. The queue only grants reservations and records evidence.
const fs = require("node:fs");
const path = require("node:path");
const {parseArgs} = require("node:util");
const check = (ok, message) => { if (!ok) throw Error(message); };
const item = (s,id) => s.tasks.find(t=>t.id===id);
const active = t => t.review ? t.reviewer : (t.done ? null : t.owner);
const free = (s,who) => !s.tasks.some(t=>active(t)===who);
const list = value => [...new Set((value||"").split(",").map(v=>v.trim()).filter(Boolean))];
const required = text => {check(text?.trim(),"请补充具体内容或理由");return text.trim();};
function scope(value) {
  const key=path.posix.normalize(value.replaceAll("\\","/")).replace(/\/$/,"").toLowerCase();
  check(key && key!=="." && key!==".." && !key.startsWith("../") && !key.startsWith("/") &&
    !/[:*?]/.test(key) && !key.split("/").some(p=>/[. ]$/.test(p)),
    "写入范围需用项目相对路径或 @runner 等共享资源名");
  return key;
}
function overlaps(a,b) {
  return a===b || a.startsWith(b+"/") || b.startsWith(a+"/");
}
function downstreamOf(s,id) {
  // A task can depend only on earlier entries, so one pass covers the full chain.
  const affected=new Set([id]);
  for(const t of s.tasks)if(t.deps.some(d=>affected.has(d)))affected.add(t.id);
  return affected;
}
function loadPool(dir,files) {
  const rev=files.reduce((n,f)=>Math.max(n,Number(/^pool-(\d+)\.json$/.exec(f)?.[1]||0)),0);
  const s=rev?JSON.parse(fs.readFileSync(path.join(dir,"pool-"+rev+".json"),"utf8")):
    {rev:0,tasks:[],pause:""};
  check(s.rev===rev,"任务池版本不一致");
  return s;
}
function constraints(s,t) {
  const unmet=t.deps.filter(id=>!item(s,id).done);
  const locks=s.tasks.filter(o=>o!==t && !o.done && (o.owner||o.review) &&
    o.writes.some(a=>t.writes.some(b=>overlaps(a,b)))).map(o=>o.id);
  return {unmet,locks};
}
function available(s,t,members,who) {
  return members.includes(who)&&free(s,who)&&(!t.review||!t.authors.includes(who));
}
function eligible(s,t,members) {
  return t.bids.filter(b=>available(s,t,members,b.who));
}
function describe(s,t,members) {
  const {unmet,locks}=constraints(s,t);
  const downstream=s.tasks.filter(o=>!o.done&&o.deps.includes(t.id));
  const candidates=eligible(s,t,members).map(b=>b.who);
  const who=active(t);
  const status=t.done?"已通过":who&&!members.includes(who)?"待交接":t.block?"受阻":
    who?(t.started?(t.review?"审核中":"执行中"):"待接手"):
    unmet.length?"等依赖":locks.length?"等资源":candidates.length>1?"待协调":
    t.review?"待审核":t.failure?"待返工":"可认领";
  // An unblock or a review on the critical path outranks starting unrelated work.
  const priority=t.failure||downstream.length||(t.help&&item(s,t.help).block)?0:
    t.review?2:t.help?3:t.kind==="test"?4:1;
  return {...t,status,who,unmet,locks,candidates,priority,unlocks:downstream.length};
}
function view(s,members) {
  const tasks=s.tasks.map(t=>describe(s,t,members));
  const seats=members.map(id=>{
    const current=tasks.find(t=>t.who===id);
    const bids=tasks.filter(t=>t.bids.some(b=>b.who===id)).map(t=>t.id);
    return {id,current:current?.id,bids,status:current?.status ||
      (bids.length?"已申请":tasks.length?"可接单":"未登记任务")};
  });
  return {rev:s.rev,pause:s.pause,tasks,seats};
}
function queue(s,members,who) {
  if(s.pause || (who&&!free(s,who)))return [];
  return view(s,members).tasks.filter(t=>!t.done&&!t.who&&!t.unmet.length&&!t.locks.length &&
    (!who||!t.review||!t.authors.includes(who)))
    .sort((a,b)=>a.priority-b.priority || b.unlocks-a.unlocks || a.changed-b.changed);
}
function mutate(s,members,args) {
  const [op,actor,id,...rest]=args;
  check(members.includes(actor),"请用当前在岗成员身份");
  const lead=actor==="主";
  const changes=[];
  function record(t,note) {
    t.changed=s.rev+1;
    t.history.push({actor,op,note,at:Date.now()});
    changes.push(t.id+" "+note);
  }
  if(op==="pause"||op==="resume"){
    check(lead&&args.length===3,"主代理需记录暂停或恢复原因");
    const reason=required(id);
    s.pause=op==="pause"?reason:"";
    s.pauseHistory=[...(s.pauseHistory||[]),{op,actor,reason,at:Date.now()}];
    return [op+" "+reason];
  }
  check(!s.pause || ["block","release","note"].includes(op),"已暂停，不再派发");
  if(op==="add"){
    const {positionals,values}=parseArgs({args:rest,allowPositionals:true,options:{
      deps:{type:"string"},writes:{type:"string"},kind:{type:"string",default:"dev"},help:{type:"string"}
    }});
    check(/^T\d{1,8}$/.test(id)&&!item(s,id),"使用未占用的任务编号，如 T01");
    check(positionals.length===2,"add 作者 T01 标题 验收条件 [--deps T00] [--writes 范围] [--kind dev|test|integration] [--help T00]");
    const deps=list(values.deps),writes=[...new Set(list(values.writes).map(scope))];
    check(deps.every(d=>item(s,d)),"按依赖顺序建单，前置任务必须已存在");
    check(["dev","test","integration"].includes(values.kind),"未知类别");
    if(values.help!==undefined){
      const target=item(s,values.help);
      check(target&&!target.done&&!deps.some(d=>downstreamOf(s,target.id).has(d)),"支援任务不能等待被支援项完成");
      check(!writes.some(a=>target.writes.some(b=>overlaps(a,b))),"支援者不得占用原任务写入范围");
    }
    const t={id,title:required(positionals[0]),criteria:required(positionals[1]),kind:values.kind,
      help:values.help,deps,writes,owner:null,reviewer:null,authors:[],bids:[],history:[]};
    s.tasks.push(t);record(t,"创建任务");return changes;
  }
  function reserve(t,who,reason,direct=false){
    const {unmet,locks}=constraints(s,t);
    check(!t.done&&!active(t)&&!unmet.length&&!locks.length,"任务未解锁或已被占用");
    check(available(s,t,members,who),"须为在岗且空闲的执行成员，作者不能审核自己的任务");
    check(direct||t.bids.some(b=>b.who===who),"需本人申请");
    if(t.review){
      t.reviewer=who;
      delete t.reviewBackfill;
    }else t.owner=who;
    t.started=false;
    t.bids=[];
    record(t,"待 "+who+(t.review?" 接手审核，":" 接手实施，")+required(reason));
  }
  if(op==="dispatch"){
    check(lead&&args.length===2,"dispatch 主");
    // Each reservation can remove a competing bid on a different task.
    while(true){
      const candidate=queue(s,members).find(t=>t.candidates.length===1);
      if(!candidate)break;
      const t=item(s,candidate.id),[bid]=eligible(s,t,members);
      reserve(t,bid.who,"唯一空闲申请人，"+bid.reason);
    }
    return changes;
  }
  const t=item(s,id);
  check(t,"任务不存在");
  const mine=active(t)===actor;
  const one=()=>{check(rest.length===1,"需要一个理由或进度说明");return required(rest[0]);};
  if(op==="bid"||op==="withdraw"){
    check(!t.done&&!active(t),"只可申请未分配的任务");
    check(!t.review||!t.authors.includes(actor),"实现者不能审核自己的任务");
    const reason=one();
    t.bids=t.bids.filter(b=>b.who!==actor);
    if(op==="bid")t.bids.push({who:actor,reason});
    record(t,(op==="bid"?"申请 · ":"撤回 · ")+reason);
  }else if(op==="assign"){
    check(lead&&rest.length===2,"assign 主 T01 成员 决定依据");
    reserve(t,rest[0],rest[1],true);
  }else if(op==="take"){
    check(!rest.length&&eligible(s,t,members).length===1,"有竞争或无空闲申请人，请协调");
    reserve(t,actor,"按申请自主领取");
  }else if(op==="start"){
    const backfill=rest.length===1&&rest[0]==="--backfill";
    check(mine&&!t.started&&!t.block&&(!rest.length||backfill),"需先取得任务且尚未登记开工");
    check(!backfill||t.review,"--backfill 只用于如实补录已核对过的送审版本");
    t.started=true;
    if(t.review)t.reviewBackfill=backfill;
    if(!t.review&&!t.authors.includes(actor))t.authors.push(actor);
    record(t,t.review?(backfill?"补录审核，实际开始时间未登记 · ":"登记开始审核 · ")+t.version:"开始实施");
  }else if(op==="release"){
    check(active(t)&&(lead||mine),"仅本人或主代理可在原执行者停工后释放");
    const previous=active(t);
    if(t.review){t.reviewer=null;delete t.reviewBackfill;}else t.owner=null;
    t.started=false;t.block="";
    record(t,"释放 "+previous+" 的任务 · "+one());
  }else if(op==="note"){
    record(t,one());
  }else if(op==="block"||op==="unblock"){
    check(mine&&t.started,"只有执行者能更新阻塞状态");
    const reason=one();
    t.block=op==="block"?reason:"";
    record(t,(t.block?"受阻 · ":"恢复 · ")+reason);
  }else if(op==="submit"){
    check(mine&&t.started&&!t.review&&!t.block&&rest.length===2,"实施者需提交版本和检查依据");
    const version=required(rest[0]);
    t.versions??=[];
    check(!t.versions.includes(version),"请给本次送审使用新版本号");
    t.versions.push(version);
    t.version=version;t.evidence=required(rest[1]);
    t.started=false;t.review=true;t.failure="";
    record(t,"提交 "+t.version+" · "+t.evidence);
  }else if(op==="accept"||op==="reject"){
    check(mine&&t.started&&t.review&&!t.block&&!t.authors.includes(actor),"必须由独立审核人处理");
    check(rest.length===2&&required(rest[0])===t.version,"验收版本不一致或缺证据");
    const reason=required(rest[1]);
    t.done=op==="accept";t.review=false;t.started=false;
    if(!t.done){t.failure=reason;t.owner=null;t.reviewer=null;}
    record(t,(t.reviewBackfill?"补录 · ":"")+(t.done?"通过 ":"退回 ")+t.version+" · "+reason);
    delete t.reviewBackfill;
  }else if(op==="reopen"){
    check(lead&&t.done,"由主代理依据新证据重开已完成任务");
    const affected=downstreamOf(s,t.id),reason=one();
    for(const x of s.tasks){
      if(!affected.has(x.id))continue;
      check(!active(x),"请先停工并释放下游任务 "+x.id);
      if(x.done||x.review){
        x.done=false;x.review=false;x.owner=null;x.reviewer=null;x.bids=[];
        x.failure=id+" 重开 · "+reason;
        record(x,x.failure);
      }
    }
  }else throw Error("未知任务操作 "+op);
  return changes;
}
function run(dir,args,openBoard,publish) {
  for(let attempt=0;attempt<12;attempt++){
    const {files,workers}=openBoard(dir);
    const members=workers(Infinity);
    const s=loadPool(dir,files);
    const [op,actor]=args;
    if(!op||op==="list")return view(s,members);
    if(op==="next"){
      check(members.includes(actor),"next 需要在岗成员名");
      return queue(s,members,actor);
    }
    const changes=mutate(s,members,args);
    if(!changes.length)return {rev:s.rev,changes};
    s.rev++;
    try {
      publish(dir,"pool-"+s.rev+".json",s);
      return {rev:s.rev,changes};
    }catch(e){
      if(e.code!=="EEXIST")throw e;
    }
  }
  throw Error("任务池正在并发更新，请重新读取后再申请");
}
module.exports={run,loadPool,view};
