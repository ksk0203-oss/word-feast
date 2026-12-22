/* 내 표시 모아보기 + 백업. 저장 형식은 marks.js와 같다:
   { m:{블록이름:[{s,t,h,u}]}, ink:[{k,x,y,c,w,p}], n:[{i,k,s,t,x,d}] } */
(function(){
  var RE=/^wf27-(sermon-)?marks:([\w-]+)$/,weeks=[],toc=[],sermons=null,filter='all';
  var KIND={gr:'헬라어',sum:'풀이',note:'문법'},KO=['gr','sum','note'];
  var FILTERS=[['all','전체'],['h:y','노랑'],['h:g','초록'],['h:p','분홍'],['u','밑줄'],['n','메모']];

  /* ---- 읽기·검사 ---- */
  function num(v,lo,hi){return typeof v==='number'&&isFinite(v)&&v>=lo&&v<=hi}
  function str(v,max){return typeof v==='string'&&v.length>0&&v.length<=max}
  /* 불러온 파일은 믿지 않고, 아는 모양의 값만 골라 새로 만든다 */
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
  function load(){
    var all={};
    for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(!RE.test(k))continue;
      try{var d=clean(JSON.parse(localStorage.getItem(k)));if(!empty(d))all[k]=d}catch(e){}}
    return all;
  }

  /* ---- 합치기: 이 기기의 표시를 우선하고, 없는 것만 더한다 ---- */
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

  /* ---- 목록 ---- */
  function order(k,greek){
    if(greek){var p=k.split('|'),v=(p[0].match(/\d+/g)||[]).map(Number),i=KO.indexOf(p[1]);return (v[0]||0)*1e6+(v[1]||0)*1e3+(i<0?9:i)}
    var m=/^(scr|s)(\d+):(\d+)$/.exec(k);return m?(m[1]==='scr'?0:1e6)+m[2]*1e4+ +m[3]:1e9;
  }
  function label(k,greek,w){
    if(greek){var p=k.split('|');return p[0]+' · '+(KIND[p[1]]||p[1]||'')}
    if(/^scr/.test(k))return '개역개정';
    var m=/^s(\d+):/.exec(k),e=sermons&&sermons.filter(function(x){return x.id===w.id})[0];
    return m&&e&&e.sections[m[1]]?e.sections[m[1]].title:'해설';
  }
  function tidy(t){return t.replace(/\s+/g,' ').trim()}
  function items(d,greek,w){
    var out=[];
    Object.keys(d.m).forEach(function(k){
      var l=null;
      d.m[k].forEach(function(r){
        if(l&&l.e===r.s&&((r.h&&l.h===r.h)||(r.u&&l.u===r.u))){l.t+=r.t;l.e+=r.t.length;l.h=l.h||r.h;l.u=l.u||r.u}
        else out.push(l={k:k,s:r.s,e:r.s+r.t.length,t:r.t,h:r.h,u:r.u,n:[]});
      });
    });
    d.n.forEach(function(q){
      var e=q.s+q.t.length,hit=out.filter(function(i){return i.k===q.k&&i.s<e&&q.s<i.e})[0];
      if(hit)hit.n.push(q.x);else out.push({k:q.k,s:q.s,e:e,t:q.t,n:[q.x]});
    });
    out=out.filter(function(i){return tidy(i.t)}).sort(function(a,b){return order(a.k,greek)-order(b.k,greek)||a.s-b.s});
    out.forEach(function(i){i.label=(greek?'원어 ':'')+label(i.k,greek,w)});
    return out;
  }
  function pass(i){return filter==='all'||(filter==='u'?i.u:filter==='n'?i.n.length:i.h===filter[2])}
  function build(){
    var all=load(),by={};
    Object.keys(all).forEach(function(key){
      var m=RE.exec(key),greek=!m[1],id=m[2];
      var t=toc.filter(function(x){return (greek?x.greek_id:x.id)===id})[0];
      var g=t?t.id:key,w=by[g]||(by[g]={id:t?t.id:id,date:t?t.date:'9999',title:t?t.name:id,scr:t?t.book+' '+t.passage:'',items:[],ink:[]});
      var href=(greek?'greek':'sermon')+'/detail.html?id='+encodeURIComponent(id);
      var list=items(all[key],greek,w);list.forEach(function(i){i.href=href+'&go='+encodeURIComponent(i.k+'@'+i.s)});
      w.items=greek?w.items.concat(list):list.concat(w.items);
      if(all[key].ink.length)w.ink.push({n:all[key].ink.length,greek:greek,href:href+'&go='+encodeURIComponent(all[key].ink[0].k+'@0')});
    });
    weeks=Object.keys(by).map(function(k){return by[k]}).sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:0});
  }
  function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
  function asText(w){
    return '['+w.title+(w.scr?' · '+w.scr:'')+']\n'+w.items.filter(pass).map(function(i){
      return '- ('+i.label+') '+tidy(i.t)+i.n.map(function(x){return '\n  메모: '+x.replace(/\n/g,'\n  ')}).join('')}).join('\n');
  }
  function copy(t){
    function old(){var a=el('textarea');a.value=t;a.style.cssText='position:fixed;top:0;opacity:0;font-size:16px';document.body.appendChild(a);a.select();
      var ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();toast(ok?'복사했습니다.':'복사하지 못했습니다.')}
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(function(){toast('복사했습니다.')},old);else old();
  }
  function render(){
    var f=$('mlFilter'),box=$('mlList'),shown=0;f.textContent='';box.textContent='';
    if(weeks.length)FILTERS.forEach(function(x){var b=el('button','ml-chip',x[1]);b.setAttribute('aria-pressed',filter===x[0]);b.onclick=function(){filter=x[0];render()};f.append(b)});
    weeks.forEach(function(w){
      var list=w.items.filter(pass),ink=filter==='all'?w.ink:[];if(!list.length&&!ink.length)return;shown++;
      var c=el('article','ml-card');c.append(el('h3','',w.title));
      c.append(el('p','sub',(w.date<'9'?w.date.replace(/-0?/g,'.')+' · ':'')+w.scr));
      list.forEach(function(i){
        var a=el('a','ml-item');a.href=i.href;a.append(el('small','',i.label));
        var t=el('div','t');t.append(el('mark','mk'+(i.h?' hl-'+i.h:'')+(i.u?' ul-'+i.u:''),tidy(i.t)));a.append(t);
        i.n.forEach(function(x){a.append(el('div','memo','📝 '+x))});c.append(a);
      });
      ink.forEach(function(k){var a=el('a','ml-item');a.href=k.href;a.append(el('small','',(k.greek?'원어 강해':'주일 본문')+' 손글씨'),el('div','t','✍️ '+k.n+'획 · 눌러서 보기'));c.append(a)});
      if(list.length){var r=el('div','ml-tools'),b=el('button','ml-btn','이 주일 복사');b.onclick=function(){copy(asText(w))};r.append(b);c.append(r)}
      box.append(c);
    });
    if(!shown)box.append(el('div','ml-card',weeks.length?'이 종류의 표시가 없습니다.':'아직 표시가 없습니다. 본문에서 형광펜이나 메모를 남기면 여기에 모입니다.'));
    else if(shown>1&&weeks.some(function(w){return w.items.some(pass)})){var all=el('button','ml-chip','모두 복사');all.onclick=function(){copy(weeks.filter(function(w){return w.items.some(pass)}).map(asText).join('\n\n'))};f.append(all)}
    var last='';try{last=localStorage.getItem('wf27-backup')||''}catch(e){}
    $('mlLast').textContent=last?'마지막으로 내보낸 날: '+last:'아직 내보낸 적이 없습니다.';
    $('mlOut').disabled=!weeks.length;$('mlOut').style.opacity=weeks.length?'':.45;
    syncThumb();
  }

  /* ---- 내보내기·불러오기 ---- */
  function day(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
  function done(){try{localStorage.setItem('wf27-backup',day())}catch(e){}render()}
  $('mlOut').onclick=function(){
    var name='말씀잔치-내표시-'+day()+'.json',blob=new Blob([JSON.stringify({app:'word-feast-2027-marks',v:1,date:day(),pages:load()})],{type:'application/json'});
    function down(){var a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},60000);done()}
    var file=null;try{file=new File([blob],name,{type:'application/json'})}catch(e){}
    if(file&&navigator.maxTouchPoints&&navigator.canShare&&navigator.canShare({files:[file]}))
      navigator.share({files:[file]}).then(done,function(e){if(e.name!=='AbortError')down()});
    else down();
  };
  $('mlIn').onclick=function(){$('mlFile').value='';$('mlFile').click()};
  $('mlFile').onchange=function(){
    var f=this.files[0];if(!f)return;
    if(f.size>2e7){toast('파일이 너무 큽니다.');return}
    var r=new FileReader();
    r.onerror=function(){toast('파일을 읽지 못했습니다.')};
    r.onload=function(){
      var j;try{j=JSON.parse(r.result)}catch(e){}
      if(!j||j.app!=='word-feast-2027-marks'||!j.pages||typeof j.pages!=='object'){toast('말씀잔치 표시 파일이 아닙니다.');return}
      var mine=load(),before={},n=0;
      try{
        Object.keys(j.pages).forEach(function(k){
          if(!RE.test(k))return;var d=clean(j.pages[k]);if(empty(d))return;
          before[k]=localStorage.getItem(k);localStorage.setItem(k,JSON.stringify(mine[k]?merge(mine[k],d):d));n++;
        });
      }catch(e){ /* 저장 공간이 모자라면 모두 원래대로 */
        Object.keys(before).forEach(function(k){try{before[k]===null?localStorage.removeItem(k):localStorage.setItem(k,before[k])}catch(x){}});
        toast('저장 공간이 모자라 불러오지 못했습니다.');return;
      }
      build();render();toast(n?n+'개 페이지의 표시를 합쳤습니다.':'불러올 표시가 없습니다.');
    };
    r.readAsText(f);
  };

  function get(u){return fetch(u+'?t='+Date.now()).then(function(r){return r.json()})}
  get('data/toc.json').then(function(t){toc=t},function(){}).then(function(){
    build();render();
    if(Object.keys(load()).some(function(k){return /sermon/.test(k)}))return get('data/sermons.json').then(function(s){sermons=s;build();render()});
  }).catch(function(){});
  addEventListener('pageshow',function(e){if(e.persisted){build();render()}});
})();
