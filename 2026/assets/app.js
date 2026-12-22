// ---- 말씀잔치 shared app.js ----
// Used by index.html, sermon/detail.html, greek/detail.html

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// ---- Font size ----
function setFontSize(size, btnEl) {
  document.body.classList.remove('font-sm', 'font-lg');
  if (size === 'sm' || size === 'lg') document.body.classList.add('font-' + size);
  document.querySelectorAll('.fontsize-btn').forEach(function (b) { b.classList.remove('active'); });
  if (btnEl) btnEl.classList.add('active');
  try { localStorage.setItem('wf-font-size', size); } catch (e) {}
}
function restoreFontSize() {
  var saved = null;
  try { saved = localStorage.getItem('wf-font-size'); } catch (e) {}
  if (saved && saved !== 'md') {
    document.body.classList.add('font-' + saved);
    document.querySelectorAll('.fontsize-btn').forEach(function (b) { b.classList.remove('active'); });
    var el = document.querySelector('.fontsize-btn[data-size="' + saved + '"]');
    if (el) el.classList.add('active');
  }
}

/* ==== 음성 낭독 엔진 (2026·2027 공용, 두 app.js에 같은 내용으로 들어 있음) ====
   - 안드로이드에서는 speechSynthesis.pause()가 cancel()처럼 재생을 끝내므로 pause/resume을 쓰지 않는다.
   - 첫 문장은 누른 순간 바로 speak() 한다. (아이폰·안드로이드는 누른 동작 안에서 불러야 소리가 난다)
   - 문장 단위로 하나씩 재생하고, 재생마다 번호(run)를 매겨 이전 재생의 늦은 콜백을 무시한다.
   - 고른 음성이 실패하면 다음 음성, 마지막에는 기기 기본 음성으로 넘어간다. */
