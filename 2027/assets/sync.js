/* 기기 연동: 같은 연동 코드를 넣은 기기끼리 형광펜·밑줄·손글씨·메모를 맞춘다.
   서버에는 코드의 해시와 페이지별 표시만 저장된다. 코드를 아는 사람만 읽고 쓸 수 있다.
   기록은 지금처럼 이 기기에 먼저 저장되고, 연결되면 서버와 주고받는다.
   저장 형식(marks.js와 같다): { m:{블록이름:[{s,t,h,u}]}, ink:[{k,x,y,c,w,p}], n:[{i,k,s,t,x,d}] } */
var WFSync=(function(){
  var API='https://brbgssargkjogjcjfhix.supabase.co/rest/v1/rpc/',KEY='sb_publishable_GPmdlu_c8Ey_dHFGheetAQ_t1Cu7xsC';
  var RE=/^wf27-(sermon-)?marks:([\w-]+)$/,CK='wf27-sync-code',MK='wf27-sync-meta';
  var ABC='23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; /* 헷갈리는 0·O·1·I는 뺐다 */
  var busy=false,again=false,timer,status={state:'off',last:0,err:''};

  /* ---- 읽기·검사·합치기 (모아보기의 백업 불러오기와 함께 쓴다) ---- */
  function num(v,lo,hi){return typeof v==='number'&&isFinite(v)&&v>=lo&&v<=hi}
  function str(v,max){return typeof v==='string'&&v.length>0&&v.length<=max}
  /* 받아 온 값은 믿지 않고, 아는 모양의 값만 골라 새로 만든다 */
  function clean(d){
    var o={m:{},ink:[],n:[]};if(!d||typeof d!=='object')return o;
    Object.keys(d.m&&typeof d.m==='object'?d.m:{}).forEach(function(k){
      if(k.length>60||k==='__proto__'||!Array.isArray(d.m[k]))return;
      var a=d.m[k].filter(function(r){return r&&num(r.s,0,1e6)&&str(r.t,1e5)}).map(function(r){
        var q={s:r.s,t:r.t};if(/^[ygp]$/.test(r.h))q.h=r.h;if(/^[rbg]$/.test(r.u))q.u=r.u;return q}).filter(function(r){return r.h||r.u});
      if(a.length)o.m[k]=a.sort(function(x,y){return x.s-y.s});
    });
    (Array.isArray(d.ink)?d.ink:[]).forEach(function(s){
      if(s&&str(s.k,60)&&num(s.x,-1e3,1e3)&&num(s.y,-1e3,1e3)&&/^[krb]$/.test(s.c)&&num(s.w,0,5)&&Array.isArray(s.p)&&s.p.length&&
        s.p.every(function(p){return Array.isArray(p)&&p.length===2&&num(p[0],-1e4,1e4)&&num(p[1],-1e4,1e4)}))o.ink.push({k:s.k,x:s.x,y:s.y,c:s.c,w:s.w,p:s.p});
    });
    (Array.isArray(d.n)?d.n:[]).forEach(function(q){
      if(q&&str(q.k,60)&&num(q.s,0,1e6)&&str(q.t,1e5)&&str(q.x,1e5)&&str(q.i,40))o.n.push({i:q.i,k:q.k,s:q.s,t:q.t,x:q.x,d:num(q.d,0,1e14)?q.d:0});
    });
    return o;
  }
  function empty(d){return !d.ink.length&&!d.n.length&&!Object.keys(d.m).length}
  /* a를 우선하고, b에만 있는 것을 더한다 */
  function merge(a,b){
    var o={m:{},ink:a.ink.slice(),n:a.n.slice()};
    Object.keys(a.m).forEach(function(k){o.m[k]=a.m[k]});
    Object.keys(b.m).forEach(function(k){
      if(!o.m[k]){o.m[k]=b.m[k];return}
      var c=[];
      o.m[k].forEach(function(r){for(var i=0;i<r.t.length;i++)c[r.s+i]={t:r.t[i],h:r.h,u:r.u}});
      b.m[k].forEach(function(r){
        for(var i=0;i<r.t.length;i++)if(c[r.s+i]&&c[r.s+i].t!==r.t[i])return; /* 원문이 서로 다르면 건너뛴다 */
        for(i=0;i<r.t.length;i++){var x=c[r.s+i]||(c[r.s+i]={t:r.t[i]});x.h=x.h||r.h;x.u=x.u||r.u}
      });
      var out=[],l=null;
      for(var i=0;i<c.length;i++){var x=c[i];if(!x){l=null;continue}
        if(l&&l.h===x.h&&l.u===x.u)l.t+=x.t;else out.push(l={s:i,t:x.t,h:x.h,u:x.u})}
      o.m[k]=out;
    });
    var ink={};o.ink.forEach(function(s){ink[JSON.stringify(s)]=1});
    b.ink.forEach(function(s){if(!ink[JSON.stringify(s)])o.ink.push(s)});
    b.n.forEach(function(q){
      var same=o.n.filter(function(z){return z.i===q.i})[0];
      if(!same)o.n.push(q);else if(q.d>same.d)o.n[o.n.indexOf(same)]=q; /* 같은 메모는 나중에 고친 쪽 */
    });
    return o;
  }

  /* 세 방향 합치기: base는 두 기기가 마지막으로 같았던 서버 기록이다.
     한쪽만 바꾼 것은 그 쪽을 따르고(지운 것도 지운 대로), 양쪽이 같은 곳을 바꿨으면 이 기기(a)를 따른다 */
  function merge3(a,s,b){
    b=b||clean(null);
    var o={m:{},ink:[],n:[]};
    function grid(list){var c=[];(list||[]).forEach(function(r){for(var i=0;i<r.t.length;i++)c[r.s+i]={t:r.t[i],h:r.h,u:r.u}});return c}
    var keys={};[a,s,b].forEach(function(d){Object.keys(d.m).forEach(function(k){keys[k]=1})});
    Object.keys(keys).forEach(function(k){
      var A=grid(a.m[k]),S=grid(s.m[k]),B=grid(b.m[k]),n=Math.max(A.length,S.length,B.length),out=[],l=null;
      function pick(f,i){var x=A[i]&&A[i][f],y=S[i]&&S[i][f],z=B[i]&&B[i][f];return x===z?y:x}
      for(var i=0;i<n;i++){
        var t=(A[i]||S[i]||B[i]||{}).t;
        if(A[i]&&S[i]&&A[i].t!==S[i].t){t=A[i].t} /* 원문이 다르면 이 기기 것 */
        var h=pick('h',i),u=pick('u',i);
        if(t==null||(!h&&!u)){l=null;continue}
        if(l&&l.h===h&&l.u===u)l.t+=t;else out.push(l={s:i,t:t,h:h,u:u});
      }
      out.forEach(function(r){if(!r.h)delete r.h;if(!r.u)delete r.u});
      if(out.length)o.m[k]=out;
    });
    function sig(x){return JSON.stringify(x)}
    var inA={},inB={},inS={};a.ink.forEach(function(x){inA[sig(x)]=1});b.ink.forEach(function(x){inB[sig(x)]=1});s.ink.forEach(function(x){inS[sig(x)]=1});
    s.ink.forEach(function(x){var g=sig(x);if(inA[g]||!inB[g])o.ink.push(x)}); /* 이 기기에서 지운 획은 빼고 */
    a.ink.forEach(function(x){var g=sig(x);if(!inS[g]&&!inB[g])o.ink.push(x)}); /* 이 기기에서 새로 쓴 획은 더하고 */
    var ids={};[a,s,b].forEach(function(d){d.n.forEach(function(q){ids[q.i]=1})});
    function byId(d,i){return d.n.filter(function(q){return q.i===i})[0]}
    Object.keys(ids).forEach(function(i){
      var x=byId(a,i),y=byId(s,i),z=byId(b,i),r;
      if(!z)r=x&&y?(y.d>x.d?y:x):(x||y);
      else if(!x)r=y&&y.d!==z.d?y:null;      /* 이 기기에서 지웠고 저쪽은 그대로면 지운다 */
      else if(!y)r=x.d!==z.d?x:null;         /* 저쪽에서 지웠고 이 기기는 그대로면 지운다 */
      else r=y.d>x.d?y:x;
      if(r)o.n.push(r);
    });
    return o;
  }

  /* ---- 이 기기의 기록 ---- */
  function get(k){try{return localStorage.getItem(k)}catch(e){return null}}
  function code(){var c=get(CK)||'';return valid(c)?c:''}
  function valid(c){return new RegExp('^['+ABC+']{20}$').test(c)}
  function meta(){try{var m=JSON.parse(get(MK));if(m&&m.p&&typeof m.p==='object')return m}catch(e){}return {since:0,p:{}}}
  function keep(m){try{localStorage.setItem(MK,JSON.stringify(m))}catch(e){}}
  function local(k){try{return clean(JSON.parse(get(k)))}catch(e){return clean(null)}}
  function write(k,d){try{if(empty(d))localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(d));return true}catch(e){return false}}
  function base(k){try{return clean(JSON.parse(get('wf27-sync-base:'+k)))}catch(e){return null}}
  function setBase(k,d){try{if(d)localStorage.setItem('wf27-sync-base:'+k,JSON.stringify(d));else localStorage.removeItem('wf27-sync-base:'+k)}catch(e){}}
  function dropBases(){try{for(var i=localStorage.length-1;i>=0;i--){var k=localStorage.key(i);if(k.indexOf('wf27-sync-base:')===0)localStorage.removeItem(k)}}catch(e){}}
  function pages(){var out=[];try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(RE.test(k))out.push(k)}}catch(e){}return out}
  function tell(keys){
    status.last=Date.now();status.state='on';status.err='';
    try{dispatchEvent(new CustomEvent('wfsync',{detail:{keys:keys||[],status:status}}))}catch(e){}
  }

  /* ---- 서버와 주고받기 ---- */
  function rpc(fn,body){
    return fetch(API+fn,{method:'POST',cache:'no-store',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)})
      .then(function(r){if(!r.ok)throw new Error('서버 응답 '+r.status);return r.json()});
  }
  /* 받아 오기: 이 기기에서 고치지 않은 페이지는 서버 것으로 바꾸고, 양쪽에서 고친 페이지는 합친다 */
  function pull(c){
    var m=meta();
    return rpc('wf_pull',{p_code:c,p_since:m.since||0}).then(function(rows){
      if(code()!==c)return [];
      var changed=[];m=meta();
      (Array.isArray(rows)?rows:[]).forEach(function(r){
        if(!r||!RE.test(r.page)||typeof r.rev!=='number')return;
        var p=m.p[r.page],srv=clean(r.data);
        if(p&&p.r===r.rev){}
        else if(p&&p.d){write(r.page,merge3(local(r.page),srv,base(r.page)));setBase(r.page,srv);p.r=r.rev;changed.push(r.page)}
        else{write(r.page,srv);setBase(r.page,srv);m.p[r.page]={r:r.rev};changed.push(r.page)}
        if(r.rev>(m.since||0))m.since=r.rev;
      });
      keep(m);return changed;
    });
  }
  /* 보내기: 서버가 그 사이 바뀌었으면 합친 뒤 다시 보낸다 */
  function push(c){
    var m=meta(),todo=Object.keys(m.p).filter(function(k){return m.p[k].d&&RE.test(k)}),changed=[];
    function next(i,tries){
      if(i>=todo.length||code()!==c)return Promise.resolve(changed);
      var k=todo[i],mark=meta().p[k];if(!mark||!mark.d)return next(i+1,0);
      var stamp=mark.d,sent=local(k);
      return rpc('wf_push',{p_code:c,p_page:k,p_data:sent,p_base:mark.r||0}).then(function(res){
        var mm=meta(),p=mm.p[k]||(mm.p[k]={});
        if(res&&res.ok){p.r=res.rev;setBase(k,sent);if(p.d===stamp)delete p.d;keep(mm);return next(i+1,0)}
        if(res&&typeof res.rev==='number'&&tries<3){
          var srv=clean(res.data);write(k,merge3(local(k),srv,base(k)));setBase(k,srv);p.r=res.rev;keep(mm);changed.push(k);return next(i,tries+1);
        }
        throw new Error('맞추지 못한 페이지가 있습니다.');
      });
    }
    return next(0,0);
  }
  function run(){
    var c=code();if(!c){status.state='off';return Promise.resolve()}
    if(busy){again=true;return Promise.resolve()}
    if(navigator.onLine===false){status.state='wait';return Promise.resolve()}
    busy=true;status.state='busy';
    var got=[];
    return pull(c).then(function(a){got=got.concat(a);return push(c)}).then(function(a){
      got=got.concat(a);tell(got.filter(function(k,i){return got.indexOf(k)===i}));
    }).catch(function(e){
      status.state='err';status.err=e&&e.message||'연결하지 못했습니다.';
      try{dispatchEvent(new CustomEvent('wfsync',{detail:{keys:got,status:status}}))}catch(x){}
    }).then(function(){busy=false;if(again){again=false;soon(300)}});
  }
  function soon(ms){clearTimeout(timer);timer=setTimeout(run,ms==null?1200:ms)}

  /* marks.js가 저장할 때마다 부른다 */
  function changed(k){
    if(!code()||!RE.test(k))return;
    var m=meta();(m.p[k]=m.p[k]||{r:0}).d=Date.now();keep(m);soon();
  }
  function connect(c){
    c=norm(c);if(!valid(c))return false;
    if(code()===c)return true;
    try{localStorage.setItem(CK,c)}catch(e){return false}
    /* 이 기기에 이미 있는 표시는 모두 보낼 것으로 표시해 서버 것과 합친다 */
    dropBases();var m={since:0,p:{}};pages().forEach(function(k){m.p[k]={r:0,d:Date.now()}});keep(m);
    status.state='busy';return run().then(function(){return true});
  }
  function disconnect(){try{localStorage.removeItem(CK);localStorage.removeItem(MK)}catch(e){}dropBases();status.state='off';tell([])}
  function create(){
    var a=new Uint32Array(20),s='';crypto.getRandomValues(a);
    for(var i=0;i<20;i++)s+=ABC[a[i]%32];
    return s;
  }
  function norm(c){return String(c||'').toUpperCase().replace(/[^0-9A-Z]/g,'')}
  function pretty(c){return (c||'').replace(/(.{5})(?=.)/g,'$1-')}

  /* 열 때, 다시 볼 때, 인터넷이 돌아올 때, 보고 있는 동안 20초마다 맞춘다 */
  if(code()){status.state='busy';setTimeout(run,0)}
  document.addEventListener('visibilitychange',function(){if(!document.hidden)soon(0)});
  addEventListener('pageshow',function(e){if(e.persisted)soon(0)});
  addEventListener('online',function(){soon(0)});
  setInterval(function(){if(code()&&!document.hidden)run()},20000);

  return {clean:clean,empty:empty,merge:merge,merge3:merge3,changed:changed,connect:connect,disconnect:disconnect,create:create,
    code:code,norm:norm,valid:valid,pretty:pretty,run:run,status:function(){return status}};
})();
