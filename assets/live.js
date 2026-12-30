(()=>{
  const root=document.getElementById("swarm-room");
  const badge=root.querySelector(".room-example");
  const flow=root.querySelector(".room-flow");
  const people=root.querySelector("#swarm-people");
  const names={mode:"模式",roadmap:"总进度",proposal:"独立提案",progress:"进度",evidence:"证据",dissent:"质疑",
    suggestion:"建议",challenge:"征求质疑",
    review:"复评",correction:"更正",decision:"决定",acceptance:"验收"};
  const labels={mode:"分工与范围",roadmap:"整体目标与进展",proposal:"独立提案",progress:"工作进度",evidence:"交换证据",dissent:"交换证据",
    suggestion:"关键建议",challenge:"决策前征询",
    review:"独立复评",correction:"更正",decision:"决定",acceptance:"独立验收"};
  const element=(tag,cls,text)=>{
    const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;
  };
  root.classList.add("live");
  badge.hidden=false;
  badge.setAttribute("role","status");
  const toolbar=element("div","room-toolbar","");
  const summary=element("span","summary","");
  const first=element("button","jump","最早");
  const last=element("button","jump","最新");
  first.setAttribute("aria-label","跳到最早的消息");
  last.setAttribute("aria-label","跳到最新消息");
  toolbar.append(summary,first,last);
  const pending=element("div","waiting","");
  pending.setAttribute("role","status");
  pending.hidden=true;
  flow.before(toolbar,pending);
  const unread=element("button","unread","");
  unread.hidden=true;
  root.append(unread);
  const stamp=new Intl.DateTimeFormat("zh-CN",{hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const chat=element("div","chat-pane","");
  people.before(chat);
  chat.append(people,toolbar,pending,flow,unread);
  const panels=swarmPanels(root,chat,element);
  function connection(text,ok=false){
    badge.textContent=text;
    badge.classList.toggle("online",ok);
  }
  function tail(){return flow.scrollHeight-flow.scrollTop-flow.clientHeight<38;}
  let seen=null, count=0;
  function scrolled(){
    if(chat.hidden)return;
    if(tail()){unread.hidden=true;count=0;}
    first.disabled=flow.scrollTop<1;
    last.disabled=tail();
  }
  first.onclick=()=>{flow.scrollTop=0;};
  last.onclick=unread.onclick=()=>{flow.scrollTop=flow.scrollHeight;scrolled();};
  flow.addEventListener("scroll",scrolled,{passive:true});
  new ResizeObserver(scrolled).observe(flow);
  let lastChat="",messages=[],followOnReturn=true,returnTop=0;
  chat.addEventListener("leave",()=>{followOnReturn=tail();returnTop=flow.scrollTop;});
  chat.addEventListener("enter",()=>{flow.scrollTop=followOnReturn?flow.scrollHeight:returnTop;scrolled();});
  function update({pool,...view}){
    const key=JSON.stringify(view);
    if(key!==lastChat){
      messages=updateChat(view);
      lastChat=key;
    }
    panels.render(pool,view.changes,messages,view);
  }
  function updateChat(view){
    const waiting=[];
    const messages=[];
    const advice=new Map((view.suggestions||[]).map(s=>[s.id,s]));
    for(const group of view.groups){
      const {round,kind,entries}=group;
      if(group.waiting){
        waiting.push("第 "+round+" 轮 · "+names[kind]+"尚未公开 · 等待 "+group.waiting.join("、"));
        continue;
      }
      for(const m of entries){
        const id=String(m.id);
        const item=advice.get(m.id);
        const role=(m.recap?"全局复盘":names[kind])+(m.late?" · 迟到":"")+(item?" · "+item.status:"");
        messages.push({id,from:m.author,kind,role,round,stage:labels[kind],
          reply:m.reply?String(m.reply):"",members:m.members,known:m.known||[],text:m.text,
          publicAt:m.publicAt??m.at,recap:m.recap,late:m.late,dispatch:m.dispatch,
          at:m.at,time:stamp.format(m.at)});
      }
    }
    messages.sort((a,b)=>a.publicAt-b.publicAt || a.at-b.at || Number(a.id)-Number(b.id));
    const added=seen?messages.filter(m=>!seen.has(m.id)).map(m=>m.id):[];
    const follow=!seen || (chat.hidden?followOnReturn:tail());
    const top=flow.getBoundingClientRect().top;
    const anchor=follow||chat.hidden?null:[...flow.querySelectorAll(".msg")].find(e=>e.getBoundingClientRect().bottom>top);
    const offset=anchor?.getBoundingClientRect().top;
    seen=new Set(messages.map(m=>m.id));
    document.title=view.title+" · Swarm";
    root.dispatchEvent(new CustomEvent("swarm-update",{detail:{live:true,title:view.title,members:view.members,messages}}));
    summary.textContent="第 "+view.round+" 轮"+(view.limit?" · 上限 "+view.limit:"")+" · "+messages.length+" 条发言";
    pending.hidden=!waiting.length;
    pending.textContent=waiting.join("　");
    if(!messages.length)flow.append(element("div","empty-room",waiting.length?"收齐后自动显示原文":"等待成员发布第一条消息"));
    for(const c of view.changes){
      const text="第 "+c.round+" 轮　"+c.from+" → "+c.to+"　"+c.reason;
      people.append(element("div","handoff",text));
    }
    if(messages.some(m=>!m.members&&m.role!=="进度")){
      people.append(element("div","handoff","历史记录未单独保存回执，仅展示原文。"));
    }
    if(follow)flow.scrollTop=flow.scrollHeight;
    else if(anchor){
      const current=flow.querySelector('[data-id="'+CSS.escape(anchor.dataset.id)+'"]');
      if(current)flow.scrollTop+=current.getBoundingClientRect().top-offset;
    }
    if(!follow&&added.length){
      count+=added.length;
      unread.textContent=count+" 条新发言 ↓";
      unread.hidden=false;
      unread.onclick=()=>{
        const row=flow.querySelector('[data-id="'+CSS.escape(added.at(-1))+'"]');
        row?.scrollIntoView({block:"center"});
        unread.hidden=true;count=0;
      };
    }
    scrolled();
    return messages;
  }
  connection("连接中");
  const stream=new EventSource("./events");
  stream.onmessage=e=>{update(JSON.parse(e.data));connection("已连接",true);};
  stream.onerror=()=>connection("重连中");
  stream.addEventListener("unavailable",()=>connection("读取失败"));
})();
