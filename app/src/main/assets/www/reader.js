/* Reading mode, go-to-page, search and recent files. Uses window.PdfApp from index.html. */
(()=>{
const A=window.PdfApp,$=id=>document.getElementById(id);
const ic=p=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>';
const ls={get(k,d){try{return JSON.parse(localStorage.getItem('pdfsign.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('pdfsign.'+k,JSON.stringify(v))}catch{}}};

document.body.insertAdjacentHTML('beforeend',`
<section id="rd" aria-label="קריאה" hidden>
  <div id="rdS" tabindex="0"><div id="rdP"></div></div>
  <div class="rbar rtop" id="rdTop">
    <button class="ib" id="rdHome" aria-label="חזרה לרשימת הקבצים">${ic('<path d="M9 5l7 7-7 7"/>')}</button>
    <button class="rname" id="rdRen" title="שינוי שם הקובץ"><span id="rdName" dir="auto"></span>${ic('<path d="M4 20l1-4L16 5l3 3L8 19z"/>')}</button>
    <button class="ib mouse" id="rdOut" aria-label="הקטנה">${ic('<path d="M5 12h14"/>')}</button>
    <button class="ib mouse" id="rdIn" aria-label="הגדלה">${ic('<path d="M5 12h14M12 5v14"/>')}</button>
    <button class="ib" id="rdFind" aria-label="חיפוש במסמך">${ic('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>')}</button>
    <button class="ib" id="rdNight" aria-label="מצב לילה" aria-pressed="false">${ic('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>')}</button>
  </div>
  <form class="rbar rtop" id="rdF" hidden>
    <button type="button" class="ib" id="rdFx" aria-label="סגירת החיפוש">${ic('<path d="M6 6l12 12M18 6L6 18"/>')}</button>
    <input id="rdQ" type="search" enterkeyhint="search" dir="auto" autocomplete="off" placeholder="חיפוש במסמך" aria-label="חיפוש במסמך">
    <span id="rdC" dir="ltr" role="status"></span>
    <button type="button" class="ib" id="rdFp" aria-label="התוצאה הקודמת">${ic('<path d="M6 15l6-6 6 6"/>')}</button>
    <button type="button" class="ib" id="rdFn" aria-label="התוצאה הבאה">${ic('<path d="M6 9l6 6 6-6"/>')}</button>
  </form>
  <div class="rbar rbot">
    <input type="range" id="rdSl" min="1" value="1" dir="rtl" aria-label="מעבר מהיר בין עמודים">
    <button class="btn" id="rdPg" dir="ltr" aria-label="מעבר לעמוד">1 / 1</button>
    <span class="sp"></span>
    <button class="btn pri" id="rdEdit">חתימה ועריכה</button>
  </div>
</section>
<div class="mask" id="nmM" hidden><form class="dlg" role="dialog" aria-modal="true" aria-labelledby="nmH" id="nmF">
  <h2 id="nmH">שינוי שם הקובץ</h2>
  <div class="fld"><label for="nmIn">שם חדש</label><input id="nmIn" dir="auto" autocomplete="off" maxlength="120" enterkeyhint="done"></div>
  <p style="margin:0;color:var(--mute);font-size:14px">השם ישתנה באפליקציה ובקבצים שתשמור ממנה. הקובץ המקורי במכשיר נשאר כמו שהוא. כדי לקבל קובץ בשם החדש, שמור עותק.</p>
  <div class="row"><button type="button" class="btn" id="nmX">ביטול</button><span class="sp"></span><button type="button" class="btn" id="nmS">שמירת עותק</button><button class="btn pri">שינוי השם</button></div>
</form></div>
<div class="mask" id="goM" hidden><div class="dlg" role="dialog" aria-modal="true" aria-labelledby="goH">
  <h2 id="goH">מעבר לעמוד</h2>
  <form class="row" id="goF"><input id="goN" type="number" inputmode="numeric" min="1" aria-label="מספר עמוד"><span id="goMax"></span><span class="sp"></span><button class="btn pri">מעבר</button></form>
  <div class="tabs" role="tablist" id="goTabs"><button class="btn" role="tab" id="goA">עמודים</button><button class="btn" role="tab" id="goB">תוכן עניינים</button></div>
  <div id="goT"></div><div id="goO" hidden></div>
  <div class="row"><span class="sp"></span><button class="btn" id="goX">סגירה</button></div>
</div></div>`);
$('empty').insertAdjacentHTML('beforebegin','<section class="rec" id="rec" hidden></section>');

const rd=$('rd'),S=$('rdS'),P=$('rdP');
const GAP=10,TOP=62,BOT=116,ZMIN=.5,ZMAX=5;
let doc=null,N=0,ratio=[],seen=[],tops=[],total=0,W=0,pw=0,z=1,cur=1,gen=0,key='',external=false,leaveAt=0;
const nodes=new Map();
const shown=()=>!rd.hidden;

/* ---------- layout ---------- */
const hOf=n=>pw*ratio[n];
function layout(){
  W=S.clientWidth;pw=Math.min(W,900)*z;
  let y=TOP;for(let n=1;n<=N;n++){tops[n]=y;y+=hOf(n)+GAP}
  total=y;P.style.height=total+BOT+'px';P.style.width=Math.max(W,pw)+'px';
  for(const [n,d] of nodes)place(n,d);
}
function place(n,d){Object.assign(d.style,{left:(Math.max(W,pw)-pw)/2+'px',top:tops[n]+'px',width:pw+'px',height:hOf(n)+'px'})}
function at(y){let a=1,b=N;while(a<b){const m=(a+b+1)>>1;if(tops[m]<=y)a=m;else b=m-1}return a}
function anchor(vy){const y=S.scrollTop+vy,n=at(y);return{n,f:(y-tops[n])/hOf(n),vy}}
function restore(a){const y=tops[a.n]+a.f*hOf(a.n)-a.vy;if(Math.abs(y-S.scrollTop)>.5)S.scrollTop=y}
function relayout(){const a=anchor(TOP);layout();restore(a)}
async function measure(n){
  const g=gen,page=await doc.getPage(n);if(g!==gen)return null;
  const v=page.getViewport({scale:1});
  if(!seen[n]){seen[n]=v.width;const r=v.height/v.width;if(Math.abs(r-ratio[n])>.001){ratio[n]=r;relayout()}}
  return{page,v};
}

/* ---------- painting: only the pages near the screen exist ---------- */
let first=1,lastN=1,busy=null,raf=0;
function update(){
  raf=0;if(!doc||!shown()||!W)return;
  const y=S.scrollTop,H=S.clientHeight;
  first=at(y);lastN=at(y+H);
  const a=Math.max(1,first-1),b=Math.min(N,lastN+1);
  for(const [n,d] of nodes)if(n<a||n>b){d.remove();nodes.delete(n)}
  for(let n=a;n<=b;n++)if(!nodes.has(n)){
    const d=document.createElement('div');d.className='rp';nodes.set(n,d);place(n,d);P.append(d);overlays(n,d);
  }
  if(busy&&(busy.n<a||busy.n>b))busy.task?.cancel();
  const c=y+H>=total+BOT-4&&y>4?N:at(y+Math.min(H*.4,TOP+hOf(first)*.5));
  if(c!==cur){cur=c;showPage()}
  clearTimeout(update.t);update.t=setTimeout(remember,500);
  pump();
}
const later=()=>{raf||=requestAnimationFrame(update)};
S.addEventListener('scroll',later,{passive:true});
function showPage(){$('rdPg').textContent=cur+' / '+N;if(document.activeElement!==$('rdSl')||!sliding)$('rdSl').value=cur}
async function pump(){
  if(busy||pinch)return;
  const want=[];for(let n=first;n<=lastN;n++)want.push(n);want.push(lastN+1,first-1);
  const q=Math.round(pw),n=want.find(n=>nodes.has(n)&&nodes.get(n).q!==q);
  if(!n)return;
  const d=nodes.get(n),g=gen,job=busy={n};
  try{
    const m=await measure(n);
    if(m&&nodes.get(n)===d&&!pinch){
      const s=pw/m.v.width,css=pw*hOf(n),dpr=Math.min(devicePixelRatio||1,3,Math.sqrt(12e6/css));
      const vp=m.page.getViewport({scale:s*dpr}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;
      job.task=m.page.render({canvasContext:c.getContext('2d'),viewport:vp});
      await job.task.promise;
      if(g===gen){d.querySelector('canvas')?.remove();d.prepend(c);d.q=q;d.scale=m.v.width;overlays(n,d)}
    }
  }catch(e){if(e?.name!=='RenderingCancelledException')d.q=q}
  busy=null;if(g===gen&&!pinch)pump();else later();
}
/* signatures and search marks, in percent so they follow every zoom */
function overlays(n,d){
  d.querySelectorAll('.it,.hl').forEach(e=>e.remove());
  const w=seen[n];if(!w)return;const h=w*ratio[n];
  const box=(e,x,y,bw,bh)=>{Object.assign(e.style,{left:x/w*100+'%',top:y/h*100+'%',width:bw/w*100+'%',height:bh/h*100+'%'});d.append(e)};
  for(const i of A.items)if(i.page===n){const e=new Image();e.className='it';e.alt='';e.src=i.src;box(e,i.x,i.y,i.w,i.h)}
  hits.forEach((m,k)=>{if(m.n===n)for(const r of m.rects){const e=document.createElement('div');e.className='hl'+(k===hit?' on':'');box(e,...r)}});
}
const redraw=()=>{for(const [n,d] of nodes)overlays(n,d)};

/* ---------- moving ---------- */
async function goTo(n,f=0){
  n=Math.max(1,Math.min(N,Math.round(n)||1));
  try{await measure(n)}catch{}
  S.scrollTop=tops[n]+f*hOf(n)-TOP;later();
}
let sliding=false;
$('rdSl').oninput=e=>{sliding=true;const n=+e.target.value;S.scrollTop=tops[n]-TOP;$('rdPg').textContent=n+' / '+N};
$('rdSl').onchange=e=>{sliding=false;goTo(+e.target.value);e.target.blur()};

/* ---------- zoom ---------- */
function setZoom(v,cx=W/2,cy=S.clientHeight/2){
  v=Math.max(ZMIN,Math.min(ZMAX,v));if(Math.abs(v-1)<.04)v=1;
  const a=anchor(cy),ow=pw,ol=(Math.max(W,pw)-pw)/2,fx=(S.scrollLeft+cx-ol)/ow;
  z=v;layout();restore(a);S.scrollLeft=(Math.max(W,pw)-pw)/2+fx*pw-cx;later();
}
$('rdIn').onclick=()=>setZoom(z*1.25);$('rdOut').onclick=()=>setZoom(z/1.25);
S.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();setZoom(z*(e.deltaY<0?1.12:1/1.12),e.clientX,e.clientY)},{passive:false});
let pinch=null;const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
S.addEventListener('touchstart',e=>{
  if(e.touches.length!==2)return;
  const x=(e.touches[0].clientX+e.touches[1].clientX)/2,y=(e.touches[0].clientY+e.touches[1].clientY)/2;
  pinch={d:dist(e.touches),x,y,k:1};P.style.transformOrigin=(S.scrollLeft+x)+'px '+(S.scrollTop+y)+'px';
},{passive:true});
S.addEventListener('touchmove',e=>{
  if(!pinch||e.touches.length!==2)return;e.preventDefault();
  pinch.k=Math.max(ZMIN/z,Math.min(ZMAX/z,dist(e.touches)/pinch.d));P.style.transform='scale('+pinch.k+')';
},{passive:false});
const pinchEnd=e=>{if(!pinch||e.touches.length>=2)return;const p=pinch;pinch=null;P.style.transform='';lastTap=0;setZoom(z*p.k,p.x,p.y)};
S.addEventListener('touchend',pinchEnd);S.addEventListener('touchcancel',pinchEnd);
/* one tap hides the bars, two taps zoom */
let lastTap=0,tapT=0,tapX=0;
S.addEventListener('click',e=>{
  if(e.pointerType==='mouse')return;
  const now=Date.now();clearTimeout(tapT);
  if(now-lastTap<300&&Math.abs(e.clientX-tapX)<40){lastTap=0;setZoom(z>1.05?1:2.2,e.clientX,e.clientY);return}
  lastTap=now;tapX=e.clientX;tapT=setTimeout(()=>{if($('rdF').hidden)rd.classList.toggle('full')},300);
});
new ResizeObserver(()=>{if(doc&&shown()&&S.clientWidth&&S.clientWidth!==W){relayout();later()}}).observe(S);

/* ---------- night ---------- */
function night(on){rd.classList.toggle('night',on);$('rdNight').setAttribute('aria-pressed',on)}
night(ls.get('night',false));
$('rdNight').onclick=()=>{const on=!rd.classList.contains('night');night(on);ls.set('night',on)};

/* ---------- where the reader stopped ---------- */
function remember(){
  if(!doc||!shown()||!key)return;
  const m=ls.get('pos',{}),a=anchor(TOP);m[key]={p:a.n,f:Math.max(0,Math.min(.98,+a.f.toFixed(3)||0)),c:cur,t:Date.now()};
  const ks=Object.keys(m);if(ks.length>60)ks.sort((a,b)=>m[a].t-m[b].t).slice(0,ks.length-60).forEach(k=>delete m[k]);
  ls.set('pos',m);
}
addEventListener('pagehide',remember);document.addEventListener('visibilitychange',()=>{if(document.hidden)remember()});

/* ---------- search ---------- */
let hits=[],hit=-1,run=0,texts=[];
const skip=c=>c>='\u0591'&&c<='\u05c7'&&c!=='\u05be'||c>='\u200e'&&c<='\u200f'||c==='\u00ad';
function norm(s){let o='';const at=[];for(let i=0;i<s.length;i++){let c=s[i];if(skip(c))continue;c=/\s/.test(c)?' ':c.toLowerCase()[0];if(c===' '&&(!o||o.endsWith(' ')))continue;o+=c;at.push(i)}return{o,at}}
async function textOf(n){
  if(texts[n])return texts[n];
  const page=await doc.getPage(n),tc=await page.getTextContent(),v=page.getViewport({scale:1});
  let s='';const map=[];
  tc.items.forEach((it,k)=>{if(it.str===undefined)return;for(let i=0;i<it.str.length;i++){s+=it.str[i];map.push([k,i])}if(it.hasEOL){s+=' ';map.push(null)}});
  return texts[n]={...norm(s),map,items:tc.items,v};
}
function rects(t,a,b){
  const by=new Map();
  for(let i=a;i<b;i++){const m=t.map[t.at[i]];if(!m)continue;const r=by.get(m[0]);if(r)r[1]=m[1]+1;else by.set(m[0],[m[1],m[1]+1])}
  return[...by].map(([k,[i,j]])=>{
    const it=t.items[k],L=it.str.length||1,rtl=it.dir==='rtl',x=it.width*(rtl?1-j/L:i/L),w=it.width*(j-i)/L,h=it.height||Math.hypot(it.transform[2],it.transform[3])||10;
    const [,,,,e,f]=it.transform,[x1,y1,x2,y2]=t.v.convertToViewportRectangle([e+x,f-h*.25,e+x+w,f+h*.95]);
    return[Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1)];
  });
}
function count(more){$('rdC').textContent=hits.length?(hit+1)+' / '+hits.length+(more?'…':''):more?'מחפש…':$('rdQ').value.trim()?'לא נמצא':''}
async function find(){
  const me=++run,q=norm($('rdQ').value.trim()).o;hits=[];hit=-1;redraw();
  if(!q){count(false);return}
  count(true);const start=cur,g=gen;let any=false;
  for(let n=1;n<=N;n++){
    let t;try{t=await textOf(n)}catch{continue}
    if(me!==run||g!==gen)return;
    any||=t.o.length>1;
    const found=[];for(let i=t.o.indexOf(q);i>=0;i=t.o.indexOf(q,i+q.length))found.push({n,rects:rects(t,i,i+q.length)});
    if(found.length){hits.push(...found);if(hit<0&&n>=start)select(hits.length-found.length);else if(nodes.has(n))overlays(n,nodes.get(n))}
    if(n%8===0){count(true);await new Promise(r=>setTimeout(r))}
  }
  if(hit<0&&hits.length)select(0);
  count(false);
  if(!any)A.toast('אין במסמך טקסט שאפשר לחפש בו. כנראה שהוא סרוק.',5000);
}
async function select(k){
  if(!hits.length)return;hit=(k+hits.length)%hits.length;count(false);redraw();
  const m=hits[hit],g=gen;try{await measure(m.n)}catch{}
  if(g!==gen||hits[hit]!==m||!m.rects[0])return;
  const r=m.rects[0],s=pw/seen[m.n];
  S.scrollTop=tops[m.n]+r[1]*s-S.clientHeight*.3;
  if(pw>W)S.scrollLeft=(r[0]+r[2]/2)*s-W/2;
  redraw();later();
}
function openFind(){rd.classList.remove('full');$('rdF').hidden=false;$('rdTop').hidden=true;$('rdQ').focus();$('rdQ').select()}
function closeFind(){run++;hits=[];hit=-1;$('rdF').hidden=true;$('rdTop').hidden=false;$('rdQ').value='';$('rdC').textContent='';redraw()}
$('rdFind').onclick=openFind;$('rdFx').onclick=closeFind;
$('rdQ').oninput=()=>{clearTimeout(find.t);find.t=setTimeout(find,350)};
$('rdF').onsubmit=e=>{e.preventDefault();if(hits.length)select(hit+1);else{clearTimeout(find.t);find()}$('rdQ').blur()};
$('rdFn').onclick=()=>select(hit+1);$('rdFp').onclick=()=>select(hit-1);

/* ---------- go to page ---------- */
let goDone=null,thumbIO=null,thumbQ=[],thumbBusy=false;
function openGo(now,done){
  goDone=done;$('goN').max=N;$('goN').value=now;$('goMax').textContent='מתוך '+N;
  $('goM').hidden=false;$('goTabs').hidden=true;tab(false);
  thumbs(now);outline();if(matchMedia('(hover:hover)').matches){$('goN').focus();$('goN').select()}
}
const go=n=>{closeGo();goDone?.(n)};
const closeGo=()=>{$('goM').hidden=true;thumbIO?.disconnect();thumbQ=[]};
function tab(o){$('goA').setAttribute('aria-selected',!o);$('goB').setAttribute('aria-selected',o);$('goT').hidden=o;$('goO').hidden=!o}
$('goA').onclick=()=>tab(false);$('goB').onclick=()=>tab(true);$('goX').onclick=closeGo;
$('goN').onfocus=()=>$('goN').select();
$('goM').addEventListener('pointerdown',e=>{if(e.target===$('goM'))closeGo()});
$('goF').onsubmit=e=>{e.preventDefault();const n=Math.round(+$('goN').value);if(!(n>=1&&n<=N)){A.toast('יש להקליד מספר בין 1 ל-'+N);return}go(n)};
function thumbs(now){
  const box=$('goT');box.innerHTML='';thumbIO?.disconnect();
  thumbIO=new IntersectionObserver(es=>{for(const e of es){const n=+e.target.dataset.n;if(e.isIntersecting){if(!e.target.done)thumbQ.push(n)}else thumbQ=thumbQ.filter(x=>x!==n)}thumbNext()},{root:box,rootMargin:'150px'});
  const f=document.createDocumentFragment();
  for(let n=1;n<=N;n++){
    const b=document.createElement('button');b.type='button';b.dataset.n=n;b.setAttribute('aria-label','עמוד '+n);if(n===now)b.setAttribute('aria-current',true);
    const s=document.createElement('span');s.style.aspectRatio='1/'+ratio[n];b.append(s,String(n));b.onclick=()=>go(n);f.append(b);thumbIO.observe(b);
  }
  box.append(f);const c=box.children[now-1];if(c)box.scrollTop=c.offsetTop-box.offsetTop-60;
}
async function thumbNext(){
  if(thumbBusy||!thumbQ.length)return;thumbBusy=true;
  const n=thumbQ.shift(),b=$('goT').children[n-1];
  try{
    if(b&&!b.done){const page=await doc.getPage(n),v=page.getViewport({scale:1}),vp=page.getViewport({scale:200/v.width}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;
      await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;b.firstChild.style.aspectRatio='';b.firstChild.replaceChildren(c);b.done=true}
  }catch{}
  thumbBusy=false;thumbNext();
}
async function outline(){
  const g=gen;let o=null;try{o=await doc.getOutline()}catch{}
  const box=$('goO');box.innerHTML='';if(g!==gen||!o?.length)return;
  const add=(list,d)=>{for(const x of list){
    const b=document.createElement('button');b.type='button';b.dir='auto';b.textContent=x.title;b.style.paddingInlineStart=4+d*18+'px';
    b.onclick=async()=>{try{let t=x.dest;if(typeof t==='string')t=await doc.getDestination(t);const n=typeof t[0]==='number'?t[0]+1:await doc.getPageIndex(t[0])+1;go(n)}catch{A.toast('לפרק הזה אין קישור לעמוד')}};
    box.append(b);if(d<3&&x.items?.length)add(x.items,d+1)}};
  add(o,0);$('goTabs').hidden=false;
}
$('rdPg').onclick=()=>openGo(cur,n=>goTo(n));
$('pg').onclick=()=>openGo(A.page,n=>A.goto(n));

/* ---------- file name ---------- */
let size=0;
const clean=s=>s.replace(/[\\/:*?"<>|\u0000-\u001f\u200e\u200f\u202a-\u202e]/g,' ').replace(/\s+/g,' ').trim().replace(/(\s*\.pdf)+$/i,'').replace(/^\.+/,'').trim();
const closeName=()=>{$('nmIn').blur();$('nmM').hidden=true};
$('rdRen').onclick=()=>{$('nmIn').value=A.name;$('nmM').hidden=false;$('nmIn').focus();$('nmIn').select()};
$('nmX').onclick=closeName;
$('nmM').addEventListener('pointerdown',e=>{if(e.target===$('nmM'))closeName()});
async function rename(){
  const n=clean($('nmIn').value);if(!n){A.toast('צריך להקליד שם');return false}
  closeName();if(n===A.name)return true;
  remember();
  const from=key,to=n+'.pdf|'+size,m=ls.get('pos',{});
  A.rename(n);$('rdName').textContent=n+'.pdf';key=to;
  if(m[from]){m[to]=m[from];if(to!==from)delete m[from];ls.set('pos',m)}
  try{                                                   // the same entry in the recent list, under its new name
    const r=await db.run('readonly',s=>s.get(from));
    if(r)await db.run('readwrite',s=>{s.delete(from);s.put({...r,key:to,name:n+'.pdf'})});
  }catch{}
  return true;
}
$('nmF').onsubmit=async e=>{e.preventDefault();if(await rename())A.toast('השם שונה')};
$('nmS').onclick=async()=>{if(await rename())A.saveCopy()};

/* ---------- switching between reading, signing and the file list ---------- */
function show(n,f){
  $('work').hidden=true;$('empty').hidden=true;$('rec').hidden=true;rd.hidden=false;document.body.classList.add('reading');rd.classList.remove('full');
  layout();nodes.forEach(d=>d.remove());nodes.clear();cur=0;S.scrollLeft=(Math.max(W,pw)-pw)/2;goTo(n,f);S.focus({preventScroll:true});
}
function hide(){remember();rd.hidden=true;document.body.classList.remove('reading');nodes.forEach(d=>d.remove());nodes.clear()}
$('rdEdit').onclick=()=>{const n=cur;closeFind();hide();$('work').hidden=false;A.goto(n);scrollTo(0,0)};
$('toRead').onclick=()=>show(A.page,0);
function home(){
  if(A.unsaved&&Date.now()-leaveAt>4000){leaveAt=Date.now();A.toast('החתימה עוד לא נשמרה בקובץ. לחץ שוב כדי לצאת בלי לשמור.',4000);return false}
  closeFind();if(shown())hide();$('work').hidden=true;$('empty').hidden=false;external=false;drawRecent();return true;
}
$('rdHome').onclick=home;
/* Android back button: true means the page dealt with it */
window.__back=()=>{
  if([...document.querySelectorAll('.mask')].some(m=>!m.hidden)){if(!$('goM').hidden)closeGo();else document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));return true}
  if(!$('rdF').hidden){closeFind();return true}
  if(!$('work').hidden){show(A.page,0);return true}
  if(!shown())return false;
  if(!external){home();return true}
  if(A.unsaved&&Date.now()-leaveAt>4000){home();return true}
  remember();return false;
};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(!$('goM').hidden)closeGo();else if(!$('rdF').hidden)closeFind();return}
  if(!shown()||!$('goM').hidden||!$('nmM').hidden)return;
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyF'){e.preventDefault();openFind()}
  else if(document.activeElement.tagName!=='INPUT'){
    if(e.key==='ArrowLeft'&&pw<=W)goTo(cur+1);else if(e.key==='ArrowRight'&&pw<=W)goTo(cur-1);
  }
});

window.Reader={
  /* called by openFile() once a document has loaded */
  async opened(d,file,{unlocked,fromOutside}){
    gen++;run++;busy?.task?.cancel();doc=d;N=d.numPages;texts=[];hits=[];hit=-1;z=1;external=!!fromOutside;leaveAt=0;
    if(!$('rdF').hidden)closeFind();
    size=file.size;key=file.name+'|'+size;$('rdName').textContent=file.name;$('rdSl').max=N;$('rdSl').disabled=N<2;
    const v=(await d.getPage(1)).getViewport({scale:1});
    ratio=Array(N+1).fill(v.height/v.width);seen=[];tops=[];
    const p=ls.get('pos',{})[key];
    show(p&&p.p<=N?p.p:1,p?.f||0);
    if(!unlocked){if(p&&(p.c||p.p)>1)A.toast('ממשיכים מעמוד '+(p.c||p.p));addRecent(file)}
  }
};

/* ---------- recent files: copies kept in this browser only ---------- */
const db={
  open(){return this.p??=new Promise((ok,no)=>{const r=indexedDB.open('pdfsign-recent',1);r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})},
  async run(mode,fn){const d=await this.open();return new Promise((ok,no)=>{const tx=d.transaction('files',mode),r=fn(tx.objectStore('files'));tx.oncomplete=()=>ok(r?.result);tx.onerror=tx.onabort=()=>no(tx.error)})}
};
const MAXN=8,MAXB=40e6,MAXALL=120e6;
/* on a shared web page the list starts off, because the computer may be shared too */
const keeps=()=>ls.get('recent',!!(window.AndroidBridge||window.chrome?.runtime?.id));
const all=async()=>(await db.run('readonly',s=>s.getAll())).sort((a,b)=>b.t-a.t);
async function addRecent(f){
  if(!keeps()||f.size>MAXB)return;
  try{
    const rec={key:f.name+'|'+f.size,name:f.name,size:f.size,t:Date.now(),data:new Blob([await f.arrayBuffer()],{type:'application/pdf'})};
    await db.run('readwrite',s=>s.put(rec));
    let sum=0;const old=(await all()).filter((r,i)=>(sum+=r.size)>MAXALL||i>=MAXN);
    if(old.length)await db.run('readwrite',s=>{old.forEach(r=>s.delete(r.key))});
  }catch{}
}
async function drawRecent(){
  const box=$('rec');let list=[];if(keeps())try{list=await all()}catch{}
  if($('empty').hidden)return;
  const pos=ls.get('pos',{});box.innerHTML='';box.hidden=false;
  if(list.length){const h=document.createElement('h2');h.textContent='נפתחו לאחרונה';box.append(h)}
  for(const r of list){
    const li=document.createElement('div');li.className='li';
    const b=document.createElement('button');b.type='button';const n=document.createElement('b');n.dir='auto';n.textContent=r.name.replace(/\.pdf$/i,'');
    const s=document.createElement('small'),p=pos[r.key];s.textContent=new Date(r.t).toLocaleDateString('he-IL')+(p?' · עמוד '+(p.c||p.p):'');b.append(n,s);
    b.onclick=()=>A.openFile(new File([r.data],r.name,{type:'application/pdf'}));
    const x=document.createElement('button');x.type='button';x.className='ib';x.setAttribute('aria-label','הסרה מהרשימה: '+r.name);x.innerHTML=ic('<path d="M7 7l10 10M17 7L7 17"/>');
    x.onclick=async()=>{try{await db.run('readwrite',s=>s.delete(r.key))}catch{}drawRecent()};
    li.append(b,x);box.append(li);
  }
  const l=document.createElement('label');l.className='chk';const c=document.createElement('input');c.type='checkbox';c.checked=keeps();
  c.onchange=async()=>{ls.set('recent',c.checked);if(!c.checked)try{await db.run('readwrite',s=>s.clear())}catch{}drawRecent()};
  l.append(c,' לשמור כאן קבצים אחרונים (עותק נשמר רק במכשיר הזה, חוץ מקבצים עם סיסמה)');box.append(l);
}
drawRecent();
})();
