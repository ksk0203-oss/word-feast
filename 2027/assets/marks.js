/* 형광펜 · 밑줄 · 손글씨. 기록은 이 브라우저의 localStorage에만 저장된다.
   글자가 들어 있는 블록마다 data-k(절+종류)가 붙어 있고, 표시는 그 블록 안의 글자 위치로,
   손글씨 획은 가장 가까운 블록 기준 비율(위치)과 em(모양)으로 저장해 글씨 크기·화면 폭이 바뀌어도 따라간다. */
var WFMarks=(function(){
  function $(i){return document.getElementById(i)}
  function say(m){var t=document.createElement('div');t.className='mk-toast';t.textContent=m;document.body.appendChild(t);setTimeout(function(){t.remove()},3200)}
  var KEY,data={m:{},ink:[]},root,pop,pending=null,tapMode=false,inPop=false,mouseDown=false,timer;
  var HL=[['y','노랑'],['g','초록'],['p','분홍']],UL=[['r','빨강'],['b','파랑'],['g','초록']],PEN=[['k','검정'],['r','빨강'],['b','파랑']];
  function blocks(){return [].slice.call(root.querySelectorAll('[data-k]'))}
  function find(k){return blocks().filter(function(b){return b.dataset.k===k})[0]}
  function save(){try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){say('이 브라우저에서는 표시를 저장할 수 없습니다.')}guide()}

  /* ---- 형광펜·밑줄 ---- */
  function chars(b){
    var t=b.textContent,h=new Array(t.length),u=new Array(t.length);
    (data.m[b.dataset.k]||[]).forEach(function(r){
      var s=r.s;
      if(t.substr(s,r.t.length)!==r.t){s=t.indexOf(r.t);if(s<0||t.indexOf(r.t,s+1)>=0)return} /* 원문이 고쳐졌으면 같은 글귀를 찾아간다 */
      for(var i=s;i<s+r.t.length;i++){if(r.h)h[i]=r.h;if(r.u)u[i]=r.u}
    });
    return {t:t,h:h,u:u};
  }
  function runs(c){
    var out=[],i=0;
    while(i<c.t.length){var j=i+1;while(j<c.t.length&&c.h[j]===c.h[i]&&c.u[j]===c.u[i])j++;
      out.push({s:i,t:c.t.slice(i,j),h:c.h[i],u:c.u[i]});i=j}
    return out;
  }
  function paint(b){
    /* 원래 서식(절 번호 sup 등)을 그대로 두고 글자 노드만 감싼다 */
    if(b._src==null)b._src=b.innerHTML;
    b.innerHTML=b._src;
    var rs=runs(chars(b)).filter(function(r){return r.h||r.u});
    if(rs.length){
      var w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT),nodes=[],n,pos=0;
      while(n=w.nextNode())nodes.push(n);
      nodes.forEach(function(n){
        var t=n.data,at=pos,f=document.createDocumentFragment(),i=0;pos+=t.length;
        rs.forEach(function(r){
          var s=Math.max(r.s-at,0),e=Math.min(r.s+r.t.length-at,t.length);if(e<=s)return;
          if(s>i)f.append(t.slice(i,s));
          var m=document.createElement('mark');m.className='mk'+(r.h?' hl-'+r.h:'')+(r.u?' ul-'+r.u:'');
          m.dataset.s=r.s;m.dataset.e=r.s+r.t.length;m.textContent=t.slice(s,e);f.append(m);i=e;
        });
        if(i){if(i<t.length)f.append(t.slice(i));n.replaceWith(f)}
      });
    }
    data.ink.forEach(function(s){if(s.k===b.dataset.k)b.appendChild(inkEl(s))});
  }
  function selected(){
    var sel=getSelection();if(!sel.rangeCount||sel.isCollapsed)return null;
    var r=sel.getRangeAt(0),out=[];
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
  function apply(f,v){
    if(!pending)return;
    if(v&&every(f,v))v=undefined; /* 같은 색을 다시 누르면 해제 */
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
    pop.querySelectorAll('[data-f]').forEach(function(b){b.classList.toggle('on',b.dataset.f!=='all'&&every(b.dataset.f,b.dataset.v))});
    pop.classList.add('show');document.body.classList.add('marking');
    var w=pop.offsetWidth,h=pop.offsetHeight,W=document.documentElement.clientWidth;
    /* 터치 기기는 휴대폰 자체 복사 메뉴와 겹치지 않게 화면 아래에 둔다 */
    if(matchMedia('(pointer:coarse)').matches){pop.style.left=(W-w)/2+'px';pop.style.top='auto';pop.style.bottom='calc(18px + env(safe-area-inset-bottom))';return}
    var bar=document.querySelector('.bar,.reading-toolbar'),min=(bar?bar.getBoundingClientRect().bottom:0)+8;
    var top=rect.top-h-10;if(top<min)top=Math.min(rect.bottom+10,innerHeight-h-10);
    pop.style.bottom='auto';pop.style.top=Math.max(min,top)+'px';
    pop.style.left=Math.max(8,Math.min(W-w-8,rect.left+rect.width/2-w/2))+'px';
  }
  function hide(){pending=null;tapMode=false;pop.classList.remove('show');document.body.classList.remove('marking')}
  function check(){
    if(mouseDown||inPop||inkOn)return;
    var s=selected();
    if(s){pending=s;show(getSelection().getRangeAt(0).getBoundingClientRect())}else if(!tapMode&&pending)hide();
  }
  function later(){clearTimeout(timer);timer=setTimeout(check,180)}

  /* ---- 손글씨 ---- */
  var inkOn=false,tool='k',wide=2.4,hist=[],layer,dock,live,cur=null,touches={},penSeen=false,erased=false;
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
  function snap(){hist.push(data.ink.slice());if(hist.length>60)hist.shift()}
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
  function drop(){cur=null;live.setAttribute('d','')}
  function setTool(t){tool=t;layer.classList.toggle('erase',t==='x');dock.querySelectorAll('[data-t]').forEach(function(b){b.classList.toggle('on',b.dataset.t===t)})}
  function setInk(on){inkOn=on;hide();getSelection().removeAllRanges();drop();touches={};hist=[];
    layer.classList.toggle('show',on);dock.classList.toggle('show',on);document.body.classList.toggle('inking',on)}
  function buildInk(){
    layer=document.createElement('div');layer.className='ink-layer';layer.innerHTML='<svg aria-hidden="true"><path></path></svg>';live=layer.querySelector('path');
    dock=document.createElement('div');dock.className='ink-dock';dock.setAttribute('role','toolbar');dock.setAttribute('aria-label','손글씨 도구');
    dock.innerHTML=PEN.map(function(c){return '<button data-t="'+c[0]+'" aria-label="'+c[1]+' 펜" title="'+c[1]+' 펜"><i style="background:'+({k:'#1B1A2E',r:'#E5383B',b:'#2563EB'})[c[0]]+';border:2px solid #fff"></i></button>'}).join('')+
      '<hr><button class="txt" data-t="x">지우개</button><button class="txt" data-a="undo">되돌리기</button><button class="txt done" data-a="done">완료</button>';
    var btn=document.createElement('button');btn.className='ink-btn';btn.textContent='✍️ 손글씨';btn.onclick=function(){setInk(true)};
    document.body.append(layer,dock,btn);
    dock.onclick=function(e){var b=e.target.closest('button');if(!b)return;
      if(b.dataset.t)setTool(b.dataset.t);
      else if(b.dataset.a==='done')setInk(false);
      else if(hist.length){data.ink=hist.pop();paintInk();save()}
    };
    setTool('k');
    function ids(){return Object.keys(touches)}
    layer.addEventListener('pointerdown',function(e){
      if(e.button>0)return;e.preventDefault();
      try{layer.setPointerCapture(e.pointerId)}catch(x){}
      if(e.pointerType==='pen')penSeen=true;
      if(e.pointerType==='touch'){
        if(cur&&cur.type==='pen')return; /* 펜으로 쓰는 중에 닿은 손바닥은 무시 */
        touches[e.pointerId]=e.clientY;
        if(penSeen||ids().length>1){drop();return} /* 두 손가락(또는 펜 사용 중 손가락)은 화면 이동 */
      }
      erased=false;cur={id:e.pointerId,type:e.pointerType,p:[[e.clientX,e.clientY]]};
      if(tool==='x')eraseAt(e.clientX,e.clientY);else{live.style.stroke='var(--pen-'+tool+')';live.setAttribute('stroke-width',wide);live.setAttribute('d',pathD(cur.p))}
    });
    layer.addEventListener('pointermove',function(e){
      if(cur&&cur.id===e.pointerId){
        var list=e.getCoalescedEvents?e.getCoalescedEvents():[];if(!list.length)list=[e];
        list.forEach(function(v){var l=cur.p[cur.p.length-1];if(Math.hypot(v.clientX-l[0],v.clientY-l[1])<1.5)return;cur.p.push([v.clientX,v.clientY]);
          if(tool==='x')for(var n=Math.ceil(Math.hypot(v.clientX-l[0],v.clientY-l[1])/8),i=1;i<=n;i++)eraseAt(l[0]+(v.clientX-l[0])*i/n,l[1]+(v.clientY-l[1])*i/n)}); /* 빨리 문질러도 건너뛰지 않게 */
        if(tool!=='x')live.setAttribute('d',pathD(cur.p));
      }else if(e.pointerId in touches){
        var dy=touches[e.pointerId]-e.clientY;touches[e.pointerId]=e.clientY;
        scrollBy({top:dy/ids().length,behavior:'instant'});
      }
    });
    function end(e){
      if(cur&&cur.id===e.pointerId){var c=cur;drop();if(tool==='x'){if(erased)save()}else if(e.type==='pointerup')commit(c.p)}
      delete touches[e.pointerId];
    }
    layer.addEventListener('pointerup',end);layer.addEventListener('pointercancel',end);
    /* 손글씨 중에는 app.js의 두 손가락 글씨 크기 조절이 끼어들지 않게 한다 */
    ['touchstart','touchmove','gesturestart','gesturechange','gestureend'].forEach(function(n){layer.addEventListener(n,function(e){e.stopPropagation();e.preventDefault()},{passive:false})});
    addEventListener('keydown',function(e){if(e.key==='Escape'){if(inkOn)setInk(false);else hide()}});
  }

  function guide(){var b=$('mkClear');if(b)b.style.visibility=data.ink.length||Object.keys(data.m).length?'':'hidden'}
  /* key: 저장 이름(연도·종류·글 id), scope: 본문을 감싼 요소,
     tag: data-k가 아직 없는 페이지에서 표시할 블록에 이름을 붙이는 함수 (선택) */
  function init(key,scope,tag){
    KEY=key;root=scope;if(tag)tag(root);
    if(!blocks().length)return;
    try{var d=JSON.parse(localStorage.getItem(KEY));if(d)data={m:d.m||{},ink:d.ink||[]}}catch(e){}
    var g=document.createElement('div');g.className='mk-guide';
    g.innerHTML='<span>글자를 드래그하거나 길게 눌러 선택하면 형광펜·밑줄을 칠 수 있습니다.</span><button id="mkClear">표시 모두 지우기</button>';
    root.insertBefore(g,root.firstChild);
    $('mkClear').onclick=function(){if(!confirm('이 페이지의 형광펜·밑줄·손글씨를 모두 지울까요? 되돌릴 수 없습니다.'))return;data={m:{},ink:[]};hist=[];blocks().forEach(paint);save()};
    pop=document.createElement('div');pop.className='mk-pop';pop.setAttribute('role','toolbar');pop.setAttribute('aria-label','형광펜과 밑줄');
    pop.innerHTML=HL.map(function(c){return '<button data-f="h" data-v="'+c[0]+'" aria-label="'+c[1]+' 형광펜" title="'+c[1]+' 형광펜"><i style="background:'+({y:'#FFE45C',g:'#A9E8A4',p:'#FFB5D3'})[c[0]]+'"></i></button>'}).join('')+'<hr>'+
      UL.map(function(c){return '<button data-f="u" data-v="'+c[0]+'" aria-label="'+c[1]+' 밑줄" title="'+c[1]+' 밑줄"><i class="u" style="border-color:'+({r:'#FF6B6D',b:'#6EA3FF',g:'#4CCB86'})[c[0]]+'">가</i></button>'}).join('')+
      '<hr><button class="txt" data-f="all">지우기</button>';
    document.body.appendChild(pop);
    pop.addEventListener('pointerdown',function(){inPop=true;setTimeout(function(){inPop=false},700)});
    pop.addEventListener('mousedown',function(e){e.preventDefault()});
    pop.onclick=function(e){var b=e.target.closest('button');if(b)apply(b.dataset.f,b.dataset.v)};
    document.addEventListener('pointerdown',function(e){if(e.pointerType==='mouse')mouseDown=true;if(tapMode&&!pop.contains(e.target))hide()});
    ['pointerup','pointercancel'].forEach(function(n){document.addEventListener(n,function(){mouseDown=false;later()})});
    document.addEventListener('selectionchange',later);
    root.addEventListener('click',function(e){
      var m=e.target.closest('mark.mk');if(!m||inkOn||!getSelection().isCollapsed)return;
      pending=[{k:m.closest('[data-k]').dataset.k,s:+m.dataset.s,e:+m.dataset.e}];show(m.getBoundingClientRect(),true);
    });
    buildInk();blocks().forEach(paint);guide();
  }
  /* 카드(선택자)마다 그 안의 블록(선택자)에 '카드:순서' 이름을 붙인다 */
  function tagCards(sets){return function(root){sets.forEach(function(s){
    root.querySelectorAll(s[1]).forEach(function(c,i){c.querySelectorAll(s[2]).forEach(function(b,n){b.dataset.k=s[0]+i+':'+n})})})}}
  return {init:init,tagCards:tagCards};
})();
