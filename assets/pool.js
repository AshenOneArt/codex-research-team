// Read-only views of the same public record as the chat.
function swarmPanels(root,chat,el){
  const bar=el("div","panel-tabs","");
  bar.setAttribute("role","tablist");
  bar.setAttribute("aria-label","协作视图");
  const board=el("div","work-pane",""),team=el("div","work-pane","");
  const panes=[chat,board,team];
  chat.before(bar);
  chat.after(board,team);
  const tabs=["群聊","任务池","成员"].map((text,i)=>{
    const tab=el("button","panel-tab",text);
    tab.id="swarm-tab-"+i;
    tab.setAttribute("role","tab");
    panes[i].id="swarm-pane-"+i;
    panes[i].setAttribute("role","tabpanel");
    panes[i].setAttribute("aria-labelledby",tab.id);
    tab.setAttribute("aria-controls",panes[i].id);
    tab.onclick=()=>select(i);
    tab.onkeydown=e=>{
      const to={ArrowLeft:(i+2)%3,ArrowRight:(i+1)%3,Home:0,End:2}[e.key];
      if(typeof to==="number"){e.preventDefault();select(to);tabs[to].focus();}
    };
    bar.append(tab);
    return tab;
  });
  let selected=0;
  function select(i){
    if(!selected && i)chat.dispatchEvent(new Event("leave"));
    panes.forEach((pane,j)=>{
      pane.hidden=i!==j;
      tabs[j].tabIndex=i===j?0:-1;
      tabs[j].setAttribute("aria-selected",String(i===j));
    });
    root.querySelector(".room-info").hidden=!!i;
    if(selected && !i)chat.dispatchEvent(new Event("enter"));
    selected=i;
  }
  select(0);
  const name=id=>id==="主"?"主 Agent":id;
  const label=(text,extra="")=>el("div","work-caption "+extra,text);
  const status=(s)=>el("span","work-state "+(
    ["待协调","受阻","待交接","待返工","待审阅","待裁定","暂缓"].includes(s)?"alarm":
    ["执行中","审核中","已通过","采纳","重查"].includes(s)?"active":""),s);
  function messageLink(m,short=false){
    const btn=el("button","work-report"+(short?" brief":""),"");
    btn.append(label(name(m.from)+" · "+m.role+"　R"+m.round+" #"+m.id+"　"+m.time),
      el("span","report-text",short?m.text.split(/\r?\n/,1)[0]:m.text));
    btn.title="查看群聊原文";
    btn.onclick=()=>{
      select(0);
      const msg=chat.querySelector('[data-id="'+CSS.escape(m.id)+'"]');
      if(!msg)return;
      msg.scrollIntoView({block:"center"});
      msg.tabIndex=-1;msg.focus({preventScroll:true});
      msg.classList.add("selected");
      setTimeout(()=>msg.classList.remove("selected"),1600);
    };
    return btn;
  }
  function showOverview({round,limit,recaps=[],missingRecaps=[],lateEvidence=[]},messages,reports,opened){
    const latest=reports.get(recaps.at(-1));
    const plan=messages.findLast(m=>m.kind==="roadmap");
    const decision=messages.findLast(m=>m.kind==="decision");
    const visiblePlan=plan&&(!latest||plan.round>=latest.round&&plan.publicAt>latest.publicAt);
    const header="第 "+round+" 轮"+(limit?" / "+limit:"");
    board.append(label(header+(latest?.round===round?" · 已复盘":" · 本轮待复盘")));
    if(latest){
      const lead=latest.text.split(/\r?\n/,1)[0];
      const card=messageLink({...latest,text:lead+"\n"+latest.recap});
      card.classList.add("recap");
      board.append(card);
    }
    if(missingRecaps.length)board.append(label("缺少复盘记录 · 第 "+missingRecaps.join("、")+" 轮","alarm"));
    if(visiblePlan)board.append(label(plan.round===round?"本轮进度":"先前进度 · 第 "+plan.round+" 轮"),messageLink(plan,plan.round!==round));
    if(decision&&decision!==latest)board.append(label("最近决定"),messageLink(decision));
    const history=recaps.slice(0,-1).reverse().map(id=>reports.get(id));
    if(plan&&!visiblePlan)history.push(plan);
    if(history.length){
      const archive=el("details","advice-archive","");
      archive.id="round-history";
      archive.open=opened.has(archive.id);
      archive.append(el("summary","work-caption","往轮复盘和进度 · "+history.length),...history.map(m=>messageLink(m,true)));
      board.append(archive);
    }
    if(lateEvidence.length){
      board.append(label("迟到证据 · 待主理人查看 "+lateEvidence.length,"alarm"));
      for(const id of lateEvidence.slice().reverse())board.append(messageLink(reports.get(id),true));
    }
  }
  function showAdvice({chair,invitations=[],suggestions=[]},reports,opened){
    for(const id of invitations)board.append(label("正在征求反对意见"),messageLink(reports.get(id)));
    if(!suggestions.length)return;
    const rank=s=>!s.decision||s.status==="重查"?0:s.status==="暂缓"?1:2;
    const pending=suggestions.filter(s=>!s.decision).length;
    const later=suggestions.filter(s=>s.status==="暂缓").length;
    const revisit=suggestions.filter(s=>s.status==="重查").length;
    board.append(label("关键建议 · "+name(chair)+" 负责裁定　"+pending+" 待处理　"+revisit+" 重查　"+later+" 暂缓"));
    const archive=el("details","advice-archive","");
    archive.id="advice-archive";
    archive.open=opened.has(archive.id);
    const count=suggestions.length-pending-later-revisit;
    archive.append(el("summary","work-caption","已采纳或放弃的建议 · "+count));
    for(const s of [...suggestions].reverse().sort((a,b)=>rank(a)-rank(b))){
      const m=reports.get(s.id);
      const card=el("details","work-card advice","");
      card.id="advice-"+m.id;
      card.open=opened.has(card.id);
      const head=el("summary","work-title","");
      const title=el("div","work-name","");
      title.append(label(name(m.from)+"　#"+m.id+"　·　第 "+m.round+" 轮"+(m.late?" · 迟到":"")),
        el("strong","",m.text.split(/\r?\n/,1)[0]));
      if(s.reason)title.append(el("span","advice-reason",s.reason));
      head.append(title,status(s.status));
      const info=el("div","work-info","");
      info.append(messageLink(m));
      if(s.decision)info.append(messageLink(reports.get(s.decision)));
      card.append(head,info);
      (rank(s)===2?archive:board).append(card);
    }
    if(count)board.append(archive);
  }
  const kinds={dev:"开发",test:"测试",integration:"集成"};
  const logTime=new Intl.DateTimeFormat("zh-CN",{hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  function taskCard(t,open){
    const card=el("details","work-card","");
    card.id="task-"+t.id;
    card.open=open;
    const head=el("summary","work-title","");
    const title=el("div","work-name","");
    const team=t.who?name(t.who)+(t.review?" · 审核":" · 实施"):
      t.done?name(t.owner)+" 实施 · "+name(t.reviewer)+" 审核":
      t.review?name(t.owner)+" 送审":t.bids.map(b=>name(b.who)).join("、")+(t.bids.length?" 申请":"");
    title.append(label([t.id,t.help?"支援 "+t.help:kinds[t.kind],team].filter(Boolean).join("　")),
      el("strong","",t.title));
    const waiting=[t.block,t.unmet.length?"等待 "+t.unmet.join("、"):"",
      t.locks.length?"资源被 "+t.locks.join("、")+" 占用":"",t.failure].filter(Boolean).join(" · ");
    if(waiting)title.append(label(waiting,"alarm"));
    head.append(title,status(t.status));
    const info=el("div","work-info","");
    function line(key,value){
      if(!value)return;
      const row=el("div","work-line","");
      row.append(el("span","work-caption",key),el("span","",value));
      info.append(row);
    }
    line("验收条件",t.criteria);
    line("前置任务",t.deps.join("、"));
    line("写入范围",t.writes.join("、")||"只读");
    line("实施者",t.authors.map(name).join("、"));
    if(t.version)line((t.review||t.done?"送审":"上次")+" "+t.version,t.evidence);
    for(const b of t.bids)line(name(b.who)+" 申请",b.reason);
    info.append(label("任务记录 · 时间为登记时间","log-title"));
    for(const h of t.history.slice().reverse())line(logTime.format(h.at)+" "+name(h.actor),h.note);
    card.append(head,info);
    return card;
  }
  function taskLink(t){
    const jump=el("button","task-link",t.id+"　"+t.title+"　›");
    jump.onclick=()=>{
      select(1);
      const card=document.getElementById("task-"+t.id);
      card.open=true;
      card.querySelector("summary").focus({preventScroll:true});
      card.scrollIntoView({block:"start"});
    };
    return jump;
  }
  function render({tasks,seats,pause},changes,messages,view){
    const opened=new Set([...board.querySelectorAll("details[open]")].map(d=>d.id));
    const focused=document.activeElement.closest?.("details")?.id;
    const scroll=[board.scrollTop,team.scrollTop];
    const active=tasks.filter(t=>!t.done);
    tabs[1].textContent="任务池"+(tasks.length?" "+active.length:"");
    tabs[2].textContent="成员 "+seats.length;
    board.replaceChildren();
    team.replaceChildren();
    if(pause)for(const pane of [board,team])pane.append(label("已暂停 · "+pause,"alarm"));
    const reports=new Map(messages.map(m=>[Number(m.id),m]));
    showOverview(view,messages,reports,opened);
    showAdvice(view,reports,opened);
    if(!tasks.length){
      const records=messages.filter(m=>m.kind==="acceptance").slice(-3).reverse();
      if(records.length)board.append(label("最近验收"),...records.map(m=>messageLink(m)));
      else if(!messages.some(m=>["roadmap","decision"].includes(m.kind))&&!view.suggestions?.length&&!view.invitations?.length)
        board.append(el("div","work-empty","本次协作尚未登记任务"));
    }else{
      const busy=tasks.filter(t=>t.started&&!t.block).length;
      board.append(label("已通过 "+(tasks.length-active.length)+" / "+tasks.length+
        "　·　进行中 "+busy+"　·　受阻 "+active.filter(t=>t.block).length));
      const rank=t=>t.done?4:t.block||t.status==="待协调"||t.status==="待交接"?0:
        t.who?1:t.locks.length||t.unmet.length?3:2;
      for(const t of tasks.slice().sort((a,b)=>rank(a)-rank(b)||a.priority-b.priority)){
        board.append(taskCard(t,opened.has("task-"+t.id)));
      }
    }
    team.append(label(tasks.length?"成员分工与最近发言":"最近公开发言 · 本次未登记分工"));
    const avatars=chat.querySelectorAll("#swarm-people .person .face");
    seats.forEach(({id,current,status:s,bids,observer,dispatch},i)=>{
      const card=el("div","work-card seat","");
      const head=el("div","member-name","");
      if(avatars[i])head.append(avatars[i].cloneNode(true));
      head.append(el("strong","",name(id)));
      if(tasks.length||observer)head.append(status(s));
      card.append(head);
      if(dispatch){
        const config=label(id==="主"?"主代理配置　":"派发配置　");
        config.append(el("span","dispatch",dispatch.label));
        card.append(config);
        if(dispatch.reason)card.append(label(dispatch.reason));
      }
      const t=tasks.find(t=>t.id===current);
      if(t){
        card.append(taskLink(t));
        if(t.block)card.append(label(t.block,"alarm"));
      }
      if(bids.length)card.append(label("已申请　"+bids.join("、")));
      const latest=messages.findLast(m=>m.from===id);
      if(latest)card.append(messageLink(latest,true));
      else if(!t)card.append(label("暂无公开发言"));
      team.append(card);
    });
    if(changes.length)team.append(label("成员交接"));
    for(const c of changes)team.append(el("div","work-card handover","第 "+c.round+" 轮　"+c.from+" → "+c.to+"　"+c.reason));
    if(focused)document.getElementById(focused)?.querySelector("summary")?.focus({preventScroll:true});
    board.scrollTop=scroll[0];team.scrollTop=scroll[1];
  }
  return {render};
}
