(function(){
  // GitHub holds the newest file the nightly job saved; /app.json is the copy from the last deploy.
  var LIVE="https://raw.githubusercontent.com/anasnawawi/flight-price-tracker/main/summaries/";
  var $=function(id){return document.getElementById(id);}, N=FC.name, F=FC.fmt, ANY="ANY";
  var S={doc:null,db:null,cur:null,from:ANY,to:null,trip:"rt",d1:null,d2:null,flex:3,dAll:false,bAll:false,outKey:null,backKey:null,open:null,back:null,tab:"today",useDates:false,fix:null,amt:null,b1:null,b2:null,bflex:3,stay:"2-15",gAll:false,csort:"best",cmon:"",gopen:null,cctry:"",buy:null,nights:{}};
  function esc(s){ return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }
  function money(n){ return "B$"+Math.round(n).toLocaleString("en"); }
  function store(k,v){ try{ if(v===undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k,JSON.stringify(v)); }catch(e){ return null; } }
  function get(u){ return fetch(u,{cache:"no-cache"}).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }); }

  /* ---------- loading ---------- */
  function use(doc){ S.doc=doc; S.db=FC.parse(doc,FC.todayBN()); S.cur=FC.currentOnly(S.db); S.board=S.old=S.table=S.cards=null; S.back={}; }
  function file(n){ return get(LIVE+n).catch(function(){ return get("/"+n); }); }
  function load(){
    Promise.all([file("app.json"),file("history.json").catch(function(){ return {nights:{}}; }),file("buy.json").catch(function(){ return null; })]).then(function(d){ S.nights=d[1].nights; S.buy=d[2]; use(d[0]); paint(); }).catch(function(){
      if(!S.db) $("buy").innerHTML='<div class="panel"><h2>The fares did not load</h2><p>Check your connection, then try again.</p><button class="btn" type="button" id="retry">Try again</button></div>'; });
  }
  document.addEventListener("click",function(ev){ if(ev.target.id==="retry") load(); });
  // a page left open overnight picks up the new day and the new fares
  document.addEventListener("visibilitychange",function(){ if(!document.hidden&&S.db&&(FC.todayBN()!==S.db.today||S.db.newest<S.db.today)) load(); });

  /* ---------- wording ---------- */
  function startTag(c){ return FC.STARTS.indexOf(c)<0?'':'<span class="start"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 15s5-4.9 5-8.8A5 5 0 0 0 3 6.2C3 10.1 8 15 8 15z"/></svg>Starts in '+esc(FC.STARTNAME[c])+'</span>'; }
  function route(t){ return t.legs.map(function(l,i){return (i?"":esc(N(l.o)))+' <i aria-hidden="true">→</i> '+esc(N(l.d));}).join(""); }
  function stops(t){ var s=t.stops?t.stops+" stop"+(t.stops>1?"s":""):"";
    return t.flights===1?(s?"One ticket, "+s:"Nonstop"):t.flights+" separate tickets"+(s?", plus "+s:""); }
  function when(t){ return t.last===t.date?F(t.date):F(t.date,true)+" to "+F(t.last); }
  function dt(x){ return '<span class="dt">'+esc(x)+'</span>'; }   // every travel date gets the same colour
  function age(seen){ var n=S.db.today-seen; return n<=0?"Checked today":n===1?"Checked yesterday":"Checked "+F(seen,true); }
  function ageHtml(seen){ var old=S.db.today-seen>FC.CURRENT; return '<span'+(old?' class="old"':'')+'>'+esc(age(seen))+(old?", may have changed":"")+'</span>'; }

  /* ---------- 1. cheapest tickets today ---------- */
  function card(x){
    var t=x.t, o=x.others.map(function(q){return FC.STARTNAME[q.start]+" "+money(q.total);}).join(", ");
    return '<button type="button" data-go="'+x.c+'" data-from="'+t.start+'"><span><b>'+esc(N(x.c))+'</b><small>'+esc(FC.country(x.c))+'</small>'+startTag(t.start)+'<small>'+dt(when(t))+'</small><small>'+esc(stops(t))+'</small>'+
      '<small>'+(o?'Or from '+esc(o)+'. ':'')+ageHtml(t.seen)+'</small></span><span class="px">'+money(t.total)+'<small>one way</small></span></button>';
  }
  function boardNow(){ if(!S.board){ S.board=FC.board(S.cur); var have={}; S.board.forEach(function(x){have[x.c]=1;});
      S.old=FC.board(S.db).filter(function(x){return !have[x.c];}); } return S.board; }
  function paintBuy(){
    boardNow();
    var list=S.bAll?S.board:S.board.slice(0,12), h='<section class="buynow"><h2>Cheapest tickets if you buy today</h2><p>'+esc(F(S.db.today))+'. The lowest one-way fare to each destination on any coming date, starting in Brunei, Miri or Kota Kinabalu. The cost to reach Miri or Kota Kinabalu is not included.</p>';
    h+=list.length?'<div class="buygrid">'+list.map(card).join("")+'</div>':'<p>No fare has been checked in the last '+FC.CURRENT+' days.</p>';
    if(S.board.length>12) h+='<p class="more"><button type="button" class="linkbtn" data-act="ball">'+(S.bAll?"Show the 12 cheapest":"Show all "+S.board.length+" destinations")+'</button></p>';
    if(S.old.length&&S.board.length<12) h+='<h3 class="old-h">Not checked this week</h3><p>These were cheap when last seen. Check the live price first.</p><div class="buygrid">'+S.old.slice(0,12-S.board.length).map(card).join("")+'</div>';
    $("buy").innerHTML=h+'</section>';
  }

  /* ---------- 2. travel dates ---------- */
  function toDMY(n){ if(n===null) return ""; var i=FC.dayIso(n); return i.slice(8,10)+"/"+i.slice(5,7)+"/"+i.slice(0,4); }
  function fromDMY(s){ var m=/^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(s||""); if(!m) return null;
    var d=new Date(Date.UTC(+m[3],m[2]-1,+m[1])); return d.getUTCMonth()===m[2]-1&&d.getUTCDate()===+m[1]?d.getTime()/864e5:null; }
  function dateRow(x){
    var note, price;
    if(x.rt){ note='<small>'+dt(F(x.rt.out,true)+" to "+F(x.rt.back))+'</small><small>Round-trip ticket, nonstop</small>'; price="round trip"; }
    else { note='<small>Out: '+dt(when(x.out))+'. '+esc(stops(x.out))+'</small>'+(x.home?'<small>Home: '+dt(when(x.home))+'. '+esc(stops(x.home))+'</small>':S.d2!==null?'<small class="old">No fare home is recorded near your return date.</small>':'');
      price=x.home?"out and home":S.d2!==null?"outbound only":"one way"; }
    var o=x.others.filter(function(q){return q.full===x.full;}).map(function(q){return FC.STARTNAME[q.start]+" "+money(q.total);}).join(", ");
    return '<button type="button" class="row" data-go="'+x.c+'" data-from="'+x.start+'"><span><b>'+esc(N(x.c))+'</b> <small>'+esc(FC.country(x.c))+'</small>'+startTag(x.start)+note+
      '<small>'+(o?'Or from '+esc(o)+'. ':'')+ageHtml(x.seen)+'</small></span><span class="o-price px">'+money(x.total)+'<small>'+price+'</small></span></button>';
  }
  function dateError(){ var T=S.db.today;
    if(S.d1!==null&&S.d1<=T) return "Choose an outbound date after today.";
    if(S.d2!==null&&S.d1===null) return "Enter an outbound date too.";
    if(S.d2!==null&&S.d2<=S.d1) return "The return date must be after the outbound date.";
    return ""; }
  function datesOn(){ return S.d1!==null&&!dateError(); }
  function paintDates(){
    if(document.activeElement!==$("d1")) $("d1").value=toDMY(S.d1); if(document.activeElement!==$("d2")) $("d2").value=toDMY(S.d2);
    $("flex").value=S.flex; $("dclear").hidden=S.d1===null&&S.d2===null;
    var e=S.derr||dateError(); $("derr").textContent=e; $("derr").hidden=!e;
    if(e||!datesOn()){ $("dates").innerHTML=""; return; }
    var R=FC.byDates(S.db,S.d1,S.d2,S.flex), full=R.filter(function(x){return x.full;}).length;
    var wide=S.flex<7?' <button type="button" class="linkbtn" data-act="wide">Search 7 days either side</button>':'', h="";
    if(!R.length) h='<p class="note">No fare is recorded for these dates yet. Dates more than 60 days away are searched once a week.'+wide+'</p>';
    else { if(S.d2!==null&&!full) h+='<p class="note">No destination has both an outbound and a return fare recorded for these dates, so these prices are outbound only.'+wide+'</p>';
      h+='<div class="rows">'+(S.dAll?R:R.slice(0,10)).map(dateRow).join("")+'</div>'+
        (R.length>10?'<p class="more"><button type="button" class="linkbtn" data-act="dall">'+(S.dAll?"Show the 10 cheapest":"Show all "+R.length+" destinations")+'</button></p>':'')+
        '<p class="note">Unless it says round-trip ticket, each price adds single tickets together. You check in again at every change, and a missed connection is not covered.</p>'; }
    $("dates").innerHTML=h;
  }
  function autoSlash(el,done){ el.addEventListener("input",function(){ var d=el.value.replace(/\D/g,"").slice(0,8);
    el.value=d.length>4?d.slice(0,2)+"/"+d.slice(2,4)+"/"+d.slice(4):d.length>2?d.slice(0,2)+"/"+d.slice(2):d; if(d.length===8) done(); }); }
  var lastRead="";
  function readDates(){ var a=$("d1").value, b=$("d2").value, x=fromDMY(a), y=fromDMY(b), k=[a,b,S.flex].join("|");
    if(k===lastRead) return; lastRead=k;   // leaving a field without a change must not redraw the list under the finger
    S.derr=(a&&x===null)||(b&&y===null)?"Enter each date as DD/MM/YYYY, for example 11/03/2027.":"";
    if(!S.derr){ S.d1=x; S.d2=y; } S.outKey=S.backKey=null; S.dAll=false; S.now=false; store("fc-dates",{a:S.d1,b:S.d2,f:S.flex}); paint(); }
  ["d1","d2"].forEach(function(i){ autoSlash($(i),readDates); $(i).addEventListener("change",readDates); });
  $("flex").addEventListener("change",function(){ S.flex=+$("flex").value; readDates(); });
  $("dclear").addEventListener("click",function(){ S.d1=S.d2=null; $("d1").value=$("d2").value=""; readDates(); });

  /* ---------- 3. route picker ---------- */
  function starts(){ return S.from===ANY?FC.STARTS:[S.from]; }
  function label(c){ return c===ANY?"Brunei, Miri or Kota Kinabalu":N(c); }
  function reach(){ var k=S.from; if(!S.back["r"+k]){ S.back["r"+k]=reachFrom(); } return S.back["r"+k]; }
  function reachFrom(){ var m=FC.lowest(S.db,starts()); starts().concat(S.from===ANY?FC.STARTS:[]).forEach(function(c){ delete m[c]; }); return m; }
  function options(k){
    if(k==="from") return [{c:ANY}].concat(Object.keys(S.db.adj).sort(function(x,y){ var a=FC.STARTS.indexOf(x),b=FC.STARTS.indexOf(y); return (a<0?9:a)-(b<0?9:b)||N(x).localeCompare(N(y)); }).map(function(c){return {c:c};}));
    var m=reach(); return Object.keys(m).sort(function(x,y){return N(x).localeCompare(N(y));}).map(function(c){return {c:c,p:m[c]};});
  }
  function paintSeg(){ $("seg").innerHTML='<div class="seg" role="group" aria-label="Trip type"><button type="button" data-trip="ow" aria-pressed="'+(S.trip==="ow")+'">One way</button><button type="button" data-trip="rt" aria-pressed="'+(S.trip==="rt")+'">Round trip</button></div>'; }
  function paintRoute(){
    var h=["from","to"].map(function(k){ var c=S[k];
      return '<div class="field" data-k="'+k+'"><span class="lab" id="lab-'+k+'">'+(k==="from"?"From":"To")+'</span><button class="pick" type="button" aria-haspopup="listbox" aria-expanded="'+(S.open===k)+'" aria-labelledby="lab-'+k+' val-'+k+'"><span class="big'+(c?'':' empty')+'" id="val-'+k+'"'+(c===ANY?' style="font-size:clamp(24px,4.4vw,44px)"':'')+'>'+(c?esc(label(c)):'Where to?')+'</span><span class="country">'+(c===ANY?'Cheapest start':c?esc(FC.country(c)):'Choose a destination')+'</span>'+(c&&c!==ANY?'<span class="apt">'+esc(FC.airport(c))+'</span>':'')+'</button>'+
        (S.open===k?'<div class="pop"><input type="text" autocomplete="off" spellcheck="false" placeholder="City, country or airport" aria-label="Search '+(k==="from"?"departure":"destination")+'"><ul role="listbox"></ul></div>':'')+'</div>'; });
    $("route").innerHTML=h[0]+'<div class="mid"><button id="swap" type="button" aria-label="Swap departure and destination" title="Swap">⇄</button></div>'+h[1];
    if(S.open){ fill(""); $("route").querySelector(".pop input").focus(); }
  }
  var hi=0, shown=[];
  function fill(q){ q=q.trim().toLowerCase();
    shown=options(S.open).filter(function(o){return !q||(label(o.c)+" "+FC.country(o.c)+" "+(o.c===ANY?"":FC.airport(o.c))+" "+o.c).toLowerCase().indexOf(q)>=0;}); hi=0;
    $("route").querySelector(".pop ul").innerHTML=shown.length?shown.map(function(o,i){ return '<li role="option" data-c="'+o.c+'" aria-selected="'+(i===0)+'"><span><b>'+esc(label(o.c))+'</b><small>'+(o.c===ANY?'Whichever start is cheapest':esc(FC.country(o.c)+". "+FC.airport(o.c)))+'</small></span>'+(o.p?'<span class="hint">from <span class="px">'+money(o.p)+'</span></span>':'')+'</li>'; }).join(""):'<li class="none">No tracked city matches.</li>'; }
  /* ---------- tabs, and the phone's Back button ---------- */
  var TABS=["today","dates","places","budget","charts"], scroll={};
  function hashNow(){ return S.tab!=="places"?"#"+S.tab:S.to?"#"+S.from+"-"+S.to+(S.trip==="rt"?"-RT":""):"#places"; }
  function snap(){ return {tab:S.tab,from:S.from,to:S.to,trip:S.trip,now:S.now,fix:S.fix,useDates:S.useDates,outKey:S.outKey,backKey:S.backKey}; }
  function setHash(push){ try{ history[push?"pushState":"replaceState"](snap(),"",hashNow()); }catch(e){} }
  function readHash(){ var h=location.hash.slice(1), m=/^([A-Z]{3})-([A-Z]{3})(-RT)?$/.exec(h);
    if(m){ S.tab="places"; S.from=m[1]; S.to=m[2]; S.trip=m[3]?"rt":"ow"; S.now=S.useDates=false; S.fix=S.outKey=S.backKey=null; } else S.tab=TABS.indexOf(h)>=0?h:"today"; }
  function go(tab){   // a second tap on the open tab goes to its top
    if(tab===S.tab){ window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"}); return; }
    scroll[S.tab]=window.scrollY; S.tab=tab; S.open=null; setHash(true); paint(); window.scrollTo(0,scroll[tab]||0); }
  if("scrollRestoration" in history) history.scrollRestoration="manual";
  window.addEventListener("popstate",function(ev){ scroll[S.tab]=window.scrollY; S.open=null;
    if(ev.state&&ev.state.tab) Object.keys(ev.state).forEach(function(k){S[k]=ev.state[k];}); else readHash();
    if(S.db){ paint(); window.scrollTo(0,scroll[S.tab]||0); } });
  $("tabbar").addEventListener("click",function(ev){ var a=ev.target.closest("[data-tab]"); if(!a||ev.metaKey||ev.ctrlKey) return; ev.preventDefault(); if(S.db) go(a.dataset.tab); });
  function choose(k,c){ S[k]=c; S.now=false; S.fix=null; S.open=null; S.outKey=S.backKey=null; S.gopen=null; if(k==="from"&&S.to&&reach()[S.to]===undefined) S.to=null; setHash(); paint(); }
  $("seg").addEventListener("click",function(ev){ var b=ev.target.closest("[data-trip]"); if(b){ S.trip=b.dataset.trip; S.fix=null; S.outKey=S.backKey=null; setHash(); paintSeg(); paintOut(); } });
  $("route").addEventListener("click",function(ev){
    var li=ev.target.closest("li[data-c]"); if(li){ choose(S.open,li.dataset.c); return; }
    if(ev.target.closest("#swap")){ if(S.to&&S.db.adj[S.to]){ var f=S.from===ANY?"BWN":S.from; S.from=S.to; S.to=f; S.fix=null; S.now=false; S.open=null; S.outKey=S.backKey=null; if(reach()[S.to]===undefined) S.to=null; setHash(); paint(); } return; }
    var b=ev.target.closest(".pick"); if(b){ var k=b.parentNode.dataset.k; S.open=S.open===k?null:k; paintRoute(); } });
  $("route").addEventListener("input",function(ev){ if(ev.target.matches(".pop input")) fill(ev.target.value); });
  $("route").addEventListener("keydown",function(ev){ if(!S.open) return;
    if(ev.key==="Escape"){ var k=S.open; S.open=null; paintRoute(); $("route").querySelector('[data-k="'+k+'"] .pick').focus(); return; }
    if((ev.key==="ArrowDown"||ev.key==="ArrowUp")&&shown.length){ ev.preventDefault(); hi=(hi+(ev.key==="ArrowDown"?1:shown.length-1))%shown.length;
      [].forEach.call($("route").querySelectorAll(".pop li"),function(li,i){ li.setAttribute("aria-selected",i===hi); if(i===hi) li.scrollIntoView({block:"nearest"}); }); }
    if(ev.key==="Enter"&&shown[hi]&&ev.target.matches(".pop input")){ ev.preventDefault(); choose(S.open,shown[hi].c); } });
  document.addEventListener("click",function(ev){ if(S.open&&!ev.target.closest(".field")){ S.open=null; paintRoute(); } });

  /* ---------- budget: round trips closest to an amount ---------- */
  function readBudget(){ var a=$("b1").value, b=$("b2").value, x=fromDMY(a), y=fromDMY(b), T=S.db.today, n=parseInt($("amt").value.replace(/\D/g,""),10)||null, st=$("stay").value, fl=+$("bflex").value;
    var k=[n,a,b,fl,st].join("|"); if(k===S.bKey) return; S.bKey=k;
    S.berr=(a&&x===null)||(b&&y===null)?"Enter each date as DD/MM/YYYY, for example 11/03/2027.":x!==null&&x<=T?"Choose an outbound date after today.":y!==null&&y<=(x===null?T:x)?"The return date must be after the outbound date.":"";
    S.amt=n; S.bflex=fl; S.stay=st; if(!S.berr){ S.b1=x; S.b2=y; } S.gAll=false; store("fc-budget",{amt:S.amt,a:S.b1,b:S.b2,f:S.bflex,s:S.stay}); paintBudget(); }
  $("amt").addEventListener("input",function(){ $("amt").value=$("amt").value.replace(/\D/g,""); if(S.db) readBudget(); });
  ["b1","b2"].forEach(function(i){ autoSlash($(i),readBudget); $(i).addEventListener("change",readBudget); });
  ["bflex","stay"].forEach(function(i){ $(i).addEventListener("change",readBudget); });
  $("bclear").addEventListener("click",function(){ $("b1").value=$("b2").value=""; readBudget(); });
  function budgetRow(x){
    var d=S.amt-x.total, gap=d>0?'<span class="gap under">'+money(d)+' under budget</span>':d<0?'<span class="gap over">'+money(-d)+' over budget</span>':'<span class="gap under">Exactly your budget</span>';
    var n=x.homeDay-(x.rt?x.rt.out:x.out.last), o=x.others.map(function(q){return FC.STARTNAME[q.start]+" "+money(q.total);}).join(", ");
    return '<button type="button" class="row" data-go="'+x.c+'" data-from="'+x.start+'"><span><b>'+esc(N(x.c))+'</b> <small>'+esc(FC.country(x.c)+". "+n+" night"+(n===1?"":"s")+" away")+'</small>'+startTag(x.start)+
      (x.rt?'<small>'+dt(F(x.rt.out,true)+" to "+F(x.rt.back))+'</small><small>Round-trip ticket, nonstop</small>':'<small>Out: '+dt(when(x.out))+'. '+esc(stops(x.out))+'</small><small>Home: '+dt(when(x.home))+'. '+esc(stops(x.home))+'</small>')+
      (x.more.length?'<small>Other dates: '+x.more.map(function(m){return dt(F(m.out,true)+" to "+F(m.home,true))+", "+money(m.total);}).join("; ")+'</small>':'')+
      '<small>'+(o?'Or from '+esc(o)+'. ':'')+ageHtml(x.seen)+'</small></span><span class="o-price px">'+money(x.total)+'<small>out and home</small>'+gap.replace('class="gap','style="font:600 13px/1.3 var(--body);display:block;white-space:normal;max-width:11ch;margin-left:auto" class="gap')+'</span></button>';
  }
  function paintBudget(){
    $("staybox").hidden=S.b1!==null&&S.b2!==null; $("bclear").hidden=!$("b1").value&&!$("b2").value; $("berr").textContent=S.berr||""; $("berr").hidden=!S.berr;
    if(S.berr||!S.amt){ $("budget").innerHTML=""; return; }
    if(!S.table) S.table=FC.roundTable(S.cur);
    var st=S.stay.split("-"), all=FC.rounds(S.table,{out:S.b1,home:S.b2,flex:S.bflex,min:+st[0],max:+st[1]}), R=S.found=FC.budget(all,S.amt), h="";
    var low=all.slice().sort(function(x,y){return x.total-y.total;})[0], wide=(S.b1!==null||S.b2!==null)&&S.bflex<7?' <button type="button" class="linkbtn" data-act="bwide">Search 7 days either side</button>':'';
    if(!low) h='<p class="note">No round trip is recorded for these dates yet. Try other dates or more nights.'+wide+'</p>';
    else if(!R.length) h='<p class="note">No round trip is close to '+money(S.amt)+'. The lowest one recorded is '+esc(N(low.c))+' at '+money(low.total)+', starting in '+esc(FC.STARTNAME[low.start])+'.'+wide+'</p>';
    else h='<div class="rows">'+(S.gAll?R:R.slice(0,10)).map(budgetRow).join("")+'</div>'+
      (R.length>10?'<p class="more"><button type="button" class="linkbtn" data-act="gall">'+(S.gAll?"Show the 10 closest":"Show all "+R.length+" destinations")+'</button></p>':'')+
      '<p class="note">Each destination shows its lowest round trip checked in the last '+FC.CURRENT+' days. Results can be up to 10% over your budget. Unless it says round-trip ticket, the price adds single tickets together, and a missed connection is not covered. Bags and the trip to Miri or Kota Kinabalu are not included.</p>';
    $("budget").innerHTML=h;
  }

  /* ---------- 4. the chosen route ---------- */
  function optRow(t,attr,sel,tagStart){ var v=FC.verdict(t);
    return '<button type="button" class="opt" '+attr+'="'+FC.key(t)+'" aria-pressed="'+sel+'" style="border-radius:10px"><span class="dot" aria-hidden="true"></span><span><span class="o-route">'+route(t)+'</span><span class="o-desc">'+(tagStart?startTag(t.start)+'<br>':'')+dt(when(t))+'<br>'+esc(stops(t))+'</span>'+'<span class="o-when">'+ageHtml(t.seen)+'</span></span><span class="tag '+v.cls+'">'+esc(v.tag)+'</span><span class="o-price px">'+money(t.total)+'<small>one way</small></span></button>'; }
  function short(l,sel){ var r=l.slice(0,5); if(sel&&r.indexOf(sel)<0) r.push(sel); var n=l.filter(function(t){return t.flights===1;})[0]; if(n&&r.indexOf(n)<0) r.push(n); return r; }
  function byKey(l,k){ return l.filter(function(t){return FC.key(t)===k;})[0]||null; }
  function legList(t){ return '<ol class="legs">'+t.legs.map(function(l){ return '<li><span class="od">'+esc(N(l.o))+'<i aria-hidden="true">→</i>'+esc(N(l.d))+'</span><span class="amt px">'+money(l.f.p)+'</span><span class="meta">'+dt(F(l.day))+'. '+(l.f.s?'One ticket, '+l.f.s+' stop'+(l.f.s>1?'s':'')+'. ':'')+ageHtml(l.f.seen)+'. Lowest seen for this date '+money(l.f.low)+'.<br><a href="'+esc(FC.live(l.o,l.d,l.day))+'" target="_blank" rel="noopener">Check the live price on Google Flights</a></span></li>'; }).join("")+'</ol>'; }
  function paintOut(){
    if(!S.to){ var m=reach(), top=Object.keys(m).sort(function(a,b){return m[a]-m[b];}).slice(0,8);
      $("out").innerHTML='<div class="panel"><h2>Where to?</h2><p>Choose a destination above, or start with one of the cheapest from '+esc(label(S.from))+'.</p><div class="chips">'+top.map(function(c){return '<button type="button" data-go="'+c+'"><b>'+esc(N(c))+'</b><small>'+esc(FC.country(c))+'</small><span class="px">'+money(m[c])+'</span></button>';}).join("")+'</div></div>'; return; }
    var db=S.now?S.cur:S.db, T=S.db.today, on=S.useDates&&!S.fix&&datesOn(), a=S.fix?S.fix.out:on?Math.max(T+1,S.d1-S.flex):T+1, b=S.fix?S.fix.out:on?S.d1+S.flex:T+400, outs=[];
    if(on&&S.trip==="rt"&&S.d2!==null) b=Math.min(b,S.d2+S.flex-1);
    starts().forEach(function(s){ outs=outs.concat(FC.ways(db,s,S.to,a,b)); }); outs.sort(function(x,y){return x.total-y.total;});
    var title=esc(label(S.from))+' to '+esc(N(S.to)), h="";
    if(S.fix) h='<p class="using">Showing the trip you chose, '+dt(S.fix.home===null?F(S.fix.out):F(S.fix.out,true)+" to "+F(S.fix.home))+'. <button type="button" class="linkbtn" data-act="clear">Show any date</button></p>';
    else if(on) h='<p class="using">Using your dates, '+dt(S.d2===null?F(S.d1):F(S.d1,true)+" to "+F(S.d2))+(S.flex?", "+S.flex+" days either side":"")+'. <button type="button" class="linkbtn" data-act="clear">Show any date</button></p>';
    else if(datesOn()) h='<p class="using">Showing any date. <button type="button" class="linkbtn" data-act="mydates">Use my dates from '+esc(F(S.d1,true))+'</button></p>';
    function ticketsFor(st){ return S.trip!=="rt"?[]:(db.rt[st+"-"+S.to]||[]).filter(function(q){ return S.fix?q.out===S.fix.out&&q.back===S.fix.home:!on||(q.out>=a&&q.out<=b&&(S.d2===null||Math.abs(q.back-S.d2)<=S.flex)); }).sort(function(x,y){return x.p-y.p;}); }
    if(!outs.length){ var only=null; starts().forEach(function(s){ var q=ticketsFor(s)[0]; if(q&&(!only||q.p<only.r.p)) only={s:s,r:q}; });
      if(only){ $("out").innerHTML=h+'<section class="sec"><h3>Only a round-trip ticket is recorded</h3><p class="lede">No single outbound fare is recorded for these dates.</p></section>'+plan(null,null,only.r,only.s)+monthSec(); return; } $("out").innerHTML=h+'<div class="panel"><h2>No outbound fare recorded for these dates</h2><p>The tracker has no price from '+title+' between '+esc(F(a,true)+" and "+F(b))+'.</p>'+(S.flex<7?'<button class="btn" type="button" data-act="wide">Search 7 days either side</button>':'')+'<button class="btn alt" type="button" data-act="clear">Show any date</button></div>'+monthSec(); return; }
    var out=(S.outKey&&byKey(outs,S.outKey))||FC.pick(outs);
    h+='<section class="sec"><h3>Choose your way there</h3><p class="lede">'+outs.length+' tracked way'+(outs.length===1?'':'s')+(S.fix?', leaving '+esc(F(a)):on?', '+esc(F(a,true)+" to "+F(b)):', each on its cheapest date')+'.</p><div class="opts">'+short(outs,out).map(function(t){return optRow(t,"data-out",t===out,true);}).join("")+'</div>'+(S.now&&!S.fix?'<p class="more">Only fares checked in the last '+FC.CURRENT+' days are shown. <button type="button" class="linkbtn" data-act="older">Include older prices</button></p>':'')+'</section>';
    var home=null, rt=null;
    if(S.trip==="rt"){
      var ha=out.last+1, hb=out.last+30; if(S.fix) ha=hb=S.fix.home; else if(on&&S.d2!==null){ ha=Math.max(ha,S.d2-S.flex); hb=S.d2+S.flex; }
      var backs=FC.ways(db,S.to,out.start,ha,hb);
      var rts=ticketsFor(out.start); rt=rts[0]||null;
      home=(S.backKey&&byKey(backs,S.backKey))||FC.pick(backs);
      if(rt&&(S.backKey==="RT"||(!S.backKey&&(!home||rt.p<out.total+home.total)))) home=null; else if(home) rt=null;
      h+='<section class="sec"><h3>Choose your way home</h3><p class="lede">'+esc(S.fix?"Leaving "+F(ha):on&&S.d2!==null?"Leaving "+F(ha,true)+" to "+F(hb):"Leaving within 30 days of your outbound flight")+', ending in '+esc(N(out.start))+' where you started.</p><div class="opts">'+
        (rts[0]?'<button type="button" class="opt" data-back="RT" aria-pressed="'+!home+'" style="border-radius:10px"><span class="dot" aria-hidden="true"></span><span><span class="o-route">One round-trip ticket</span><span class="o-desc">'+dt(F(rts[0].out,true)+" to "+F(rts[0].back))+'<br>Replaces both singles'+'</span><span class="o-when">'+ageHtml(rts[0].seen)+'</span></span><span></span><span class="o-price px">'+money(rts[0].p)+'<small>both ways</small></span></button>':'')+
        short(backs,home).map(function(t){return optRow(t,"data-back",t===home,false);}).join("")+'</div>'+(backs.length||rts[0]?'':'<p class="note">No fare home is recorded for this period yet.</p>')+'</section>';
    }
    h+=plan(out,home,rt,out.start);
    $("out").innerHTML=h+monthSec();
  }
  function plan(out,home,rt,st){
    var total=rt?rt.p:out.total+(home?home.total:0), v=rt?null:FC.verdict(out), vh=home?FC.verdict(home):null;
    return '<article class="ticket"><div class="t-main"><h2>Your plan: '+esc(N(st))+' to '+esc(N(S.to))+(home||rt?' and back':S.trip==="rt"?', outbound only':', one way')+'</h2><div class="price">'+money(total)+' <small>'+(rt?'one round-trip ticket':(out.flights+(home?home.flights:0))+' single ticket'+(out.flights+(home?home.flights:0)>1?'s':''))+' per person</small></div>'+startTag(st)+
      (rt?'<p class="grp">'+dt(F(rt.out,true)+" to "+F(rt.back))+'</p><p class="why">'+ageHtml(rt.seen)+'. <a href="'+esc(FC.live(st,S.to,rt.out,rt.back))+'" target="_blank" rel="noopener" style="color:var(--accent)">Check the live price on Google Flights</a></p>'
        :'<p class="grp">Way there <span class="px">'+money(out.total)+'</span></p>'+legList(out)+(home?'<p class="grp">Way home <span class="px">'+money(home.total)+'</span></p>'+legList(home):''))+'</div><aside class="t-stub" aria-label="Price check">'+
      (rt?'<div class="vd small s-idle"><p class="sig">Round-trip ticket</p><p>Changing one flight usually changes the whole ticket.</p></div>'
        :[["Way there",v]].concat(vh?[["Way home",vh]]:[]).map(function(x){return '<div class="vd small '+x[1].cls+'"><span class="dir">'+x[0]+'</span><p class="sig">'+esc(x[1].tag)+'</p><p>'+esc(x[1].text)+'</p></div>';}).join(""))+
      '<p class="note">Tracked prices, not live quotes.'+((out.flights>1&&!rt)||(home&&home.flights>1)?' Separate tickets: leave time to collect bags and check in again. The tracker does not record flight times.':'')+'</p></aside></article>';
  }
  function chart(ms,at){
    var v=ms.filter(function(m){return m.best;}).map(function(m){return m.best.total;}), max=Math.max.apply(null,v), min=Math.min.apply(null,v);
    return '<div class="months" role="img" aria-label="Lowest fare by travel month: '+esc(ms.filter(function(m){return m.best;}).map(function(m){return m.label+" "+money(m.best.total);}).join(", "))+'">'+
      ms.map(function(m,i){ return '<div class="m'+(i===at?' cur':'')+(m.best?m.best.total===min?' low':'':' nil')+'"><span class="v">'+(m.best?m.best.total:'–')+'</span><span class="col"'+(m.best?' style="--h:'+(m.best.total/max).toFixed(3)+'"':'')+'></span><span class="n">'+m.label+'<br>'+(m.year||'&nbsp;')+'</span></div>'; }).join("")+'</div>';
  }

  /* ---------- every destination's chart ---------- */
  function paintCharts(){
    $("csort").value=S.csort; 
    if(!S.cards) S.cards=boardNow().map(function(x){ return {x:x,c:x.c,p:x.t.total,s:FC.standing(S.nights,x.c,x.t.total,S.db.today),ms:FC.months(S.cur,FC.STARTS,x.c)}; });
    // the current travel month; on its last day nothing is left to fly, so the next month takes its place
    var tom=FC.dayIso(S.db.today+1), now=FC.dayIso(S.db.today), at=tom.slice(0,7)===now.slice(0,7)?0:1, mon=FC.LONGMON[+tom.slice(5,7)-1];
    S.cards.forEach(function(q){ var b=q.ms[at].best, v=q.ms.filter(function(m){return m.best;}).map(function(m){return m.best.total;}); q.m=b?b.total:null; q.low=Math.min.apply(null,v); q.is=q.m!==null&&q.m<=q.low; });
    var ctry={}; S.cards.forEach(function(q){ ctry[FC.country(q.c)]=1; }); if(!ctry[S.cctry]) S.cctry="";
    $("cctry").innerHTML='<option value="">All countries</option>'+Object.keys(ctry).sort().map(function(x){return '<option>'+esc(x)+'</option>';}).join(""); $("cctry").value=S.cctry;
    var any=S.cards[0]?S.cards[0].ms:[]; if(!any.some(function(m){return m.key===S.cmon;})) S.cmon="";
    $("cmon").innerHTML='<option value="">Any month</option>'+any.slice(at).map(function(m){return '<option value="'+m.key+'">'+esc(m.name)+'</option>';}).join(""); $("cmon").value=S.cmon; $("sortbox").hidden=!!S.cmon;
    var show=S.cards.filter(function(q){return !S.cctry||FC.country(q.c)===S.cctry;}); if(S.cmon){ paintMonth(show); return; }
    var cheap=function(a,b){return a.p-b.p;}, time=function(a,b){return Math.round(100*a.s.over)-Math.round(100*b.s.over)||cheap(a,b);};
    var L=show.slice().sort(S.csort==="price"?cheap:S.csort==="month"?function(a,b){return (a.m===null?1e9:a.m)-(b.m===null?1e9:b.m)||cheap(a,b);}:S.csort==="name"?function(a,b){return N(a.c).localeCompare(N(b.c));}:time);
    var G=S.csort!=="best"?[["",L]]:[[mon+" is the cheapest month to fly",L.filter(function(q){return q.is;})],["Near their lowest price, for another month",L.filter(function(q){return !q.is&&q.s.near;})],["Other destinations",L.filter(function(q){return !q.is&&!q.s.near;})]];
    var h=at?'<p class="note">No days are left to fly in '+FC.LONGMON[+now.slice(5,7)-1]+', so the list uses '+mon+'.</p>':"", first=Object.keys(S.nights).sort()[0];
    G.forEach(function(g){ if(!g[1].length) return; h+=(g[0]?'<h3 class="old-h">'+esc(g[0])+' <span class="cnt">'+g[1].length+'</span></h3>':'')+'<div class="rows charts">'+g[1].map(function(q){ return chartCard(q,mon,at); }).join("")+'</div>'; });
    $("charts").innerHTML=h+'<p class="note">'+(first?'“Best historical time to buy” means the price now is within 5% of the lowest recorded, over at least '+FC.ENOUGH+' nights since 1 Jan 2027. Until then, “near lowest” is only an early sign, from records since '+esc(F(FC.dayNum(first)))+'. Past prices do not predict future prices. Fares from before 23 Dec 2026 came from a different source and covered fewer dates. Tickets with stops were added on 1 Jan 2027, which can lower a price without a real price drop.':'The nightly price record did not load, so the best time to buy cannot be shown.')+'</p>';
  }
  function chartCard(q,mon,at){
    var t=q.x.t, s=q.s, pct=Math.round(100*s.over);
    var tags=q.is?'<span class="tag s-buy">'+mon+' is the cheapest month</span>':q.m===null?'<span class="tag s-idle">No '+mon+' fare recorded</span>':'<span class="tag s-wait">'+mon+': '+money(q.m)+', '+money(q.m-q.low)+' above the cheapest month</span>';
    tags+=s.good?'<span class="tag s-buy">Best historical time to buy</span>':s.near?'<span class="tag s-idle">Near lowest, still learning ('+s.n+' of '+FC.ENOUGH+' nights)</span>':s.seen>=7?'<span class="tag s-idle">'+pct+'% above lowest recorded</span>':'<span class="tag s-idle">Too new to judge</span>';
    return '<button type="button" class="row" data-go="'+q.c+'" data-from="'+t.start+'"><span><b>'+esc(N(q.c))+'</b> <small>'+esc(FC.country(q.c))+'</small>'+startTag(t.start)+'<small>'+dt(when(t))+'</small></span><span class="o-price px">'+money(q.p)+'<small>one way now</small></span>'+
      '<span class="wide tags">'+tags+'</span><span class="wide">'+chart(q.ms,at)+'</span><small class="wide">'+(s.seen?'Lowest recorded: '+money(s.all.p)+", "+esc(F(s.all.day,true))+'. ':'')+ageHtml(t.seen)+'</small></button>';
  }
  /* one travel month: when to buy, for every destination or one country */
  function leadNote(){ var up=0,n=0,k=1; S.db.lead.forEach(function(x){ if(x[1]<=30){ k*=1+x[2]/100; n+=x[3]; } }); up=Math.round(100*(k-1));
    return n&&up>0?' In your own records, fares rose about '+up+'% on average during the last 30 days before departure ('+n.toLocaleString("en")+' price comparisons).':''; }
  var RULE='The usual low period is 50 to 133 days before departure. This is a general rule for international flights, from <a href="https://blog.google/products-and-platforms/products/search/holiday-travel-trends-2026/" target="_blank" rel="noopener" style="color:var(--accent)">Google Flights data</a>, not a promise for one route.';
  function paintMonth(list){
    var at=0, name=""; list.concat(S.cards.slice(0,1)).forEach(function(q){ q.ms.forEach(function(m,i){ if(m.key===S.cmon){ at=i; name=m.name; } }); });
    var L=list.map(function(q){ var b=q.ms[at].best; return {q:q,b:b,g:FC.buyGuide(S.buy,q.c,S.cmon,b?b.total:null,S.db.today)}; });
    L.sort(function(x,y){ return (!x.b)-(!y.b)||(y.g.near-x.g.near)||(x.b?x.b.total-y.b.total:N(x.q.c).localeCompare(N(y.q.c))); });
    var g=FC.buyGuide(null,"",S.cmon,0,S.db.today), known=L.filter(function(x){return x.b;}), none=L.filter(function(x){return !x.b;});
    var h='<p class="using"><b>To fly in '+esc(name)+(S.cctry?' to '+esc(S.cctry):'')+':</b> '+(g.left<30?'buy soon. Fares usually rise in the last 30 days.':g.left<50?'buy soon. The usual low period ended '+dt(F(g.to))+'.':'usually buy from '+dt(F(g.from,true)+" to "+F(g.to))+'.'+(g.left>133?' You do not need to rush, but a low price before then is still worth taking.':' That period is open now.'))+'</p>';
    h+='<div class="rows charts">'+known.map(function(x){ return monthCard(x,at,name); }).join("")+'</div>';
    if(none.length) h+='<h3 class="old-h">No '+esc(name)+' fare yet <span class="cnt">'+none.length+'</span></h3><div class="rows charts">'+none.map(function(x){ return '<div class="row still"><span class="wide"><b>'+esc(N(x.q.c))+'</b> <small>'+esc(FC.country(x.q.c))+'</small></span><span class="wide">'+buyPlan(x.q.c,x.q.ms[at],x.q.ms,false)+'</span></div>'; }).join("")+'</div>';
    $("charts").innerHTML=h+'<p class="note">'+RULE+leadNote()+' '+NOTE+'</p>';
  }
  function monthCard(x,at,name){ var t=x.b;
    return '<div class="row still"><span class="wide head"><span><b>'+esc(N(x.q.c))+'</b> <small>'+esc(FC.country(x.q.c))+'</small></span><span class="tag '+x.g.cls+'">'+esc(x.g.tag)+'</span></span><span class="wide">'+buyPlan(x.q.c,x.q.ms[at],x.q.ms,false)+'</span>'+
      '<button type="button" class="linkbtn wide" data-go="'+x.q.c+'" data-from="'+t.start+'" data-day="'+t.date+'" data-key="'+FC.key(t)+'">See this trip to '+esc(N(x.q.c))+'</button></div>';
  }
  /* the buying plan for one destination and travel month */
  function line(ns){ if(ns.length<2) return ""; var W=300,H=54,a=ns[0][0],b=ns[ns.length-1][0],p=ns.map(function(x){return x[1];}),lo=Math.min.apply(null,p),hi=Math.max.apply(null,p);
    var X=function(d){return 4+(W-8)*(d-a)/(b-a);}, Y=function(v){return hi===lo?H/2:6+(H-12)*(hi-v)/(hi-lo);}, d="M"+X(ns[0][0]).toFixed(1)+" "+Y(ns[0][1]).toFixed(1);
    ns.slice(1).forEach(function(x){ d+="H"+X(x[0]).toFixed(1)+"V"+Y(x[1]).toFixed(1); });
    return '<figure class="trend"><svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Price from '+esc(F(a))+' to '+esc(F(b))+', between '+money(lo)+' and '+money(hi)+'"><path d="'+d+'"/><circle cx="'+X(b).toFixed(1)+'" cy="'+Y(ns[ns.length-1][1]).toFixed(1)+'" r="4"/></svg><figcaption><span>'+esc(F(a,true))+'</span><span>'+(lo===hi?"No change":money(lo)+" to "+money(hi))+'</span><span>'+esc(F(b,true))+'</span></figcaption></figure>'; }
  function nearest(ms,key){ var i=ms.map(function(m){return m.key;}).indexOf(key), b=null; ms.forEach(function(m,k){ if(m.best&&(b===null||Math.abs(k-i)<Math.abs(b-i))) b=k; }); return b===null?null:ms[b]; }
  function buyPlan(c,m,ms,link){
    var b=m.best, g=FC.buyGuide(S.buy,c,m.key,b?b.total:null,S.db.today), last=g.nights.slice(-8), rows=[], near=b?null:nearest(ms,m.key);
    if(b) rows.push(["Price now",'<b class="px">'+money(b.total)+'</b> one way, '+dt(when(b))+'<br>'+startTag(b.start)+'<br>'+esc(stops(b))+(link?'<br><button type="button" class="linkbtn" data-plan="'+m.key+'">See this trip</button>':'')]);
    else rows.push(["Price now",(last.length?'No fare found in the last '+FC.CURRENT+' days. It was last <b class="px">'+money(last[last.length-1][1])+'</b>, recorded '+esc(F(last[last.length-1][0]))+'.':'No fare recorded yet.')+(near?' The closest month with one is '+esc(near.name)+', at <b class="px">'+money(near.best.total)+'</b> from '+esc(N(near.best.start))+'.':'')]);
    if(last.length) rows.push(["Last "+(last.length===1?"night":last.length+" nights"),'<span class="px">B$'+last.map(function(x){return x[1];}).join(", ")+'</span>'+line(g.nights)]);
    if(g.low) rows.push(["Lowest recorded",'<b class="px">'+money(g.low.p)+'</b>, first seen '+esc(F(g.low.day))]);
    rows.push(["Usual low period",dt(g.period)]);
    rows.push(["When to buy",'<b>'+esc(g.text)+'</b>']);
    rows.push(["Evidence",esc(g.evidence)+(g.n<FC.ENOUGH?'. Treat this as an early guide.':'.')]);
    return '<table class="plan">'+rows.map(function(x){return '<tr><th scope="row">'+x[0]+'</th><td>'+x[1]+'</td></tr>';}).join("")+'</table>';
  }
  // Destination tab: one line per travel month, which opens into its plan
  function guideSec(ms){
    var rows=ms.map(function(m){ var b=m.best, g=FC.buyGuide(S.buy,S.to,m.key,b?b.total:null,S.db.today);
      return '<details data-m="'+m.key+'"'+(S.gopen===m.key?' open':'')+'><summary><span><b>'+esc(m.name)+'</b><small>'+esc(g.text)+'</small></span><span class="gp"><b class="px">'+(b?money(b.total):"–")+'</b><span class="tag '+g.cls+'">'+esc(g.tag)+'</span></span></summary>'+buyPlan(S.to,m,ms,true)+'</details>'; });
    return '<section class="sec" id="guide"><h3>When to buy, by travel month</h3><p class="lede">For flights to '+esc(N(S.to))+' from Brunei, Miri or Kota Kinabalu. Tap a month to see its buying plan.</p><div class="guide">'+rows.join("")+'</div><p class="note">'+RULE+leadNote()+' '+NOTE+'</p></section>';
  }
  var NOTE='Prices are one way and per person. A lower price can mean that the search found another flight, not that an airline cut its fare. A firm verdict needs '+FC.ENOUGH+' nights of records from 1 Jan 2027.';
  $("out").addEventListener("toggle",function(ev){ var d=ev.target; if(d.dataset&&d.dataset.m) S.gopen=d.open?d.dataset.m:S.gopen===d.dataset.m?null:S.gopen; },true);
  $("cmon").addEventListener("change",function(){ S.cmon=$("cmon").value; if(S.db) paintCharts(); });
  $("cctry").addEventListener("change",function(){ S.cctry=$("cctry").value; if(S.db) paintCharts(); });
  $("csort").addEventListener("change",function(){ S.csort=$("csort").value; store("fc-csort",S.csort); if(S.db) paintCharts(); });
  function monthSec(){
    var ms=FC.months(S.cur,starts(),S.to); if(!ms.some(function(m){return m.best;})) ms=FC.months(S.db,starts(),S.to); var known=ms.filter(function(m){return m.best;}); if(!known.length) return "";
    var c=known.map(function(m){return m.best;}).sort(function(x,y){return x.total-y.total;}).slice(0,3);
    return '<section class="sec"><h3>Cheapest months to fly to '+esc(N(S.to))+'</h3><p class="lede">Lowest recorded one-way fare from '+esc(label(S.from))+' for each month, in B$. A dash means no fare is recorded yet.</p>'+chart(ms)+
      '<p class="note">Cheapest days: '+c.map(function(t){return dt(F(t.date))+' from '+esc(N(t.start))+', '+money(t.total);}).join("; ")+'.</p></section>'+(FC.STARTS.indexOf(S.from)>=0||S.from===ANY?guideSec(FC.months(S.cur,FC.STARTS,S.to)):"");
  }

  document.addEventListener("click",function(ev){
    var g=ev.target.closest("[data-go]"); if(g){ var src=S.tab; if(g.dataset.from) S.from=g.dataset.from; S.to=g.dataset.go; S.open=null; S.outKey=S.backKey=S.fix=null; S.now=false; S.useDates=false;
      if(src==="today"||src==="charts"){ S.trip="ow"; S.now=boardNow().some(function(x){return x.c===S.to;}); if(g.dataset.day){ S.now=true; S.fix={out:+g.dataset.day,home:null}; S.outKey=g.dataset.key; } }
      if(src==="dates"){ S.trip=S.d2!==null?"rt":"ow"; S.useDates=true; }
      if(src==="budget"){ var x=S.found.filter(function(q){return q.c===S.to;})[0]; S.trip="rt"; S.now=true; S.fix={out:x.outDay,home:x.homeDay}; S.outKey=x.rt?null:FC.key(x.out); S.backKey=x.rt?"RT":FC.key(x.home); }
      if(src!=="places") scroll[src]=window.scrollY; S.tab="places"; setHash(src!=="places"); paint(); window.scrollTo(0,0); return; }
    var pl=ev.target.closest("[data-plan]"); if(pl){ var pm=FC.months(S.cur,FC.STARTS,S.to).filter(function(m){return m.key===pl.dataset.plan;})[0].best;
      S.from=pm.start; S.trip="ow"; S.now=true; S.useDates=false; S.fix={out:pm.date,home:null}; S.outKey=FC.key(pm); S.backKey=null; setHash(true); paint(); window.scrollTo(0,0); return; }
    var o=ev.target.closest("[data-out]"); if(o){ S.outKey=o.dataset.out; S.backKey=null; paintOut(); return; }
    var b=ev.target.closest("[data-back]"); if(b){ S.backKey=b.dataset.back; paintOut(); return; }
    var x=ev.target.closest("[data-act]"); if(!x) return; var k=x.dataset.act;
    if(k==="ball"){ S.bAll=!S.bAll; paintBuy(); } if(k==="dall"){ S.dAll=!S.dAll; paintDates(); }
    if(k==="older"){ S.now=false; S.outKey=S.backKey=null; paintOut(); } if(k==="wide"){ S.flex=7; readDates(); }
    if(k==="clear"){ S.useDates=false; S.fix=null; S.now=false; S.outKey=S.backKey=null; setHash(); paintOut(); }
    if(k==="mydates"){ S.useDates=true; S.trip=S.d2!==null?"rt":"ow"; S.outKey=S.backKey=null; setHash(); paintSeg(); paintOut(); }
    if(k==="gall"){ S.gAll=!S.gAll; paintBudget(); } if(k==="bwide"){ S.bflex=7; $("bflex").value=7; readBudget(); }
  });
  function paint(){
    var y=window.scrollY, n=S.db.today-S.db.newest;
    $("src").textContent="Fares last checked "+F(S.db.newest)+". "+S.db.count+" routes tracked.";
    $("stale").innerHTML=n>1?'<p class="stale">The newest prices are '+n+' days old. The nightly search may have stopped.</p>':'';
    TABS.forEach(function(t){ $("s-"+t).hidden=t!==S.tab; });
    [].forEach.call($("tabbar").children,function(a){ if(a.dataset.tab===S.tab) a.setAttribute("aria-current","page"); else a.removeAttribute("aria-current"); });
    if(S.tab==="today") paintBuy(); else if(S.tab==="dates") paintDates(); else if(S.tab==="budget") paintBudget(); else if(S.tab==="charts") paintCharts(); else { paintSeg(); paintRoute(); paintOut(); }
    window.scrollTo(0,y);
  }
  var sd=store("fc-dates"); if(sd&&typeof sd.a==="number"&&sd.a>FC.todayBN()){ S.d1=sd.a; S.d2=typeof sd.b==="number"?sd.b:null; } if(sd&&[0,3,7].indexOf(sd.f)>=0) S.flex=sd.f;
  var sb=store("fc-budget"); if(sb){ if(sb.amt>0) S.amt=sb.amt; if([0,3,7].indexOf(sb.f)>=0) S.bflex=sb.f; if(/^(2-15|2-4|5-8|9-15)$/.test(sb.s)) S.stay=sb.s;
    if(sb.a>FC.todayBN()) S.b1=sb.a; if(sb.b>FC.todayBN()) S.b2=sb.b; }
  var sc=store("fc-csort"); if(/^(best|time|month|price|name)$/.test(sc)) S.csort=sc;
  $("amt").value=S.amt||""; $("b1").value=toDMY(S.b1); $("b2").value=toDMY(S.b2); $("bflex").value=S.bflex; $("stay").value=S.stay;
  var hs=history.state; if(hs&&hs.tab) Object.keys(hs).forEach(function(k){S[k]=hs[k];}); else readHash(); setHash();
  load();
})();