var WFSpeech=(function(){
  var S=window.speechSynthesis,U=window.SpeechSynthesisUtterance;
  var UA=navigator.userAgent||'',ANDROID=/Android/i.test(UA);
  var q=[],i=0,rate=1,on=false,run=0,cur=null,timer=null,fails=0,bad={},opt={},cutAt=0;
  /* PC 크롬의 'Google 한국의'는 지정한 값보다 훨씬 빨리 읽어 소리가 뭉개진다(실측: 1.25→1.42배, 1.5→1.97배).
     실제로 1.25배·1.5배가 되는 값으로 바꿔 넣는다. 다른 음성은 그대로 둔다. */
  function realRate(v){return v&&v.localService===false&&/^google/i.test(v.name||'')?1+(rate-1)*.6:rate}
  function key(v){return (v.voiceURI||'')+'|'+v.name}
  function score(v){
    var n=(v.name||'')+' '+(v.voiceURI||''),s=0;
    if(/natural|neural/i.test(n))s=100;
    else if(/premium|프리미엄/i.test(n))s=95;
    else if(/enhanced|향상|고품질|siri/i.test(n))s=90;
    else if(/google/i.test(n))s=80;
    else if(/yuna|유나|sora|소라|sun-?hi|in-?joon|seoyeon/i.test(n))s=60;
    else if(/heami/i.test(n))s=40;
    if(/eloquence|espeak/i.test(n))s-=50;
    if(v.localService===false)s+=5;
    if(v['default'])s+=1;
    return s;
  }
  function best(){
    var vs=[];try{vs=S.getVoices()||[]}catch(e){}
    var ko=[];for(var k=0;k<vs.length;k++)if(/^ko/i.test(vs[k].lang||'')&&!bad[key(vs[k])])ko.push(vs[k]);
    ko.sort(function(a,b){return score(b)-score(a)});
    return ko[0]||null;
  }
  /* 문장 나누기. 14:13, 1.5 같은 숫자는 자르지 않고, 너무 긴 문장은 쉼표·띄어쓰기에서 나눈다. */
  function split(texts){
    var out=[];
    texts.join('\n').split(/\n+/).forEach(function(p){
      p=p.replace(/\s+/g,' ').trim();if(!p)return;
      (p.match(/.+?(?:[.!?。…]+["'”’」』)\]]*(?=\s|$)|$)/g)||[]).forEach(function(s){
        s=s.trim();
        while(s.length>160){
          var c=s.lastIndexOf(', ',160);if(c<60)c=s.lastIndexOf(' ',160);if(c<60)c=159;
          out.push(s.slice(0,c+1).trim());s=s.slice(c+1).trim();
        }
        if(/[0-9A-Za-z가-힣\u0370-\u03ff\u1f00-\u1fff]/.test(s))out.push(s);
      });
    });
    return out;
  }
  function ui(){if(opt.onstate)opt.onstate(on)}
  function quiet(){clearInterval(timer);clearTimeout(timer);timer=null;cur=null}
  function cut(){try{if(S){S.cancel();cutAt=Date.now()}}catch(e){}}
  function stop(){run++;on=false;quiet();cut();ui()}
  function fail(why){stop();help(why)}
  function speak(){
    var my=++run,settled=false,started=false,v=best(),t0=Date.now(),idle=0;
    var u=new U(q[i]);u.lang='ko-KR';u.rate=realRate(v);u.volume=1;if(v)u.voice=v;
    cur=u; /* 재생 중 메모리에서 지워지면 onend가 오지 않는 브라우저가 있어 붙잡아 둔다 */
    function live(){return on&&my===run&&!settled}
    function next(){
      if(!live())return;settled=true;clearInterval(timer);
      fails=0;i++;
      if(i>=q.length){stop();return}
      speak();
    }
    function retry(why){
      if(!live())return;settled=true;clearInterval(timer);
      if(why==='not-allowed'){fail('tap');return}
      fails++;
      /* 끼어들기·누락은 같은 음성으로 다시, 그 밖의 오류는 다음 음성으로 */
      if(v&&(fails>1||!/^(interrupted|canceled|dropped)$/.test(why||'')))bad[key(v)]=1;
      if(fails>5){fail('voice');return}
      restart();
    }
    u.onstart=function(){if(live()){started=true;t0=Date.now()}};
    u.onend=next;
    u.onerror=function(e){retry(e&&e.error)};
    try{if(S.paused)S.resume();S.speak(u)}catch(e){retry('exception');return}
    /* 1초마다 살펴 신호가 빠져 멈춘 경우를 풀어 준다 */
    timer=setInterval(function(){
      if(!live())return;
      var t=Date.now()-t0;idle=(S.speaking||S.pending)?0:idle+1;
      if(!started){
        if(idle>=2&&t>2000)retry('dropped');            /* 요청이 무시됨 */
        else if(t>6000){
          if(v&&v.localService===false)retry('timeout'); /* 온라인 음성이 응답하지 않음 */
          else{started=true;t0=Date.now()}               /* 시작 신호를 보내지 않는 기기 */
        }
      }else if(idle>=2&&t>q[i].length*60/rate)next();    /* 끝 신호가 빠짐 */
      else if(t>8000+q[i].length*500/rate)retry('timeout');
    },1000);
  }
  /* 재생 중인 것을 끊고 현재 문장부터 다시. 안드로이드는 cancel 직후 speak가 무시될 수 있어 잠깐 기다린다. */
  function restart(){
    var my=++run;quiet();
    cut();
    timer=setTimeout(function(){if(on&&my===run)speak()},ANDROID?250:80);
  }
  function start(texts){
    if(!S||!U){help('none');return}
    q=split(texts);if(!q.length)return;
    i=0;fails=0;bad={};on=true;ui();
    if(S.speaking||S.pending||Date.now()-cutAt<300)restart();else speak();
  }
  function setRate(r){rate=r;if(on)restart()}
  /* 소리가 나지 않을 때의 안내 상자 */
  function help(why){
    var old=document.getElementById('wfSpeechHelp');if(old)old.remove();
    var inapp=/KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\/|; wv\)/i.test(UA),msg,open=false;
    if(why==='none'){
      msg=ANDROID||inapp?'지금 열린 앱 안의 화면에서는 음성 듣기가 지원되지 않습니다. 크롬에서 열어 주세요.':'이 브라우저는 음성 듣기를 지원하지 않습니다. 크롬, 엣지, 사파리에서 열어 주세요.';open=ANDROID;
    }else if(why==='tap')msg='브라우저가 자동 재생을 막았습니다. 듣기 단추를 한 번 더 눌러 주세요.';
    else if(ANDROID){msg='한국어 음성을 재생하지 못했습니다. 휴대폰 설정에서 "텍스트 음성 변환"을 검색해 한국어 음성 데이터를 설치한 뒤 다시 눌러 주세요.';open=inapp}
    else msg='한국어 음성을 재생하지 못했습니다. 소리 크기를 확인하고, 기기 설정에서 한국어 음성이 설치되어 있는지 확인해 주세요.';
    var b=document.createElement('div');b.id='wfSpeechHelp';b.setAttribute('role','alert');
    b.style.cssText='position:fixed;left:16px;right:16px;bottom:24px;max-width:460px;margin:0 auto;padding:16px 18px;border-radius:12px;background:#1c1c1c;color:#fff;font-size:15px;line-height:1.6;word-break:keep-all;z-index:9999;box-shadow:0 8px 28px rgba(0,0,0,.3)';
    var p=document.createElement('div');p.textContent=msg;b.appendChild(p);
    var row=document.createElement('div');row.style.cssText='margin-top:12px;display:flex;gap:10px;justify-content:flex-end';b.appendChild(row);
    var st='font:inherit;font-weight:700;padding:8px 14px;border-radius:8px;border:1px solid #777;text-decoration:none;cursor:pointer;';
    if(open){
      var a=document.createElement('a');a.textContent='크롬에서 열기';a.style.cssText=st+'background:#fff;color:#1c1c1c';
      a.href='intent://'+location.host+location.pathname+location.search+'#Intent;scheme=https;package=com.android.chrome;end';row.appendChild(a);
    }
    var c=document.createElement('button');c.type='button';c.textContent='닫기';c.style.cssText=st+'background:transparent;color:#fff';c.onclick=function(){b.remove()};row.appendChild(c);
    document.body.appendChild(b);
  }
  if(S){try{S.getVoices();S.onvoiceschanged=function(){}}catch(e){}} /* 음성 목록을 미리 불러 둔다 */
  addEventListener('pagehide',function(){if(on)stop()});
  return {start:start,stop:stop,setRate:setRate,playing:function(){return on},init:function(o){opt=o||{}},best:best,split:split};
})();

WFSpeech.init({ onstate: function (on) {
  var btn = document.getElementById('voicePlayBtn');
  if (!btn) return;
  btn.textContent = on ? '⏸ 정지' : '▶ 듣기';
  btn.classList.toggle('speaking', on);
} });
function getActiveParagraphs() {
  var scope = document.querySelector('[data-tts-scope]') || document;
  var arr = [];
  scope.querySelectorAll('.persp-body .para, .scripture-body .scripture-para, .greek-summary').forEach(function (p) { arr.push(p.textContent); });
  return arr;
}
function toggleVoice() { if (WFSpeech.playing()) WFSpeech.stop(); else WFSpeech.start(getActiveParagraphs()); }
function stopVoice() { WFSpeech.stop(); }
// 재생 중 배속을 바꾸면 현재 문장의 처음부터 새 속도로 이어 읽는다.
function setRate(r, btnEl) {
  document.querySelectorAll('.rate-btn').forEach(function (b) { b.classList.remove('active'); });
  if (btnEl) btnEl.classList.add('active');
  WFSpeech.setRate(r);
}

// ---- Print (with in-app browser fallback) ----
function isInAppBrowser() {
  var ua = navigator.userAgent || '';
  return /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line/i.test(ua);
}
function handlePrint() {
  if (isInAppBrowser()) { showPrintNotice(); return; }
  try { window.print(); } catch (e) { showPrintNotice(); }
}
function showPrintNotice() {
  var existing = document.getElementById('printNotice');
  if (existing) existing.remove();
  var notice = document.createElement('div');
  notice.id = 'printNotice';
  notice.className = 'print-notice';
  notice.innerHTML =
    '<div class="print-notice-box">' +
    '<p><strong>이 브라우저에서는 인쇄가 지원되지 않아요.</strong></p>' +
    '<p>우측 상단 메뉴(⋮ 또는 ···)에서 <b>"다른 브라우저로 열기"</b> 또는 <b>"Safari/Chrome에서 열기"</b>를 선택한 뒤 다시 인쇄해 주세요.</p>' +
    '<button onclick="document.getElementById(\'printNotice\').remove()" class="print-notice-close">닫기</button>' +
    '</div>';
  document.body.appendChild(notice);
}

// ---- Scroll to top + custom scroll bar (mobile) ----
function scrollToTop() { window.scrollTo({ top: 0, behavior: 'smooth' }); }

function updateFab() {
  var fabTop = document.getElementById('fabTop');
  if (!fabTop) return;
  var scrolled = window.scrollY > 300;
  if (scrolled) fabTop.classList.add('show'); else fabTop.classList.remove('show');
}
window.addEventListener('scroll', updateFab);

var scrollTrack, scrollThumb, isDraggingThumb = false;
function updateScrollThumb() {
  if (!scrollTrack || !scrollThumb) return;
  var trackHeight = scrollTrack.clientHeight;
  var docHeight = document.documentElement.scrollHeight;
  var winHeight = window.innerHeight;
  var scrollableHeight = docHeight - winHeight;
  var thumbHeight = Math.max(36, trackHeight * (winHeight / docHeight));
  scrollThumb.style.height = thumbHeight + 'px';
  if (scrollableHeight <= 0) { scrollThumb.style.top = '0px'; return; }
  var ratio = window.scrollY / scrollableHeight;
  scrollThumb.style.top = (ratio * (trackHeight - thumbHeight)) + 'px';
}
function scrollToRatioFromClientY(clientY) {
  var trackRect = scrollTrack.getBoundingClientRect();
  var trackHeight = scrollTrack.clientHeight;
  var thumbHeight = scrollThumb.offsetHeight;
  var relativeY = clientY - trackRect.top - (thumbHeight / 2);
  var maxThumbTop = trackHeight - thumbHeight;
  var ratio = Math.min(1, Math.max(0, relativeY / maxThumbTop));
  var scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo(0, ratio * scrollableHeight);
}
function initScrollBar() {
  scrollTrack = document.getElementById('scrollTrack');
  scrollThumb = document.getElementById('scrollThumb');
  if (!scrollTrack || !scrollThumb) return;
  scrollThumb.addEventListener('pointerdown', function (e) {
    isDraggingThumb = true; scrollThumb.classList.add('dragging'); e.preventDefault();
  });
  scrollTrack.addEventListener('pointerdown', function (e) {
    if (e.target === scrollThumb) return;
    scrollToRatioFromClientY(e.clientY);
    isDraggingThumb = true; scrollThumb.classList.add('dragging');
  });
  window.addEventListener('pointermove', function (e) { if (isDraggingThumb) scrollToRatioFromClientY(e.clientY); });
  window.addEventListener('pointerup', function () { isDraggingThumb = false; scrollThumb.classList.remove('dragging'); });
  window.addEventListener('scroll', updateScrollThumb);
  window.addEventListener('resize', updateScrollThumb);
  updateScrollThumb();
}

document.addEventListener('DOMContentLoaded', function () {
  restoreFontSize();
  initScrollBar();
  updateFab();
});
