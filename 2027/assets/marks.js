/* 형광펜 · 밑줄 · 손글씨. 기록은 이 브라우저의 localStorage에만 저장된다.
   글자가 들어 있는 블록마다 data-k(절+종류)가 붙어 있고, 표시는 그 블록 안의 글자 위치로,
   손글씨 획은 가장 가까운 블록 기준 비율(위치)과 em(모양)으로 저장해 글씨 크기·화면 폭이 바뀌어도 따라간다. */
var WFMarks=(function(){
  /* 휴대폰에 예전 페이지가 남아 있으면 새 버전으로 한 번만 바꿔 연다 (표시는 저장돼 있어 그대로 남는다) */
  var me=document.currentScript,VER=((me&&me.src.match(/[?&]v=(\w+)/))||[])[1]||'';
  function fresh(){
    if(!VER||inkOn)return;
    fetch(location.pathname+'?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.ok?r.text():''}).then(function(h){
      var v=(h.match(/marks\.js\?v=(\w+)/)||[])[1];
      if(!v||v<=VER||inkOn||sessionStorage.getItem('wf27-ver')===v)return;
      sessionStorage.setItem('wf27-ver',v);
      var u=new URL(location.href);u.searchParams.set('b',v);location.replace(u.href);
    }).catch(function(){});
  }
  fresh();
  addEventListener('pageshow',function(e){if(e.persisted)fresh()});
  document.addEventListener('visibilitychange',function(){if(!document.hidden)fresh()});
  function $(i){return document.getElementById(i)}
  function say(m){document.querySelectorAll('.mk-toast').forEach(function(x){x.remove()});var t=document.createElement('div');t.className='mk-toast';t.textContent=m;document.body.appendChild(t);setTimeout(function(){t.remove()},3200)}
  var KEY,data={m:{},ink:[],n:[]},root,pop,pending=null,tapMode=false,inPop=false,mouseDown=false,timer;
  var HL=[['y','노랑'],['g','초록'],['p','분홍']],UL=[['r','빨강'],['b','파랑'],['g','초록']],PEN=[['k','검정'],['r','빨강'],['b','파랑']];
  var HEX={h:{y:'#FFE45C',g:'#A9E8A4',p:'#FFB5D3'},u:{r:'#FF6B6D',b:'#6EA3FF',g:'#4CCB86'},p:{k:'#000',r:'#E5383B',b:'#2563EB'}};
  function blocks(){return [].slice.call(root.querySelectorAll('[data-k]'))}
  function find(k){return blocks().filter(function(b){return b.dataset.k===k})[0]}
  function save(){if(navigator.storage&&navigator.storage.persist&&!save.asked){save.asked=1;navigator.storage.persist().catch(function(){})}
    /* 들어온 표시를 아직 다시 그리지 못한 채 저장하면, 저장된 것과 합쳐서 덮어쓰지 않게 한다 */
    if(stale&&window.WFSync){try{data=WFSync.merge3(WFSync.clean(data),WFSync.clean(JSON.parse(localStorage.getItem(KEY))),loaded)}catch(e){}}
    try{localStorage.setItem(KEY,JSON.stringify(data));if(window.WFSync){loaded=WFSync.clean(data);stale=false;WFSync.changed(KEY)}}catch(e){say('이 브라우저에서는 표시를 저장할 수 없습니다.')}guide()}
  /* 다른 기기의 표시가 들어오면 다시 읽어 그린다. 글을 고르는 중이거나 메모 창이 열려 있으면 끝난 뒤에 한다 */
  var stale=false,loaded=null;
  function reload(){
    if(pending||document.querySelector('.mk-sheet')){stale=true;return}
    stale=false;
    try{var d=JSON.parse(localStorage.getItem(KEY));loaded=window.WFSync?WFSync.clean(d):null;data=d?{m:d.m||{},ink:d.ink||[],n:d.n||[]}:{m:{},ink:[],n:[]}}catch(e){return}
    hist=[];blocks().forEach(paint);guide();
  }
  addEventListener('wfsync',function(e){if(KEY&&root&&e.detail&&e.detail.keys.indexOf(KEY)>=0){reload();if(!stale)say('다른 기기의 표시를 반영했습니다.')}});

  /* ---- 형광펜·밑줄 ---- */
  /* 원문이 고쳐졌으면 같은 글귀를 찾아간다. 없거나 여러 곳이면 표시하지 않는다(기록은 남음) */
  function locate(t,r){
    if(t.substr(r.s,r.t.length)===r.t)return r.s;
    var s=t.indexOf(r.t);return s<0||t.indexOf(r.t,s+1)>=0?-1:s;
  }
  function chars(b){
    var t=b.textContent,h=new Array(t.length),u=new Array(t.length),n=new Array(t.length);
    (data.m[b.dataset.k]||[]).forEach(function(r){
      var s=locate(t,r);if(s<0)return;
      for(var i=s;i<s+r.t.length;i++){if(r.h)h[i]=r.h;if(r.u)u[i]=r.u}
    });
    data.n.forEach(function(q){if(q.k!==b.dataset.k)return;var s=locate(t,q);if(s>=0)for(var i=s;i<s+q.t.length;i++)n[i]=q.i});
    return {t:t,h:h,u:u,n:n};
  }
  function runs(c,notes){
    var out=[],i=0;
    while(i<c.t.length){var j=i+1;while(j<c.t.length&&c.h[j]===c.h[i]&&c.u[j]===c.u[i]&&(!notes||c.n[j]===c.n[i]))j++;
      var o={s:i,t:c.t.slice(i,j),h:c.h[i],u:c.u[i]};if(notes){o.n=c.n[i];o.last=c.n[i]&&c.n[j]!==c.n[i]}out.push(o);i=j}
    return out;
  }
  function paint(b){
    /* 원래 서식(절 번호 sup 등)을 그대로 두고 글자 노드만 감싼다 */
    if(b._src==null)b._src=b.innerHTML;
    b.innerHTML=b._src;
    var rs=runs(chars(b),true).filter(function(r){return r.h||r.u||r.n});
    if(rs.length){
      var w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT),nodes=[],n,pos=0;
      while(n=w.nextNode())nodes.push(n);
      nodes.forEach(function(n){
        var t=n.data,at=pos,f=document.createDocumentFragment(),i=0;pos+=t.length;
        rs.forEach(function(r){
          var s=Math.max(r.s-at,0),e=Math.min(r.s+r.t.length-at,t.length);if(e<=s)return;
          if(s>i)f.append(t.slice(i,s));
          var m=document.createElement('mark');m.className='mk'+(r.h?' hl-'+r.h:'')+(r.u?' ul-'+r.u:'')+(r.n?' nt':'')+(r.last&&r.s+r.t.length-at<=t.length?' nt-end':'');
          m.dataset.s=r.s;m.dataset.e=r.s+r.t.length;m.textContent=t.slice(s,e);f.append(m);i=e;
        });
        if(i){if(i<t.length)f.append(t.slice(i));n.replaceWith(f)}
      });
    }
    data.ink.forEach(function(s){if(s.k===b.dataset.k)b.appendChild(inkEl(s))});
  }
  function selected(r){
    if(!r){var sel=getSelection();if(!sel.rangeCount||sel.isCollapsed)return null;r=sel.getRangeAt(0)}
    var out=[];
    blocks().forEach(function(b){
      if(!r.intersectsNode(b))return;
      var full=document.createRange();full.selectNodeContents(b);
      var a=full.cloneRange(),z=full.cloneRange();
      if(r.compareBoundaryPoints(Range.START_TO_START,full)>0)a.setEnd(r.startContainer,r.startOffset);else a.collapse(true);
      if(r.compareBoundaryPoints(Range.END_TO_END,full)<0)z.setEnd(r.endContainer,r.endOffset);
      var s=a.toString().length,e=z.toString().length,t=b.textContent;
      while(s<e&&/\s/.test(t[s]))s++;while(e>s&&/\s/.test(t[e-1]))e--;
      if(e>s)out.push({k:b.dataset.k,s:s,e:e});
    });
    return out.length?out:null;
  }
  function every(f,v){return pending.every(function(p){var c=chars(find(p.k));for(var i=p.s;i<p.e;i++)if(c[f][i]!==v)return false;return true})}
  function apply(f,v,keepOn){
    if(!pending)return;
    snap();
    if(v&&!keepOn&&every(f,v))v=undefined; /* 같은 색을 다시 누르면 해제 */
    pending.forEach(function(p){
      var b=find(p.k),c=chars(b);
      for(var i=p.s;i<p.e;i++){if(f==='all')c.h[i]=c.u[i]=undefined;else c[f][i]=v}
      var keep=runs(c).filter(function(r){return r.h||r.u});
      if(keep.length)data.m[p.k]=keep;else delete data.m[p.k];
      paint(b);
    });
    save();getSelection().removeAllRanges();hide();
  }
  function show(rect,tap){
    tapMode=!!tap;
    var q=noteAt(pending[0]),pv=pop.querySelector('.mk-peek');pv.textContent=q?q.x:'';pv.style.display=q?'':'none';
    pop.querySelector('.mk-memo').textContent=q?'📝 고치기':'📝 메모';
    pop.querySelectorAll('[data-v]').forEach(function(b){b.classList.toggle('on',every(b.dataset.f,b.dataset.v))});
    pop.classList.add('show');document.body.classList.add('marking');
    var w=pop.offsetWidth,h=pop.offsetHeight,W=document.documentElement.clientWidth;
    /* 터치 기기는 휴대폰 자체 복사 메뉴와 겹치지 않게 화면 아래에 둔다 */
    if(!tap&&matchMedia('(pointer:coarse)').matches){pop.style.left=(W-w)/2+'px';pop.style.top='auto';pop.style.bottom='calc(18px + env(safe-area-inset-bottom))';return}
    var bar=document.querySelector('.bar,.reading-toolbar'),min=(bar?bar.getBoundingClientRect().bottom:0)+8;
    var top=rect.top-h-10;if(top<min)top=Math.min(rect.bottom+10,innerHeight-h-10);
    pop.style.bottom='auto';pop.style.top=Math.max(min,top)+'px';
    pop.style.left=Math.max(8,Math.min(W-w-8,rect.left+rect.width/2-w/2))+'px';
  }
  /* ---- 메모 ---- */
  function noteAt(p){
    var b=p&&find(p.k);if(!b)return null;
    var n=chars(b).n,id;for(var i=p.s;i<p.e&&!id;i++)id=n[i];
    return data.n.filter(function(q){return q.i===id})[0]||null;
  }
  function openMark(m){
    pending=[{k:m.closest('[data-k]').dataset.k,s:+m.dataset.s,e:+m.dataset.e}];show(m.getBoundingClientRect(),true);
  }
  function openNote(){
    var p=pending&&pending[0];if(!p)return;
    var q=noteAt(p),b=find(p.k),t=q?q.t:b.textContent.slice(p.s,p.e);
    getSelection().removeAllRanges();hide();
    var w=document.createElement('div');w.className='mk-sheet';
    w.innerHTML='<div role="dialog" aria-modal="true" aria-label="메모"><p class="q"></p><textarea rows="5" placeholder="메모를 적어 주세요"></textarea><div class="row">'+(q?'<button data-a="del">메모 삭제</button>':'')+'<span></span><button data-a="no">취소</button><button class="ok" data-a="ok">저장</button></div></div>';
    w.querySelector('.q').textContent=t.replace(/\s+/g,' ');
    var a=w.querySelector('textarea');if(q)a.value=q.x;
    w.onclick=function(e){
      var c=e.target.closest('button');if(!c)return;
      var x=a.value.trim(),f=c.dataset.a;
      if(f==='del'&&!confirm('이 메모를 삭제할까요?'))return;
      w.remove();setTimeout(function(){if(stale)reload()},0);
      if(f==='no'||(f==='ok'&&!x&&!q))return;
      snap();
      if(f==='del'||!x)data.n=data.n.filter(function(o){return o!==q});
      else if(q)data.n=data.n.map(function(o){return o===q?{i:q.i,k:q.k,s:q.s,t:q.t,x:x,d:Date.now()}:o});
      else data.n=data.n.concat({i:Date.now().toString(36)+Math.random().toString(36).slice(2,6),k:p.k,s:p.s,t:t,x:x,d:Date.now()});
      paint(b);save();
    };
    document.body.appendChild(w);a.focus();
  }
  function hide(){pending=null;tapMode=false;pop.classList.remove('show');document.body.classList.remove('marking');if(stale)setTimeout(reload,0)}
  function check(){
    if(mouseDown||inPop||inkOn)return;
    var s=selected();
    if(s){pending=s;show(getSelection().getRangeAt(0).getBoundingClientRect())}else if(!tapMode&&pending)hide();
  }
  function later(){clearTimeout(timer);timer=setTimeout(check,180)}

  /* ---- 손글씨 ---- */
  var inkOn=false,tool='h:y',told=false,band,wide=2.4,hist=[],layer,dock,live,cur=null,touches={},penSeen=false,move=true,hm=false,pan=null,vel=0,glide,tap=null,erased=false;
  var NS='http://www.w3.org/2000/svg';
  function pathD(p){
    if(p.length<2)return 'M'+p[0]+'l.001 0';
    var d='M'+p[0].join(' ');
    for(var i=1;i<p.length-1;i++)d+='Q'+p[i].join(' ')+' '+((p[i][0]+p[i+1][0])/2).toFixed(3)+' '+((p[i][1]+p[i+1][1])/2).toFixed(3);
    return d+'L'+p[p.length-1].join(' ');
  }
  function inkEl(s){
    var v=document.createElementNS(NS,'svg'),p=document.createElementNS(NS,'path');
    v.setAttribute('class','ink');v.setAttribute('viewBox','0 0 1 1');v.setAttribute('aria-hidden','true');
    v.style.left=s.x*100+'%';v.style.top=s.y*100+'%';
    p.setAttribute('d',pathD(s.p));p.style.stroke='var(--pen-'+s.c+')';p.setAttribute('stroke-width',s.w);
    v.appendChild(p);return v;
  }
  function paintInk(){root.querySelectorAll('.ink').forEach(function(x){x.remove()});
    data.ink.forEach(function(s){var b=find(s.k);if(b)b.appendChild(inkEl(s))})}
  function em(b){return parseFloat(getComputedStyle(b).fontSize)}
  function commit(pts){
    var xs=pts.map(function(p){return p[0]}),ys=pts.map(function(p){return p[1]});
    var cx=(Math.min.apply(0,xs)+Math.max.apply(0,xs))/2,cy=(Math.min.apply(0,ys)+Math.max.apply(0,ys))/2,best,bd=1/0,br;
    blocks().forEach(function(b){var r=b.getBoundingClientRect(),dx=Math.max(r.left-cx,0,cx-r.right),dy=Math.max(r.top-cy,0,cy-r.bottom),d=dx*dx+dy*dy;if(d<bd){bd=d;best=b;br=r}});
    if(!best)return;
    var f=em(best);
    snap();
    var s={k:best.dataset.k,x:+((cx-br.left)/br.width).toFixed(4),y:+((cy-br.top)/br.height).toFixed(4),c:tool,w:+(wide/f).toFixed(3),
      p:pts.map(function(p){return [+((p[0]-cx)/f).toFixed(3),+((p[1]-cy)/f).toFixed(3)]})};
    data.ink.push(s);best.appendChild(inkEl(s));save();
  }
  function snap(){hist.push({m:JSON.stringify(data.m),ink:data.ink.slice(),n:data.n.slice()});if(hist.length>60)hist.shift()}
  function eraseAt(x,y){
    var keep=data.ink.filter(function(s){
      var b=find(s.k);if(!b)return true;
      var r=b.getBoundingClientRect(),f=em(b),ox=r.left+s.x*r.width,oy=r.top+s.y*r.height;
      return !s.p.some(function(p,i){
        var q=s.p[i+1]||p,ax=ox+p[0]*f,ay=oy+p[1]*f,vx=(q[0]-p[0])*f,vy=(q[1]-p[1])*f,l=vx*vx+vy*vy;
        var t=l?Math.max(0,Math.min(1,((x-ax)*vx+(y-ay)*vy)/l)):0;
        return Math.hypot(x-ax-t*vx,y-ay-t*vy)<12;
      });
    });
    if(keep.length!==data.ink.length){if(!erased){snap();erased=true}data.ink=keep;paintInk()}
  }
  /* 문질러 칠하기: 투명 막 아래의 글자 위치를 찾아 시작점~현재점을 범위로 만든다 */
  function under(fn){layer.style.pointerEvents='none';try{return fn()}finally{layer.style.pointerEvents=''}}
  function caret(x,y){return under(function(){
    if(document.caretRangeFromPoint)return document.caretRangeFromPoint(x,y);
    var p=document.caretPositionFromPoint&&document.caretPositionFromPoint(x,y);if(!p)return null;
    var r=document.createRange();r.setStart(p.offsetNode,p.offset);return r;
  })}
  function sweep(x,y){
    var c=caret(x,y);if(!c||!root.contains(c.startContainer))return;
    if(!cur.from){cur.from=c;return}
    var r=document.createRange(),a=cur.from,back=a.compareBoundaryPoints(Range.START_TO_START,c)>0,s=back?c:a,e=back?a:c;
    r.setStart(s.startContainer,s.startOffset);r.setEnd(e.startContainer,e.startOffset);cur.range=r;
    var u=tool[0]==='u',d='';
    [].forEach.call(r.getClientRects(),function(q){if(q.width<1||q.height>90)return;var t=u?q.bottom-3:q.top;d+='M'+q.left+' '+t+'H'+q.right+'V'+q.bottom+'H'+q.left+'Z'});
    band.style.fill=tool==='m'?'rgba(120,108,240,.38)':'var(--'+(u?'ul-':'hl-')+tool[2]+')';band.setAttribute('d',d);
  }
  function eraseMark(x,y){
    var m=under(function(){var n=document.elementFromPoint(x,y);return n&&n.closest&&n.closest('mark.mk')});
    if(m){pending=[{k:m.closest('[data-k]').dataset.k,s:+m.dataset.s,e:+m.dataset.e}];apply('all')}
  }
  function isText(){return tool==='m'||tool[1]===':'}
  /* 메모 도구로 톡 누른 자리: 이미 표시·메모가 있으면 그곳, 아니면 낱말 하나 */
  function wordAt(x,y){
    var n=under(function(){return document.elementFromPoint(x,y)}),m=n&&n.closest&&n.closest('mark.mk'),b=n&&n.closest&&n.closest('[data-k]');
    if(!b||!root.contains(b))return null;
    if(m)return [{k:b.dataset.k,s:+m.dataset.s,e:+m.dataset.e}];
    var c=caret(x,y);if(!c||!b.contains(c.startContainer))return null;
    var r=document.createRange();r.selectNodeContents(b);r.setEnd(c.startContainer,c.startOffset);
    var t=b.textContent,i=r.toString().length,e=i;
    while(i>0&&!/\s/.test(t[i-1]))i--;while(e<t.length&&!/\s/.test(t[e]))e++;
    return e>i?[{k:b.dataset.k,s:i,e:e}]:null;
  }
  function drop(){cur=null;live.setAttribute('d','');band.setAttribute('d','')}
  /* 손가락: move=true면 화면 이동, false면 쓰기. 펜슬·마우스는 언제나 쓰기.
     펜슬을 한 번이라도 쓴 기기는 기억해 두고 색을 바꿔도 손가락은 계속 이동으로 둔다. */
  var TOUCH=navigator.maxTouchPoints>0,STYLUS='Touch' in window&&'touchType' in Touch.prototype;
  try{penSeen=localStorage.getItem('wf27-pen')==='1';told=localStorage.getItem('wf27-told')==='1'}catch(e){}
  function sawPen(){if(penSeen)return;penSeen=true;try{localStorage.setItem('wf27-pen','1')}catch(e){}setMove(true)}
  /* 사파리는 touchType으로 펜슬을 가려낼 수 있어 손가락 이동을 브라우저 기본 스크롤에 맡긴다 */
  function isNative(){return move&&(STYLUS||!penSeen)}
  function setMove(m){move=m;layer.classList.toggle('native',isNative());sync()}
  function sync(){
    dock.querySelectorAll('[data-t]').forEach(function(b){b.classList.toggle('on',b.dataset.t===tool&&(!TOUCH||!move||penSeen))});
    dock.querySelector('[data-a=move]').classList.toggle('on',TOUCH?move:hm);
  }
  function setHand(v){hm=v;pan=null;if(layer){layer.classList.toggle('hand',v);layer.classList.remove('grab')}if(dock)sync()}
  function coast(){cancelAnimationFrame(glide);(function go(){vel*=.95;if(Math.abs(vel)<.4)return;scrollBy({top:vel,behavior:'instant'});glide=requestAnimationFrame(go)})()}
  function setTool(t){tool=t;layer.classList.toggle('erase',t==='x');layer.classList.toggle('text',isText());sync()}
  function setInk(on){inkOn=on;setHand(false);hide();getSelection().removeAllRanges();drop();touches={};hist=[];
    layer.classList.toggle('show',on);dock.classList.toggle('show',on);document.body.classList.toggle('inking',on);
    if(on)setMove(true);
    if(on&&!told&&TOUCH){told=true;try{localStorage.setItem('wf27-told','1')}catch(e){}say(penSeen?'펜슬로 쓰고, 손가락으로 화면을 움직이세요.':'색을 누르면 쓰기, ✋ 이동을 누르면 화면 움직이기입니다.')}}
  function buildInk(){
    layer=document.createElement('div');layer.className='ink-layer';layer.innerHTML='<svg aria-hidden="true"><path class="band"></path><path></path></svg>';band=layer.querySelector('.band');live=band.nextSibling;
    dock=document.createElement('div');dock.className='ink-dock';dock.setAttribute('role','toolbar');dock.setAttribute('aria-label','형광펜·밑줄·손글씨·메모 도구');
    dock.innerHTML=HL.map(function(c){return '<button data-t="h:'+c[0]+'" aria-label="'+c[1]+' 형광펜" title="'+c[1]+' 형광펜"><i class="h" style="background:'+HEX.h[c[0]]+'">가</i></button>'}).join('')+'<hr>'+
      UL.map(function(c){return '<button data-t="u:'+c[0]+'" aria-label="'+c[1]+' 밑줄" title="'+c[1]+' 밑줄"><i class="u" style="border-color:'+HEX.u[c[0]]+'">가</i></button>'}).join('')+'<hr>'+PEN.map(function(c){return '<button data-t="'+c[0]+'" aria-label="'+c[1]+' 펜" title="'+c[1]+' 펜"><i style="background:'+HEX.p[c[0]]+'">✎</i></button>'}).join('')+
      '<hr class="brk">'+'<button class="txt" data-a="move">✋ 이동</button>'+'<button class="txt" data-t="m">📝 메모</button><button class="txt" data-t="x">지우개</button><button class="txt" data-a="undo">되돌리기</button><button class="txt" data-a="clear">모두 지우기</button><button class="txt done" data-a="done">완료</button>';
    var btn=document.createElement('button');btn.className='ink-btn';btn.textContent='🖍️ 형광펜 · 메모 · 손글씨';btn.onclick=function(){setInk(true)};
    document.body.append(layer,dock,btn);
    dock.onclick=function(e){var b=e.target.closest('button');if(!b)return;
      if(b.dataset.t){
        var was=tool;if(!TOUCH)setHand(false);setTool(b.dataset.t);
        /* 메모는 펜슬을 쓰는 기기에서도 손가락으로 고를 수 있게 한다(위아래로 밀면 그대로 화면 이동) */
        if(tool==='m'){setMove(false);say('메모할 글을 톡 누르거나 옆으로 문지르세요.')}
        else if(!penSeen)setMove(false);else if(was==='m')setMove(true);
      }
      else if(b.dataset.a==='move'){if(TOUCH)setMove(!move);else setHand(!hm)}
      else if(b.dataset.a==='done')setInk(false);
      else if(b.dataset.a==='clear'){if(confirm('이 페이지의 형광펜·밑줄·손글씨·메모를 모두 지울까요?')){snap();data={m:{},ink:[],n:[]};blocks().forEach(paint);save()}}
      else if(hist.length){var h=hist.pop();data={m:JSON.parse(h.m),ink:h.ink,n:h.n};blocks().forEach(paint);save()}
    };
    setTool(tool);
    document.addEventListener('pointerdown',function(e){if(e.pointerType==='pen')sawPen()},true);
    function ids(){return Object.keys(touches)}
    layer.addEventListener('pointerdown',function(e){
      if(e.button>0)return;e.preventDefault();
      try{layer.setPointerCapture(e.pointerId)}catch(x){}
      if(e.pointerType==='mouse'&&hm){pan={id:e.pointerId,x:e.clientX,y:e.clientY};layer.classList.add('grab');return} /* 손바닥: 마우스로 끌어 화면 이동 */
      if(e.pointerType==='touch'){
        if(cur&&cur.type==='pen')return; /* 펜으로 쓰는 중에 닿은 손바닥은 무시 */
        tap=move?{id:e.pointerId,x:e.clientX,y:e.clientY,t:Date.now()}:null;
        if(isNative())return;
        cancelAnimationFrame(glide);vel=0;touches[e.pointerId]=e.clientY;
        if(move||ids().length>1){drop();return} /* 이동 상태의 손가락, 또는 두 손가락은 화면 이동 */
      }
      erased=false;cur={id:e.pointerId,type:e.pointerType,wait:e.pointerType==='touch'&&isText(),p:[[e.clientX,e.clientY]]};
      if(tool==='x'){eraseAt(e.clientX,e.clientY);eraseMark(e.clientX,e.clientY)}else if(isText())sweep(e.clientX,e.clientY);else{live.style.stroke='var(--pen-'+tool+')';live.setAttribute('stroke-width',wide);live.setAttribute('d',pathD(cur.p))}
    });
    layer.addEventListener('pointermove',function(e){
      if(pan&&pan.id===e.pointerId){scrollBy({left:pan.x-e.clientX,top:pan.y-e.clientY,behavior:'instant'});pan.x=e.clientX;pan.y=e.clientY;return}
      if(cur&&cur.id===e.pointerId&&cur.wait){
        /* 손가락으로 칠할 때: 위아래로 밀면 화면 이동, 옆으로 문지르면 칠하기 */
        var dx=Math.abs(e.clientX-cur.p[0][0]),dv=Math.abs(e.clientY-cur.p[0][1]);
        if(Math.hypot(dx,dv)<8)return;
        if(dv>dx)drop();else cur.wait=false;
      }
      if(cur&&cur.id===e.pointerId){
        var list=e.getCoalescedEvents?e.getCoalescedEvents():[];if(!list.length)list=[e];
        list.forEach(function(v){var l=cur.p[cur.p.length-1];if(Math.hypot(v.clientX-l[0],v.clientY-l[1])<1.5)return;cur.p.push([v.clientX,v.clientY]);
          if(tool==='x')for(var n=Math.ceil(Math.hypot(v.clientX-l[0],v.clientY-l[1])/8),i=1;i<=n;i++)eraseAt(l[0]+(v.clientX-l[0])*i/n,l[1]+(v.clientY-l[1])*i/n)}); /* 빨리 문질러도 건너뛰지 않게 */
        if(isText())sweep(e.clientX,e.clientY);
        else if(tool==='x')eraseMark(e.clientX,e.clientY);
        else live.setAttribute('d',pathD(cur.p));
      }else if(e.pointerId in touches){
        var dy=touches[e.pointerId]-e.clientY;touches[e.pointerId]=e.clientY;
        vel=dy/ids().length;scrollBy({top:vel,behavior:'instant'});
      }
    });
    function end(e){
      if(pan&&pan.id===e.pointerId){pan=null;layer.classList.remove('grab');return}
      /* 이동 상태에서 손가락으로 톡 누르면 막 아래의 링크·단추를 눌러 준다 */
      if(tap&&tap.id===e.pointerId){
        var k=tap;tap=null;
        if(e.type==='pointerup'&&Date.now()-k.t<600&&Math.hypot(e.clientX-k.x,e.clientY-k.y)<10){
          var hit=under(function(){var n=document.elementFromPoint(k.x,k.y);return n&&n.closest&&n.closest('a,button,mark.mk')});
          if(hit){delete touches[e.pointerId];if(hit.matches('mark'))openMark(hit);else hit.click();return}
        }
      }
      if(cur&&cur.id===e.pointerId){var c=cur;drop();
        if(tool==='m'){
          if(e.type!=='pointerup'){delete touches[e.pointerId];return}
          var far=Math.hypot(e.clientX-c.p[0][0],e.clientY-c.p[0][1])>=8;
          pending=far&&c.range?selected(c.range):wordAt(c.p[0][0],c.p[0][1]);
          if(pending)openNote();
        }else if(isText()){if(e.type==='pointerup'&&c.range&&(pending=selected(c.range)))apply(tool[0],tool[2],true)}
        else if(tool==='x'){if(erased)save()}else if(e.type==='pointerup'&&(c.type!=='touch'||c.p.length>2))commit(c.p)} /* 손가락이 살짝 닿은 점은 무시 */
      else if(e.pointerId in touches&&ids().length===1)coast();
      delete touches[e.pointerId];
    }
    layer.addEventListener('pointerup',end);layer.addEventListener('pointercancel',end);
    /* 손글씨 중에는 app.js의 두 손가락 글씨 크기 조절이 끼어들지 않게 한다 */
    ['touchstart','touchmove','gesturestart','gesturechange','gestureend'].forEach(function(n){layer.addEventListener(n,function(e){
      var t=e.changedTouches&&e.changedTouches[0],pen=(t&&t.touchType==='stylus')||(cur&&cur.type==='pen');
      if(isNative()&&!pen)return; /* 손가락 이동은 평소 화면처럼 */
      e.stopPropagation();e.preventDefault()},{passive:false})});
    addEventListener('keydown',function(e){if(e.key==='Escape'){if(inkOn)setInk(false);else hide()}});
  }

  function guide(){dock.querySelector('[data-a=clear]').style.visibility=data.ink.length||data.n.length||Object.keys(data.m).length?'':'hidden'}
  /* key: 저장 이름(연도·종류·글 id), scope: 본문을 감싼 요소,
     tag: data-k가 아직 없는 페이지에서 표시할 블록에 이름을 붙이는 함수 (선택) */
  function init(key,scope,tag){
    KEY=key;root=scope;if(tag)tag(root);
    if(!blocks().length)return;
    try{var d=JSON.parse(localStorage.getItem(KEY));if(d)data={m:d.m||{},ink:d.ink||[],n:d.n||[]};if(window.WFSync)loaded=WFSync.clean(d)}catch(e){}
    pop=document.createElement('div');pop.className='mk-pop';pop.setAttribute('role','toolbar');pop.setAttribute('aria-label','형광펜과 밑줄');
    pop.innerHTML='<button class="mk-peek" data-f="note"></button>'+HL.map(function(c){return '<button data-f="h" data-v="'+c[0]+'" aria-label="'+c[1]+' 형광펜" title="'+c[1]+' 형광펜"><i style="background:'+HEX.h[c[0]]+'"></i></button>'}).join('')+'<hr>'+
      UL.map(function(c){return '<button data-f="u" data-v="'+c[0]+'" aria-label="'+c[1]+' 밑줄" title="'+c[1]+' 밑줄"><i class="u" style="border-color:'+HEX.u[c[0]]+'">가</i></button>'}).join('')+
      '<hr><button class="txt" data-f="all">지우기</button><button class="txt mk-memo" data-f="note">📝 메모</button>';
    document.body.appendChild(pop);
    pop.addEventListener('pointerdown',function(){inPop=true;setTimeout(function(){inPop=false},700)});
    pop.addEventListener('mousedown',function(e){e.preventDefault()});
    pop.onclick=function(e){var b=e.target.closest('button');if(!b)return;if(b.dataset.f==='note')openNote();else apply(b.dataset.f,b.dataset.v)};
    document.addEventListener('pointerdown',function(e){if(e.pointerType==='mouse'&&!navigator.maxTouchPoints)mouseDown=true;if(tapMode&&!pop.contains(e.target))hide()});
    ['pointerup','pointercancel'].forEach(function(n){document.addEventListener(n,function(){mouseDown=false;later()})});
    document.addEventListener('selectionchange',later);
    root.addEventListener('click',function(e){
      var m=e.target.closest('mark.mk');if(!m||inkOn||!getSelection().isCollapsed)return;
      openMark(m);
    });
    buildInk();blocks().forEach(paint);guide();
    var pg=root.querySelector('.pager');
    if(pg){var all=document.createElement('a');all.className='mk-all';all.href='../marks.html';all.textContent='📒 내 표시 모아보기';root.insertBefore(all,pg)}
    /* 모아보기에서 넘어온 자리로 이동: go=블록이름@글자위치 */
    var go=new URLSearchParams(location.search).get('go');
    if(go)setTimeout(function(){
      var i=go.lastIndexOf('@'),b=find(go.slice(0,i)),at=+go.slice(i+1);if(!b)return;
      var m=[].filter.call(b.querySelectorAll('mark.mk'),function(x){return +x.dataset.s<=at&&at<+x.dataset.e})[0]||b;
      m.scrollIntoView({block:'center',behavior:'instant'});m.classList.add('mk-flash');setTimeout(function(){m.classList.remove('mk-flash')},2200);
    },400);
  }
  /* 카드(선택자)마다 그 안의 블록(선택자)에 '카드:순서' 이름을 붙인다 */
  function tagCards(sets){return function(root){sets.forEach(function(s){
    root.querySelectorAll(s[1]).forEach(function(c,i){c.querySelectorAll(s[2]).forEach(function(b,n){b.dataset.k=s[0]+i+':'+n})})})}}
  return {init:init,tagCards:tagCards};
})();
