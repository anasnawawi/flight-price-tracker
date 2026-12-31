/* Pure logic: no DOM here. Dates are whole day numbers (days since 1970-01-01). */
var FC = (function(){
  var PLACES = {
    BWN:["Bandar Seri Begawan","Brunei","Brunei International Airport"],MYY:["Miri","Malaysia","Miri Airport"],
    BKI:["Kota Kinabalu","Malaysia","Kota Kinabalu International Airport"],KUL:["Kuala Lumpur","Malaysia","Kuala Lumpur International Airport"],
    SIN:["Singapore","Singapore","Changi Airport"],MNL:["Manila","Philippines","Ninoy Aquino International Airport"],
    SEL:["Seoul","South Korea","Incheon and Gimpo airports"],TYO:["Tokyo","Japan","Narita and Haneda airports"],
    OSA:["Osaka","Japan","Kansai and Itami airports"],DXB:["Dubai","United Arab Emirates","Dubai International Airport"],
    LON:["London","United Kingdom","All London airports"],OSL:["Oslo","Norway","Oslo Gardermoen Airport"],
    BEG:["Belgrade","Serbia","Nikola Tesla Airport"],ZAG:["Zagreb","Croatia","Zagreb Airport"],DBV:["Dubrovnik","Croatia","Dubrovnik Airport"],
    SJJ:["Sarajevo","Bosnia and Herzegovina","Sarajevo International Airport"],TIA:["Tirana","Albania","Tirana International Airport"],
    TPE:["Taipei","Taiwan","Taoyuan International Airport"],HKG:["Hong Kong","Hong Kong","Hong Kong International Airport"],
    SHA:["Shanghai","China","Pudong and Hongqiao airports"],BKK:["Bangkok","Thailand","Suvarnabhumi and Don Mueang airports"],
    DPS:["Bali (Denpasar)","Indonesia","Ngurah Rai International Airport"],MEL:["Melbourne","Australia","Melbourne Airport"],
    SYD:["Sydney","Australia","Sydney Airport"],IST:["Istanbul","Türkiye","Istanbul and Sabiha Gökçen airports"],
    PAR:["Paris","France","Charles de Gaulle and Orly airports"],ROM:["Rome","Italy","Fiumicino and Ciampino airports"],
    ZRH:["Zurich","Switzerland","Zurich Airport"],CKG:["Chongqing","China","Jiangbei International Airport"],
    KMG:["Kunming","China","Changshui International Airport"],LJG:["Lijiang","China","Sanyi International Airport"],
    CTU:["Chengdu","China","Tianfu and Shuangliu airports"],SIA:["Xi’an","China","Xianyang International Airport"],
    KWL:["Guilin","China","Liangjiang International Airport"],BJS:["Beijing","China","Capital and Daxing airports"],
    HAN:["Hanoi","Vietnam","Noi Bai International Airport"],DAD:["Da Nang","Vietnam","Da Nang International Airport"],
    SGN:["Ho Chi Minh City","Vietnam","Tan Son Nhat International Airport"],HKT:["Phuket","Thailand","Phuket International Airport"],
    CNX:["Chiang Mai","Thailand","Chiang Mai International Airport"],PER:["Perth","Australia","Perth Airport"],
    CJU:["Jeju","South Korea","Jeju International Airport"],FUK:["Fukuoka","Japan","Fukuoka Airport"],
    SPK:["Sapporo","Japan","New Chitose Airport"],MLE:["Malé","Maldives","Velana International Airport"],
    JKT:["Jakarta","Indonesia","Soekarno–Hatta International Airport"]};
  PLACES.AKL=["Auckland","New Zealand","Auckland Airport"]; PLACES.CHC=["Christchurch","New Zealand","Christchurch Airport"];
  PLACES.VCE=["Venice","Italy","Marco Polo Airport"]; PLACES.CTA=["Catania","Italy","Catania Airport"]; PLACES.PMO=["Palermo","Italy","Palermo Airport"];
  var STARTS=["BWN","MYY","BKI"];             // Brunei, plus the two airports reachable by road
  var STARTNAME={BWN:"Brunei",MYY:"Miri",BKI:"Kota Kinabalu"};
  var MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"], DOW=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  var LONG=["January","February","March","April","May","June","July","August","September","October","November","December"];
  var MAXF=3, CURRENT=7;                      // a full search cycle takes 7 nights, so older than that is not current

  // latitude, longitude: used only to reject silly detours
  var LL={BWN:[4.9,114.9],MYY:[4.3,114],BKI:[5.9,116.1],KUL:[2.7,101.7],SIN:[1.4,104],SEL:[37.5,126.5],TYO:[35.7,140],OSA:[34.4,135.2],DXB:[25.3,55.4],LON:[51.5,-.5],OSL:[60.2,11.1],BEG:[44.8,20.3],ZAG:[45.7,16.1],SJJ:[43.8,18.3],TIA:[41.4,19.7],TPE:[25.1,121.2],HKG:[22.3,113.9],SHA:[31.1,121.8],BKK:[13.7,100.7],DPS:[-8.7,115.2],MEL:[-37.7,144.8],SYD:[-33.9,151.2],IST:[41.3,28.7],PAR:[49,2.5],ROM:[41.8,12.3],ZRH:[47.5,8.6],CKG:[29.7,106.6],KMG:[25.1,102.9],LJG:[26.7,100.2],CTU:[30.3,104.4],SIA:[34.4,108.8],KWL:[25.2,110],BJS:[40.1,116.6],HAN:[21.2,105.8],DAD:[16,108.2],SGN:[10.8,106.7],HKT:[8.1,98.3],CNX:[18.8,99],PER:[-31.9,116],CJU:[33.5,126.5],FUK:[33.6,130.5],SPK:[42.8,141.7],MLE:[4.2,73.5],JKT:[-6.1,106.7],MNL:[14.5,121],VCE:[45.5,12.4],CTA:[37.5,15.1],PMO:[38.2,13.1],AKL:[-37,174.8],CHC:[-43.5,172.5]};
  function km(a,b){ var p=LL[a],q=LL[b],r=Math.PI/180; if(!p||!q) return 0;
    return 12742*Math.asin(Math.sqrt(Math.pow(Math.sin((q[0]-p[0])*r/2),2)+Math.cos(p[0]*r)*Math.cos(q[0]*r)*Math.pow(Math.sin((q[1]-p[1])*r/2),2))); }
  function sane(total,o,d){ var x=km(o,d); return total<=Math.max(x*1.8,x+2200); }
  function dayNum(iso){ return Date.UTC(+iso.slice(0,4),+iso.slice(5,7)-1,+iso.slice(8,10))/864e5; }
  function dayIso(n){ return new Date(n*864e5).toISOString().slice(0,10); }
  function todayBN(){ return Math.floor((Date.now()+288e5)/864e5); }   // Brunei is UTC+8
  function fmt(n,noYear){ var d=new Date(n*864e5); return DOW[d.getUTCDay()]+" "+d.getUTCDate()+" "+MON[d.getUTCMonth()]+(noYear?"":" "+d.getUTCFullYear()); }

  function parse(doc,today){
    var b=dayNum(doc.built), db={lead:doc.lead||[],built:b,today:today,adj:{},into:{},rt:{},timing:{},count:0,newest:0,air:{}};
    Object.keys(doc.routes).forEach(function(k){
      var o=k.slice(0,3), d=k.slice(4), x=doc.routes[k], e={o:o,d:d,km:km(o,d),f:{}}, any=false; db.count++;
      x.o.forEach(function(r){ var day=b+r[0], seen=b+r[2]; if(seen>db.newest) db.newest=seen;
        if(day<=today) return; any=true; e.f[day]={p:r[1],seen:seen,low:r[3],n:r[4],s:r[5]||0}; });
      x.r.forEach(function(r){ var day=b+r[0], seen=b+r[3]; if(seen>db.newest) db.newest=seen;
        if(day<=today) return; (db.rt[k]=db.rt[k]||[]).push({out:day,back:day+r[1],p:r[2],seen:seen,low:r[4],n:r[5]}); });
      db.timing[k]=x.t||[];
      if(any){ e.days=Object.keys(e.f).map(Number); (db.adj[o]=db.adj[o]||[]).push(e); (db.into[d]=db.into[d]||[]).push(e); db.air[o]=db.air[d]=1; }
    });
    return db;
  }
  // the same data with only fares searched in the last full cycle
  // Counted from the newest search, so nothing drops out between midnight and the 2 AM run.
  function currentOnly(db){ var ref=db.today-db.newest<=1?db.newest:db.today;
    var c={built:db.built,today:db.today,adj:{},into:{},rt:{},timing:db.timing,newest:db.newest,air:{}};
    Object.keys(db.adj).forEach(function(o){ db.adj[o].forEach(function(e){ var f={}, any=false;
      Object.keys(e.f).forEach(function(d){ if(ref-e.f[d].seen<=CURRENT){ f[d]=e.f[d]; any=true; } });
      if(any){ var n={o:e.o,d:e.d,km:e.km,f:f,days:Object.keys(f).map(Number)}; (c.adj[e.o]=c.adj[e.o]||[]).push(n); (c.into[e.d]=c.into[e.d]||[]).push(n); c.air[e.o]=c.air[e.d]=1; } }); });
    Object.keys(db.rt).forEach(function(k){ var l=db.rt[k].filter(function(r){return ref-r.seen<=CURRENT;}); if(l.length) c.rt[k]=l; });
    return c;
  }
  function trip(legs){
    var t=0, st=0, old=Infinity; legs.forEach(function(l){ t+=l.f.p; st+=l.f.s||0; old=Math.min(old,l.f.seen); });
    return {legs:legs,total:t,seen:old,start:legs[0].o,end:legs[legs.length-1].d,date:legs[0].day,last:legs[legs.length-1].day,flights:legs.length,stops:st};
  }
  function key(t){ return t.legs[0].o+t.legs.map(function(l){return ">"+l.d;}).join(""); }
  function unroll(s){ var a=[]; while(s){ a.push(s.leg); s=s.prev; } return a; }
  function has(s,c){ while(s){ if(s.leg.o===c||s.leg.d===c) return true; s=s.prev; } return false; }

  // Cheapest trip from one start to every city, first flight between days a and b.
  // Each later flight leaves the same day or the day after. Result: {city:[best with 1,2,3 flights]}.
  function outFrom(db,start,a,b){
    var res={}, level={}; level[start]={};
    for(var f=1;f<=MAXF;f++){ var next={};
      Object.keys(level).forEach(function(c){ (db.adj[c]||[]).forEach(function(e){ if(e.d===start) return;
        e.days.forEach(function(day){ var ds=day, prev=null;
          if(f===1){ if(day<a||day>b) return; }
          else { [day,day-1].forEach(function(x){ var s=level[c][x]; if(s&&(!prev||s.c<prev.c)&&!has(s,e.d)) prev=s; }); if(!prev) return; }
          var far=(prev?prev.km:0)+e.km; if(prev&&!sane(far,start,e.d)) return;
          var cost=(prev?prev.c:0)+e.f[ds].p, slot=next[e.d]=next[e.d]||{};
          if(!slot[day]||cost<slot[day].c) slot[day]={c:cost,km:far,leg:{o:e.o,d:e.d,day:day,f:e.f[ds]},prev:prev}; }); }); });
      Object.keys(next).forEach(function(c){ var m=null; Object.keys(next[c]).forEach(function(d){ if(!m||next[c][d].c<m.c) m=next[c][d]; });
        (res[c]=res[c]||[]).push(trip(unroll(m).reverse())); });
      level=next; }
    return res;
  }
  // Cheapest trip from every city into one end, by day of the first flight: {city:{day:[per flight count]}}
  // only: when given, the last step skips every city that is not in this list (much faster)
  function inTo(db,end,only){
    var res={}, level={}; level[end]={};
    for(var f=1;f<=MAXF;f++){ var next={};
      Object.keys(level).forEach(function(c){ (db.into[c]||[]).forEach(function(e){ if(e.o===end||(only&&f===MAXF&&only.indexOf(e.o)<0)) return;
        e.days.forEach(function(day){ var ds=day, prev=null;
          if(f>1){ [day,day+1].forEach(function(x){ var s=level[c][x]; if(s&&(!prev||s.c<prev.c)&&!has(s,e.o)) prev=s; }); if(!prev) return; }
          var far=(prev?prev.km:0)+e.km; if(prev&&!sane(far,e.o,end)) return;
          var cost=(prev?prev.c:0)+e.f[ds].p, slot=next[e.o]=next[e.o]||{};
          if(!slot[day]||cost<slot[day].c) slot[day]={c:cost,km:far,leg:{o:e.o,d:e.d,day:day,f:e.f[ds]},prev:prev}; }); }); });
      Object.keys(next).forEach(function(c){ Object.keys(next[c]).forEach(function(d){
        var r=res[c]=res[c]||{}; (r[d]=r[d]||[]).push(next[c][d]); }); });
      level=next; }
    return res;
  }
  // fewest flights among trips within 10% of the cheapest
  function pick(list){
    if(!list||!list.length) return null; var min=Math.min.apply(null,list.map(function(t){return t.total;}));
    return list.filter(function(t){return t.total<=min*1.1;}).sort(function(x,y){return x.flights-y.flights||x.stops-y.stops||x.total-y.total;})[0];
  }
  function homeBetween(map,from,a,b){
    var r=map[from], l=[]; if(!r) return null;
    Object.keys(r).forEach(function(d){ if(+d>=a&&+d<=b) r[d].forEach(function(s){ l.push(s); }); });
    if(!l.length) return null; var byF={}; l.forEach(function(s){ var n=unroll(s).length; if(!byF[n]||s.c<byF[n].c) byF[n]=s; });
    return pick(Object.keys(byF).map(function(n){return trip(unroll(byF[n]));}));
  }
  // Board: every destination, cheapest start of the three; the other starts are kept beside it.
  function board(db){
    var by={}; STARTS.forEach(function(s){ var r=outFrom(db,s,db.today+1,db.today+400);
      Object.keys(r).forEach(function(c){ if(STARTS.indexOf(c)>=0) return; (by[c]=by[c]||[]).push(pick(r[c])); }); });
    return Object.keys(by).map(function(c){ var l=by[c].sort(function(x,y){return x.total-y.total;}); return {c:c,t:l[0],others:l.slice(1)}; })
      .sort(function(x,y){return x.t.total-y.t.total;});
  }
  // Travel dates: out and home (home null = one way), each within +-flex days. Home ends where the trip started.
  function byDates(db,out,home,flex,starts){
    var by={}, T=db.today+1;
    (starts||STARTS).forEach(function(s){
      var hi=out+flex; if(home!==null) hi=Math.min(hi,home+flex-1);
      var o=outFrom(db,s,Math.max(T,out-flex),hi), h=home===null?null:inTo(db,s), cs=Object.keys(o);
      if(home!==null) Object.keys(db.rt).forEach(function(k){ if(k.slice(0,3)===s&&cs.indexOf(k.slice(4))<0) cs.push(k.slice(4)); });
      cs.forEach(function(c){ if(STARTS.indexOf(c)>=0&&!starts) return;
        var t=pick(o[c]), row=null;
        if(t&&home===null) row={c:c,start:s,out:t,home:null,total:t.total,seen:t.seen,full:true};
        else if(t){ var b=homeBetween(h,c,Math.max(home-flex,t.last+1),home+flex);
          row=b?{c:c,start:s,out:t,home:b,total:t.total+b.total,seen:Math.min(t.seen,b.seen),full:true}:{c:c,start:s,out:t,home:null,total:t.total,seen:t.seen,full:false}; }
        if(home!==null) (db.rt[s+"-"+c]||[]).forEach(function(r){
          if(Math.abs(r.out-out)>flex||Math.abs(r.back-home)>flex) return;
          if(!row||!row.full||r.p<row.total) row={c:c,start:s,rt:r,total:r.p,seen:r.seen,full:true}; });
        if(row) (by[c]=by[c]||[]).push(row); }); });
    var rank=function(x,y){return (y.full-x.full)||x.total-y.total;};
    return Object.keys(by).map(function(c){ var l=by[c].sort(rank); l[0].others=l.slice(1); return l[0]; }).sort(rank);
  }
  // Every distinct route for one pair, each at its cheapest dates with the first flight between a and b.
  function ways(db,o,d,a,b){
    var best={};
    function step(c,legs,seen,cost,far){
      if(legs.length>=MAXF) return; var last=legs.length?legs[legs.length-1].day:null;
      (db.adj[c]||[]).forEach(function(e){ if(seen.indexOf(e.d)>=0) return; if(e.d!==d&&legs.length===MAXF-1) return;
        if(legs.length+(e.d!==d)&&!sane(far+e.km+km(e.d,d),o,d)) return;
        var days=last===null?Object.keys(e.f).filter(function(x){return +x>=a&&+x<=b;}):[last,last+1].filter(function(x){return e.f[x];});
        days.forEach(function(x){ var l=legs.concat([{o:e.o,d:e.d,day:+x,f:e.f[x]}]), t=cost+e.f[x].p;
          if(e.d===d){ var k=l.map(function(q){return q.o;}).join(); if(!best[k]||t<best[k].total) best[k]=trip(l); }
          else step(e.d,l,seen.concat([e.d]),t,far+e.km); }); }); }
    step(o,[],[o],0,0);
    return Object.keys(best).map(function(k){return best[k];}).sort(function(x,y){return x.total-y.total||x.flights-y.flights;});
  }
  // Everything a budget search needs, worked out once per data load: for each start and city,
  // the best trip there and the best trip home for every day the first flight can leave.
  function roundTable(db){
    var home={}, out={};
    function flat(r){ var a=[]; Object.keys(r||{}).forEach(function(d){ var m=null,l=r[d]; l.forEach(function(x){ if(!m||x.c<m.c) m=x; });
      var cap=m.c*1.1; l=l.filter(function(x){return x.c<=cap;}); a.push({day:+d,c:l[0].c,s:l[0]}); }); return a.sort(function(x,y){return x.day-y.day;}); }   // l is ordered fewest flights first
    STARTS.forEach(function(s){ var m=inTo(db,s); home[s]={}; Object.keys(m).forEach(function(c){ home[s][c]=flat(m[c]); }); });
    Object.keys(db.air).forEach(function(c){ if(STARTS.indexOf(c)>=0) return; var m=inTo(db,c,STARTS);
      STARTS.forEach(function(s){ if(m[s]) (out[c]=out[c]||{})[s]=flat(m[s]).map(function(x){ x.last=unroll(x.s).pop().day; return x; }); }); });
    return {home:home,out:out,rt:db.rt,today:db.today};
  }
  // The lowest round trip to each city, for q={out,home,flex,min,max}: dates may be null, min and max are nights away.
  // Result per city: best trip, up to two other date pairs, and the best from the other start cities.
  function rounds(tab,q){
    var T=tab.today+1, res=[], cities={};
    Object.keys(tab.out).forEach(function(c){cities[c]=1;}); Object.keys(tab.rt).forEach(function(k){ if(STARTS.indexOf(k.slice(0,3))>=0&&STARTS.indexOf(k.slice(4))<0) cities[k.slice(4)]=1; });
    var a=q.out===null?T:Math.max(T,q.out-q.flex), b=q.out===null?Infinity:q.out+q.flex;
    var ha=q.home===null?-Infinity:q.home-q.flex, hb=q.home===null?Infinity:q.home+q.flex;
    var lo=q.home===null?q.min:1, hi=q.home===null?q.max:q.out===null?q.max:Infinity; if(q.home!==null&&q.out===null) lo=q.min;
    Object.keys(cities).forEach(function(c){ var per=[];
      STARTS.forEach(function(s){ var list=[], O=(tab.out[c]||{})[s]||[], H=(tab.home[s]||{})[c]||[];
        O.forEach(function(o){ if(o.day<a||o.day>b) return; var m=null;
          H.forEach(function(h){ var n=h.day-o.last; if(n<lo||n>hi||h.day<ha||h.day>hb) return; if(!m||h.c<m.c) m=h; });
          if(m) list.push({total:o.c+m.c,o:o,h:m,out:o.day,home:m.day}); });
        (tab.rt[s+"-"+c]||[]).forEach(function(r){ var n=r.back-r.out; if(r.out<a||r.out>b||r.back<ha||r.back>hb||n<lo||n>hi) return; list.push({total:r.p,rt:r,out:r.out,home:r.back}); });
        if(!list.length) return; list.sort(function(x,y){return x.total-y.total||x.out-y.out;});
        var top=list[0], more=[]; list.forEach(function(x){ if(more.length<2&&[top].concat(more).every(function(z){return Math.abs(z.out-x.out)>=4;})) more.push(x); });
        var e={c:c,start:s,total:top.total,rt:top.rt||null,outDay:top.out,homeDay:top.home,more:more.map(function(x){return {total:x.total,out:x.out,home:x.home};})};
        if(!top.rt){ e.out=trip(unroll(top.o.s)); e.home=trip(unroll(top.h.s)); }
        e.seen=top.rt?top.rt.seen:Math.min(e.out.seen,e.home.seen); per.push(e); });
      if(per.length){ per.sort(function(x,y){return x.total-y.total;}); per[0].others=per.slice(1); res.push(per[0]); } });
    return res;
  }
  // nearest to the budget first; at most 10% over it
  function budget(list,amount){ return list.filter(function(x){return x.total<=amount*1.1;}).sort(function(x,y){return Math.abs(x.total-amount)-Math.abs(y.total-amount)||x.total-y.total;}); }
  // lowest price from any of the starts to every city: {city:price}
  function lowest(db,starts){ var m={}; starts.forEach(function(s){ var r=outFrom(db,s,db.today+1,db.today+400);
    Object.keys(r).forEach(function(c){ r[c].forEach(function(t){ if(m[c]===undefined||t.total<m[c]) m[c]=t.total; }); }); }); return m; }
  // cheapest first-flight day in each of the next 12 months for one or more starts
  function months(db,starts,d){
    var map=inTo(db,d,starts), y=+dayIso(db.today).slice(0,4), m=+dayIso(db.today).slice(5,7)-1, out=[], idx={};
    for(var i=0;i<12;i++){ var yy=y+Math.floor((m+i)/12), mm=(m+i)%12; idx[yy+"-"+mm]=i; out.push({key:yy+"-"+(mm<9?"0":"")+(mm+1),name:LONG[mm]+" "+yy,label:MON[mm],year:(i===0||mm===0)?"’"+String(yy).slice(2):"",best:null}); }
    starts.forEach(function(s){ var r=map[s]||{}; Object.keys(r).forEach(function(day){ var iso=dayIso(+day), i=idx[(+iso.slice(0,4))+"-"+(+iso.slice(5,7)-1)];
      if(i===undefined) return; r[day].forEach(function(x){ if(!out[i].best||x.c<out[i].best.total) out[i].best=trip(unroll(x)); }); }); });
    return out;
  }
  var METHOD="2027-01-01", ENOUGH=30, STRONG=90;   // nights searched the same way; nights needed for a verdict
  // Price now against the nightly record. A verdict needs ENOUGH nights searched the same way.
  function standing(nights,c,now,today){
    function scan(from){ var all={p:now,day:today}, n=0; Object.keys(nights||{}).sort().forEach(function(k){ var r=nights[k][c], d=dayNum(k); if(!r||d>today||k<from) return;
      n++; if(r[0]<all.p||(r[0]===all.p&&d<all.day)) all={p:r[0],day:d}; }); return {all:all,n:n}; }
    var same=scan(METHOD), any=scan(""), ok=same.n>=ENOUGH, use=ok?same:any, over=now/use.all.p-1;
    return {all:use.all,n:same.n,seen:any.n,over:over,near:any.n>=7&&over<=.05,good:ok&&over<=.05};
  }
  // When to buy for one travel month ("2027-11"). Google Flights: international fares are usually in their low
  // range 50 to 133 days before departure. The record adds whether today's price is low for that month.
  function buyGuide(buy,c,key,price,today){
    var first=dayNum(key+"-01"), left=first-today, g={from:first-133,to:first-50,left:left,n:0,t:0,low:null,over:null,nights:[]};
    var s=buy&&buy.dest&&buy.dest[c]&&buy.dest[c][key], since=buy?dayNum(buy.since):0;
    if(s){ g.n=s.n; g.t=s.t; s.h.forEach(function(x,i){ if(x[1]===null) return; if(!g.low||x[1]<g.low.p) g.low={p:x[1],day:since+x[0]};
        for(var d=x[0], e=i+1<s.h.length?s.h[i+1][0]-1:s.last; d<=e; d++) g.nights.push([since+d,x[1]]); });   // one price per night
      if(price!==null&&g.low&&price<g.low.p) g.low={p:price,day:today}; }
    if(price!==null&&g.low) g.over=price/g.low.p-1;
    var ok=g.n>=ENOUGH&&g.over!==null, some=g.t>=5&&g.over!==null, at=some&&g.over<=.05, by=fmt(g.to); g.near=at;
    g.evidence=g.n>=STRONG?"Good evidence, "+g.n+" nights":g.n>=ENOUGH?"Early evidence, "+g.n+" nights":"Still learning, "+g.n+" of "+ENOUGH+" nights";
    g.period=left<50?"Ended "+by:fmt(g.from)+" to "+by;
    var pct=some?Math.round(100*g.over):0;
    if(price===null){ g.cls="s-idle"; g.tag="No fare recorded"; g.text=left<50?"The usual low period ended "+by+".":"Usually buy from "+fmt(g.from,true)+" to "+by+"."; }
    else if(left<30){ g.cls="s-buy"; g.tag="Buy soon"; g.text="Buy soon. Fares usually rise in the last 30 days."; }
    else if(left<50){ g.cls="s-buy"; g.tag="Buy soon"; g.text="Buy soon. The usual low period has ended, and fares usually rise from here."; }
    else if(left<=133){
      if(at){ g.cls="s-buy"; g.tag=ok?"Best time to buy":"Reasonable to buy now"; g.text=(ok?"Now is a good time":"Now is reasonable")+". Buy by "+by+"."; }
      else if(some){ g.cls="s-wait"; g.tag=pct+"% above its low"; g.text="Watch it. It has been as low as B$"+g.low.p+". Buy by "+by+"."; }
      else { g.cls="s-buy"; g.tag="In the usual low period"; g.text="The usual low period is open. Buy by "+by+"."; } }
    else { g.cls=ok&&at?"s-buy":"s-idle"; g.tag=ok&&at?"Low so far":some&&!at?pct+"% above its low":"No rush";
      g.text="No rush. Watch it, and buy by "+by+"."+(g.low?" A fare clearly below B$"+g.low.p+" before "+fmt(g.from,true)+" is a good reason to buy early.":""); }
    return g;
  }
  function verdict(t){   // against the lowest price ever seen for the same flights on the same dates
    var low=0, n=Infinity; t.legs.forEach(function(l){ low+=l.f.low; n=Math.min(n,l.f.n); });
    var over=Math.round(100*(t.total-low)/low);
    if(n<3) return {cls:"s-idle",tag:"Too new to judge",text:"This exact date has been searched on "+n+" night"+(n===1?"":"s")+" only."};
    if(over<=5) return {cls:"s-buy",tag:"At its low",text:"This is within 5% of the lowest price seen for these dates, over "+n+" nights."};
    return {cls:"s-wait",tag:over+"% above low",text:"These dates have been as low as B$"+low+"."};
  }
  function name(c){ return PLACES[c]?PLACES[c][0]:c; }
  function country(c){ return PLACES[c]?PLACES[c][1]:""; }
  function airport(c){ return PLACES[c]?PLACES[c][2]:"Airport code "+c; }
  function live(o,d,day,back){ return "https://www.google.com/travel/flights?q="+encodeURIComponent("Flights from "+o+" to "+d+" on "+dayIso(day)+(back?" through "+dayIso(back):" one way")); }
  return {STARTS:STARTS,STARTNAME:STARTNAME,CURRENT:CURRENT,parse:parse,currentOnly:currentOnly,board:board,byDates:byDates,ways:ways,months:months,lowest:lowest,roundTable:roundTable,rounds:rounds,budget:budget,
    pick:pick,verdict:verdict,standing:standing,buyGuide:buyGuide,METHOD:METHOD,ENOUGH:ENOUGH,LONGMON:LONG,key:key,name:name,country:country,airport:airport,live:live,dayNum:dayNum,dayIso:dayIso,todayBN:todayBN,fmt:fmt};
})();
if(typeof module!=="undefined") module.exports=FC;
