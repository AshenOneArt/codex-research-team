// Local, per-run evidence log. Each author publishes their own UTF-8 report.
// This is a collaboration convention, not access control over the shared disk.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {randomUUID} = require("node:crypto");
const {parseArgs} = require("node:util");
const pool = require("./pool.cjs");

const phases = ["mode","roadmap","proposal","progress","evidence","suggestion","challenge","dissent","review","correction","decision","acceptance"];
const independent = kind => kind==="proposal" || kind==="review";
const check = (valid, message) => { if (!valid) throw Error(message); };
const defaultLimit = 10;
function body(text) {
  if (text === "-") text = fs.readFileSync(0, "utf8").replace(/^\uFEFF/, "");
  check(text && text.trim(), "Supply a public report or use - for UTF-8 stdin");
  return text.trim();
}
function summary(text,flexible) {
  const value=body(text);
  // Only flag obvious receipt headers. The author decides how to explain the finding.
  if(flexible)check(!/^(?:(?:已读|收到|已确认|已阅)[\s，,。:：]*#|#)\s*\d/u.test(value),
    "请先用一句话说清发现和影响，编号放在下一行，已读请单独使用 ack");
  return value;
}
function publish(dir, name, record) {
  // The final name only becomes visible once all bytes are written. link never replaces a record.
  const temp = path.join(dir, randomUUID() + ".part");
  fs.writeFileSync(temp, JSON.stringify(record, null, 2) + "\n", {flag:"wx",mode:0o600});
  try {
    fs.linkSync(temp,path.join(dir,name));
  } catch (e) {
    if (e.code === "EEXIST") throw Object.assign(Error("Duplicate id. Use a new id and cite the original in a correction."),{code:e.code});
    throw e;
  } finally {
    fs.unlinkSync(temp);
  }
}
function number(value) {
  check(/^[1-9][0-9]{0,9}$/.test(value), "Use a positive number without leading zeros");
  return Number(value);
}
const load = (dir,file) => JSON.parse(fs.readFileSync(path.join(dir,file),"utf8"));
const verdicts={adopt:"采纳",defer:"暂缓",reject:"放弃",revisit:"重查"};
const isEvidence=m=>["evidence","review","correction","acceptance"].includes(m.kind);
const byPublication=(a,b)=>(a.publicAt??a.at)-(b.publicAt??b.at)||a.at-b.at||a.id-b.id;

// A successful spawn is recorded by the coordinator, not inferred from a role or a plan.
// Model availability is checked in the client, not against a frozen list here.
function dispatchInfo({model,effort},member){
  check(typeof model==="string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(model) &&
    typeof effort==="string" && /^(?:inherit|default|low|medium|high|xhigh|max|ultra|persistent)$/.test(effort),
    "请填写派发时的模型 ID 和推理强度，完整继承用 inherit inherit");
  check(model==="inherit"?member!=="主"&&effort!=="default":effort!=="inherit",
    "请区分沿用主代理与所选模型的默认强度");
  const pretty=model==="inherit"?"沿用主模型":model.replace(/^gpt-([\d.]+)-([a-z])([a-z]*)$/,(_,v,c,s)=>v+" "+c.toUpperCase()+s);
  const strength=effort==="default"?"默认强度":effort==="xhigh"?"XHigh":effort[0].toUpperCase()+effort.slice(1);
  return {model,effort,label:effort==="inherit"?"沿用主代理":pretty+" · "+strength};
}

// Work only from released reports. Reading this view never writes a receipt.
function decisionView(groups,chair,round) {
  const messages=groups.flatMap(g=>g.entries||[]).sort(byPublication);
  const invitations=new Set(messages.filter(m=>m.kind==="challenge").map(m=>m.id)),latest=new Map();
  const keyed=new Map(messages.filter(m=>m.key).map(m=>[m.id,m]));
  const recaps=new Map(),closed=new Set(),rounds=new Set();
  let furthest=0;
  for(const m of messages){
    // Arrival order matters. A new post can still belong to a much older round.
    if((isEvidence(m)||m.key)&&(m.round<furthest||recaps.has(m.round)||closed.has(m.reply)))m.late=true;
    rounds.add(m.round);
    furthest=Math.max(furthest,m.round);
    if(m.kind!=="decision")continue;
    if(m.recap)recaps.set(m.round,m.id);
    if(m.challenge){
      invitations.delete(m.challenge);
      closed.add(m.challenge);
    }
    for(const result of m.outcomes||[]){
      const target=keyed.get(result.id);
      if(!target)continue;
      closed.add(result.id);
      latest.set(result.id,{...result,decision:m.id,by:m.author});
      // Each explicit signed disposition is also a receipt, including before a handoff.
      if(m.author!==target.author&&!target.known.includes(m.author))target.known.push(m.author);
    }
  }
  const suggestions=[...keyed.values()].map(m=>{
    const result=latest.get(m.id);
    return result??{id:m.id,status:chair===m.author||m.known.includes(chair)?"待裁定":"待审阅"};
  });
  // Unmarked late evidence merits a look, not an automatic change of plan.
  const lateEvidence=messages.filter(m=>m.late&&!m.key&&m.author!==chair&&!m.known.includes(chair)).map(m=>m.id);
  const missingRecaps=[...rounds].filter(n=>n<round&&!recaps.has(n)).sort((a,b)=>a-b);
  return {chair,invitations:[...invitations],suggestions,lateEvidence,missingRecaps,recaps:[...recaps.values()]};
}
function outcomesOf(values,view,reply) {
  const items=new Map(view.suggestions.map(s=>[s.id,s]));
  const results=new Map();
  for(const [flag,status] of Object.entries(verdicts)){
    for(const value of values[flag]||[]){
      const match=/^(\d+(?:,\d+)*)\s+([\s\S]+)$/.exec(value.trim());
      check(match,"请写建议编号和具体理由，如 --defer '12 等同输入数据齐后复核'");
      for(const id of match[1].split(",").map(number)){
        check(items.has(id),"请引用已公开的关键建议 #"+id);
        check(!results.has(id),"同一次决定不能重复处理 #"+id);
        results.set(id,{id,status,reason:match[2].trim()});
      }
    }
  }
  // Only outstanding direct responses to this invitation need a disposition.
  // No quorum and no cross-topic barrier.
  if(view.invitations.includes(reply)){
    const missing=view.groups.flatMap(g=>g.entries||[]).filter(m=>m.reply===reply&&m.key&&
      !items.get(m.id).decision&&!results.has(m.id)).map(m=>"#"+m.id);
    check(!missing.length,"请回应这次征询收到的关键建议（可暂缓） "+missing.join("、"));
  }
  return [...results.values()];
}
// Modes describe a plan. Only an explicitly chosen group submits sealed reports.
function modeRecord(args,members,observer,flexible) {
  const [r,author,n,mode,text,...flags]=args;
  const round=number(r),id=number(n);
  check((author==="主" || author===observer) && members.includes(author) && mode?.trim(),
    "mode DIR ROUND AUTHOR ID MODE TEXT [--proposals A,B] [--reviews B,C]");
  const {values}=parseArgs({args:flags,options:{
    explore:{type:"string"},verify:{type:"string"},proposals:{type:"string"},reviews:{type:"string"}
  }});
  function seats(value){
    if(value===undefined)return [];
    const ids=value.split(",").map(s=>s.trim());
    check(new Set(ids).size===ids.length && ids.every(s=>members.includes(s) && s!==observer),
      "请使用本轮执行成员，组内不重复，主理人不参评");
    return ids;
  }
  // Preserve the original grouping conventions for existing runs and old flags.
  const legacy=values.explore!==undefined || values.verify!==undefined;
  const explicit=values.proposals!==undefined || values.reviews!==undefined;
  check(!legacy || !explicit,"旧分组参数和独立提交名单请分开使用");
  const oldDefault=!flexible && !legacy && !explicit;
  const explore=oldDefault && mode==="探索"?members:seats(values.explore);
  const verify=oldDefault && mode==="验证"?members:seats(values.verify);
  const proposals=explicit?seats(values.proposals):explore;
  const reviews=explicit?seats(values.reviews):[...new Set([...explore,...verify])];
  const detail=[mode.endsWith("模式")?mode:mode+"模式"];
  if(proposals.length)detail.push("独立提案 "+proposals.join("、"));
  if(reviews.length)detail.push("独立复评 "+reviews.join("、"));
  return {id,round,author,kind:"mode",mode,explore,verify,proposals,reviews,members,
    text:summary(text,flexible)+"\n"+detail.join(" · "),at:Date.now()};
}
function openBoard(dir) {
  const info = load(dir,"brief.json");
  check(info.format === "research-swarm/1", "Invalid board");
  const files=fs.readdirSync(dir);
  const changes=files.filter(f=>/^seat-[0-9]+\.json$/.test(f)).map(f=>load(dir,f)).sort((a,b)=>a.seq-b.seq);
  const dispatches=new Map(files.filter(f=>/^dispatch-\d+\.json$/.test(f)).map(f=>{
    const d=load(dir,f);
    return [d.member,d];
  }));
  // Snapshot the known settings when writing, before any sealed batch is released.
  function stamp(entry){
    const d=dispatches.get(entry.author);
    if(d)entry.dispatch=dispatchInfo(d,entry.author);
    return entry;
  }
  let records;
  const reports=()=>records??=files.filter(f=>/^[1-9][0-9]*\.json$/.test(f)).map(f=>{
    const m=load(dir,f);
    return {...m,at:m.at || Math.floor(fs.statSync(path.join(dir,f)).mtimeMs)};
  });
  function roster(round,phase) {
    let current=info.members;
    for (const c of changes) {
      if (round<c.round || (round===c.round && phase==="proposal" && c.keepProposal)) continue;
      current=current.map(id=>id===c.from?c.to:id);
    }
    if(!independent(phase))return current;
    const plan=reports().find(m=>m.round===round && m.kind==="mode");
    if(!plan)return info.limit==null?current:[];
    // Join by seat position so a replacement takes over only its own duties.
    const assigned=new Set(phase==="proposal"?(plan.proposals??plan.explore):
      (plan.reviews??[...plan.explore,...plan.verify]));
    return current.filter((_,i)=>assigned.has((plan.seats??plan.members)[i]));
  }
  // An observer can publish decisions without taking work or accumulating a
  // receipt obligation for every message. A handoff preserves the role.
  const observerAt=round=>roster(round)[info.members.indexOf(info.observer)];
  const workers=round=>roster(round).filter((_,i)=>i!==info.members.indexOf(info.observer));
  // The CLI and the live view must apply the same release rules on the server.
  function publicView() {
    const records=reports().sort((a,b)=>a.round-b.round || a.id-b.id);
    const latest=Math.max(1,records.at(-1)?.round || 1,changes.at(-1)?.round || 1);
    const groups=[];
    const acks=files.filter(f=>/^ack-[0-9a-f-]+\.json$/.test(f)).map(f=>load(dir,f));
    for(const round of new Set(records.map(m=>m.round))){
      const batch=records.filter(m=>m.round===round);
      for(const kind of phases){
        const entries=batch.filter(m=>m.kind===kind);
        if(!entries.length)continue;
        if(independent(kind)){
          const expected=roster(round,kind);
          const waiting=expected.filter(id=>!entries.some(m=>m.author===id));
          if(waiting.length){
            groups.push({round,kind,waiting});
            continue;
          }
          // Sealed reports become visible together. Later additions keep their own time.
          const release=Math.max(0,...expected.map(id=>Math.min(...entries.filter(m=>m.author===id).map(m=>m.at))));
          for(const m of entries)m.publicAt=Math.max(m.at,release);
        }
        for(const m of entries){
          m.known=[...new Set(acks.filter(a=>a.ids.includes(m.id)&&a.author!==m.author).map(a=>a.author))];
        }
        groups.push({round,kind,entries});
      }
    }
    const members=roster(latest),observer=observerAt(latest);
    const work=pool.view(pool.loadPool(dir,files),workers(latest));
    if(observer)work.seats.splice(members.indexOf(observer),0,{id:observer,bids:[],status:"按需决策",observer:true});
    for(const seat of work.seats){
      const d=dispatches.get(seat.id);
      if(d)seat.dispatch={...dispatchInfo(d,seat.id),reason:d.reason};
    }
    return {members,observer,round:latest,limit:info.limit,changes,groups,pool:work,
      ...decisionView(groups,observer??"主",latest)};
  }
  return {info,files,roster,workers,observerAt,reports,changes,publicView,dispatches,stamp};
}
function main([action, target, ...args]) {
  if (action === "init") {
    const members = (target || "").split(",");
    check(members.includes("主") && new Set(members).size === members.length &&
      members.every(s=>/^[\p{L}\p{N}_-]{1,32}$/u.test(s)), "Pass unique seats, e.g. 主,A,B,C");
    const {positionals,values}=parseArgs({args,allowPositionals:true,options:{
      limit:{type:"string"},observer:{type:"string"}
    }});
    check(positionals.length === 1, "init MEMBERS BRIEF [--limit N] [--observer MEMBER]");
    const brief=body(positionals[0]),observer=values.observer;
    const limit=values.limit===undefined?defaultLimit:number(values.limit);
    check(observer===undefined || (observer!=="主" && members.includes(observer)),
      "主理人须是名单内独立于主代理的真实席位");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(),"research-swarm-"));
    publish(dir,"brief.json",{format:"research-swarm/1",members,brief,limit,observer});
    console.log(dir);
    return;
  }
  check(["post","read","inbox","brief","handoff","ack","pool","mode","model"].includes(action) && target,"Use init, mode, model, brief, post, handoff, ack, pool, inbox or read");
  const dir=path.resolve(target);
  if(action==="pool")return console.log(JSON.stringify(pool.run(dir,args,openBoard,publish),null,2));
  const {info,roster,workers,observerAt,reports,changes,publicView,dispatches,stamp}=openBoard(dir);
  if(action==="brief") return console.log(JSON.stringify(info,null,2));
  if(action==="model"){
    const [actor,member,model,effort,reason]=args;
    check(actor==="主" && (args.length===4||args.length===5),"model DIR 主 MEMBER MODEL EFFORT [REASON]");
    check(roster(Infinity).includes(member),"请登记当前在岗成员的派发配置");
    check(!dispatches.has(member),"该成员已登记，换人请先交接并使用新名字");
    const {label}=dispatchInfo({model,effort},member);
    // Use the unique join index, never the member's name as a filesystem path.
    const index=[...info.members,...changes.map(c=>c.to)].indexOf(member)+1;
    publish(dir,"dispatch-"+index+".json",{member,model,effort,reason:reason===undefined?undefined:body(reason),at:Date.now()});
    console.log(member+" · "+label);
    return;
  }
  if(action==="inbox"){
    const view=publicView();
    const visible=new Map(view.groups.flatMap(g=>(g.entries||[]).map(m=>[m.id,m])));
    const {values}=parseArgs({args,options:{all:{type:"boolean"},since:{type:"string"}}});
    const since=values.since===undefined?null:number(values.since);
    console.log("当前负责裁定 · "+view.chair+" · 第 "+view.round+" 轮"+(view.limit?" / "+view.limit:""));
    function show(id,label){
      const m=visible.get(id);
      console.log("R"+m.round+" #"+id+" "+m.author+" · "+label+(m.reply?" · 回复 #"+m.reply:"")+"\n"+m.text);
    }
    const recap=visible.get(view.recaps.at(-1));
    if(recap)console.log("第 "+recap.round+" 轮复盘 #"+recap.id+" · "+recap.author+"\n"+recap.text.split(/\r?\n/,1)[0]+"\n"+recap.recap);
    if(recap?.round!==view.round){
      const configs=view.pool.seats.filter(s=>s.dispatch).map(s=>s.id+" "+s.dispatch.label);
      if(configs.length)console.log("已登记配置 · "+configs.join("，"));
      console.log("本轮待复盘。请重新判断后续任务的模型和推理强度，在 decision --recap 简述维持或调整的理由。不强制降档，收束时说明无需新派发即可。");
    }
    if(view.missingRecaps.length)console.log("往轮缺少复盘记录 · "+view.missingRecaps.join("、"));
    for(const id of view.lateEvidence)show(id,"迟到证据 · 待查看");
    for(const id of view.invitations)show(id,"征询中");
    for(const s of view.suggestions){
      if(s.decision&&!["暂缓","重查"].includes(s.status)&&!values.all)continue;
      show(s.id,(visible.get(s.id).late?"迟到 · ":"")+s.status+(s.decision?" · "+s.by+" #"+s.decision+" "+s.reason:""));
    }
    if(since)for(const m of visible.values()){
      if(m.round<since||m.key||!isEvidence(m)||view.lateEvidence.includes(m.id))continue;
      console.log("R"+m.round+" #"+m.id+" "+m.author+" · 未标记摘要 · "+m.text.split(/\r?\n/,1)[0]);
    }
    return;
  }
  if(["mode","post","handoff"].includes(action) && info.limit!=null)
    check(number(args[0])<=info.limit,"已达本次轮数上限，请在原轮内记录收尾和未完成项");
  if(action==="mode"){
    const round=number(args[0]);
    const entry=modeRecord(args,roster(round),observerAt(round),info.limit!=null);
    entry.seats=roster(round);
    if(info.limit!=null)entry.members=[];
    check(!reports().some(m=>m.round>=entry.round) && !changes.some(c=>c.round>entry.round),
      "模式须在本轮第一条发言前登记，不能改写已开轮次");
    publish(dir,entry.id+".json",stamp(entry));
    console.log("#"+entry.id+" "+entry.text);
    return;
  }
  if(action==="ack"){
    const [author,...values]=args,ids=[...new Set(values.map(number))];
    const view=publicView();
    const visible=new Map(view.groups.flatMap(g=>(g.entries||[]).map(m=>[m.id,m])));
    check(ids.length && view.members.includes(author),"ack DIR AUTHOR ID [ID ...]");
    for(const id of ids){
      const m=visible.get(id);
      check(m && m.author!==author,"只可确认已经公开的他人发言 #"+id);
    }
    const fresh=ids.filter(id=>!visible.get(id).known.includes(author));
    if(fresh.length)publish(dir,"ack-"+randomUUID()+".json",{author,ids:fresh});
    return;
  }
  if (action==="handoff") {
    check(args.length===4, "handoff DIR ROUND OUTGOING INCOMING REASON");
    const [r,from,to,reason]=args, round=number(r);
    check(from!=="主" && roster(round).includes(from) && /^[\p{L}\p{N}_-]{1,32}$/u.test(to) &&
      !info.members.includes(to) && !changes.some(c=>c.to===to || c.round>round),"Use a current seat and a fresh name");
    const all=reports();
    check(!all.some(m=>m.round>round || (m.round===round && m.kind==="review" && m.author===from)),
      "Do not change completed reviews or past rounds");
    const keepProposal=all.some(m=>m.round===round && m.author===from && m.kind==="proposal");
    const seq=changes.length+1;
    publish(dir,"seat-"+seq+".json",{seq,round,from,to,reason:summary(reason,info.limit!=null),keepProposal,at:Date.now()});
    console.log(from+" -> "+to);
    return;
  }
  if (action === "post") {
    const [r,author,n,kind,text,...flags] = args;
    const {values,positionals}=parseArgs({args:flags,allowPositionals:true,options:{
      details:{type:"string"},to:{type:"string"},key:{type:"boolean"},recap:{type:"string"},
      ...Object.fromEntries(Object.keys(verdicts).map(flag=>[flag,{type:"string",multiple:true}]))
    }});
    check(positionals.length<=1 && text,"post DIR ROUND AUTHOR ID KIND TEXT [REPLY_ID] [--details TEXT] [--to A,B] [--recap TEXT]");
    const [replyId]=positionals;
    const round=number(r), id=number(n);
    check(roster(round).includes(author) && phases.includes(kind) && kind!=="mode", "Unknown author or report kind. Use mode to open a round.");
    if(independent(kind))check(roster(round,kind).includes(author),"该成员本轮无需提交此类独立报告");
    const reply=replyId==null?undefined:number(replyId);
    const view=publicView();
    const origin=reply&&view.groups.flatMap(g=>g.entries||[]).find(m=>m.id===reply);
    if(reply)check(origin&&origin.round<=round,"Reply target not public in this round");
    const record={};
    const closing=kind==="decision"&&origin?.kind==="challenge";
    const resolving=Object.keys(verdicts).some(flag=>values[flag]?.length);
    if(closing||resolving||kind==="challenge"||values.recap!==undefined){
      check(author===view.chair,"须由当前主理人署名，无独立席位时由主代理注明代行");
      check(round>=view.round,"请在当前轮次或后续轮次裁定");
      if(values.recap!==undefined){
        check(kind==="decision"&&round===view.round,"请用当前轮的 decision 复盘，再安排下一轮");
        record.recap=body(values.recap);
      }
      if(closing){
        check(view.invitations.includes(reply),"征询已结束，改判请另发决定并引用原建议");
        record.challenge=reply;
      }
      if(resolving||closing){
        check(kind==="decision","仅 decision 可处理建议");
        record.outcomes=outcomesOf(values,view,reply);
      }
    }
    const canFlag=["evidence","review","correction","acceptance","progress"].includes(kind);
    const automatic=["suggestion","proposal","dissent"].includes(kind);
    check(!values.key||canFlag||automatic,"请把关键证据或建议单独发布");
    if(automatic||values.key||(canFlag&&kind!=="progress"&&origin?.kind==="challenge"))record.key=true;
    let members=info.limit!=null?[]:kind==="progress"?undefined:workers(round);
    if(values.to!==undefined){
      const available=roster(round);
      members=values.to==="*"?workers(round).filter(s=>s!==author):
        [...new Set(values.to.split(",").map(s=>s.trim()))];
      check(members.every(s=>available.includes(s)&&s!==author),"仅向其他在岗成员请求回执");
    }
    let report=summary(text,info.limit!=null);
    if(record.recap){
      check(!/[\r\n]/.test(report),"请把复盘首句单独写在一行，正文放在 --recap 中");
      report+="\n"+record.recap;
    }
    if(values.details!==undefined)report+="\n"+body(values.details);
    for(const s of record.outcomes||[])report+="\n"+s.status+" #"+s.id+" · "+s.reason;
    publish(dir,id+".json",stamp({id,round,author,kind,text:report,members,reply,...record,at:Date.now()}));
    console.log("#"+id+" "+author+" "+kind);
    return;
  }
  const {values,positionals}=parseArgs({args,allowPositionals:true,options:{ids:{type:"string"}}});
  check(positionals.length<=2 && (!positionals.length||values.ids===undefined), "read DIR [ROUND [KIND] | --ids ID,ID]");
  const ids=values.ids===undefined?null:new Set(values.ids.split(",").map(number));
  const round=positionals[0] && number(positionals[0]), kind=positionals[1];
  check(!kind || phases.includes(kind),"Unknown kind");
  if(!ids)for(const c of changes)if(!round || c.round<=round)console.log("R"+c.round+" "+c.from+" → "+c.to+" · "+c.reason);
  for(const g of publicView().groups){
    if((round && g.round!==round) || (kind && g.kind!==kind))continue;
    if(g.waiting){
      if(!ids)console.log("R"+g.round+" "+g.kind+" · 未公开，缺 "+g.waiting.join("、"));
      continue;
    }
    for(const m of g.entries){
      if(ids&&!ids.delete(m.id))continue;
      console.log("R"+m.round+" #"+m.id+" "+m.author+" "+m.kind+
        (m.dispatch?" · "+m.dispatch.label:"")+
        (m.recap?" · 全局复盘":"")+(m.late?" · 迟到":"")+(m.key?" · 关键建议":"")+(m.reply?" · 回复 #"+m.reply:"")+"\n"+m.text+
        (m.known.length?"\n"+m.known.join("、")+" 已读":""));
    }
  }
  if(ids?.size)throw Error("找不到对应的公开消息 #"+[...ids].join("、#"));
}
module.exports={openBoard,dispatchInfo};
if(require.main===module)try { main(process.argv.slice(2)); }
catch(e){console.error(e.message);process.exitCode=1;}
