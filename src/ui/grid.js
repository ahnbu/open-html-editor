// 모아보기
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/ui 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
// 여러 장 보기. 창 폭에 따라 한 줄 장 수를 정하고 카드가 줄을 꽉 채운다. −·+로 1~8칸을 고른다(다시 그리지 않고 크기만 바꾼다).
const GRID_MAX=8,GRID_GAP=16,GRID_PAD=18;
let gridSelected=new Set(),gridAnchor=null,gridRange=false,gridBusy=false;
const gridId=s=>s?.getAttribute(H.ID);
function gridIndices(list=H.slides()){return list.flatMap((slide,i)=>gridSelected.has(gridId(slide))?[i]:[])}
function paintGrid(){
 const dd=gridDoc(),list=H.slides(),picked=gridIndices(list);
 if(!dd)return;
 for(const card of dd.querySelectorAll('.he-card')){
  const slide=list[+card.dataset.i],on=gridSelected.has(gridId(slide));
  card.classList.toggle('cur',on);card.classList.toggle('skip',!!slide?.hasAttribute('data-deck-skip'));
  card.setAttribute('role','button');card.setAttribute('aria-pressed',String(on));card.tabIndex=0;
 }
 const allHidden=picked.length>0&&picked.every(i=>list[i].hasAttribute('data-deck-skip'));
 const hide=$('#gridHide'),label=tt(allHidden?'op.slideShow':'op.slideHide');
 hide.title=label;hide.setAttribute('aria-label',label);hide.querySelector('svg').innerHTML=allHidden?HIDE_ICON:SHOW_ICON;
 hide.disabled=gridBusy||S.live||H.isDoc()||!picked.length;
 $('#gridDelete').disabled=hide.disabled||picked.length===list.length;
}
function selectGrid(index,event){
 const list=H.slides(),id=gridId(list[index]);if(!id)return;
 const start=list.findIndex(s=>gridId(s)===gridAnchor);
 gridRange=event.shiftKey&&start>=0;
 if(gridRange){
  gridSelected=new Set(list.slice(Math.min(start,index),Math.max(start,index)+1).map(gridId));
 }else if(event.ctrlKey||event.metaKey){
  if(gridSelected.has(id))gridSelected.delete(id);else gridSelected.add(id);
  gridAnchor=id;
 }else{
  gridSelected=new Set([id]);gridAnchor=id;
 }
 paintGrid();
}
let gridWant=260; // 바라는 카드 폭(px). −·+로 바꾼 뒤에도 창 폭이 달라지면 이 크기에 가깝게 칸 수를 다시 정한다
const gridOpen=()=>$('#grid').classList.contains('open');
const gridDoc=()=>{const d=$('#gridFrame').contentDocument;return d&&d.getElementById('he-wrap')?d:null};
const gridCols=(full)=>Math.max(1,Math.min(GRID_MAX,Math.round(full/gridWant)));
function gridSize(){const dd=gridDoc();if(!dd||!gridOpen())return;
 const [W,Hh]=slideWH(),full=dd.documentElement.clientWidth,n=gridCols(full),w=Math.floor((full-GRID_PAD*2-GRID_GAP*(n-1))/n),k=w/W,h=Math.round(Hh*k);
 const css='#he-wrap{grid-template-columns:repeat('+n+','+w+'px)!important;gap:'+GRID_GAP+'px;padding:'+GRID_PAD+'px}.he-card{grid-template-columns:1fr}.he-mini{width:'+w+'px!important;height:'+h+'px!important;contain-intrinsic-size:'+w+'px '+h+'px!important}.he-z{transform:scale('+k+')!important}';
 $('#gridZoomOut').disabled=n>=GRID_MAX;$('#gridZoomIn').disabled=n<=1;
 let st=dd.getElementById('he-grid-size');if(st?.textContent===css)return w;
 // 지금 보던 첫 카드를 잡아 두었다가 크기를 바꾼 뒤 같은 자리에 둔다
 const seen=[...dd.querySelectorAll('.he-card')].find((c)=>c.getBoundingClientRect().bottom>40);
 if(!st){st=dd.createElement('style');st.id='he-grid-size';dd.head.appendChild(st)}
 st.textContent=css;
 if(seen&&seen.dataset.i!=='0')seen.scrollIntoView({block:'start'});
 return w}
function gridZoom(step){const dd=gridDoc();if(!dd)return;const full=dd.documentElement.clientWidth;gridWant=full/Math.max(1,Math.min(GRID_MAX,gridCols(full)+step));gridSize()}
function closeGrid(){$('#grid').classList.remove('open');$('#stage').focus()}
function gridKey(e){const m=e.ctrlKey||e.metaKey;if(m&&e.code==='KeyZ'){e.preventDefault();gridUndo(e.shiftKey)}else if(m&&e.code==='KeyY'){e.preventDefault();gridUndo(true)}else if(e.code==='Escape'){e.preventDefault();closeGrid()}}
// keep: 순서를 바꾼 뒤 다시 그릴 때 보던 스크롤 자리. 없으면 지금 장이 보이게 연다
let gridSource=null;
function grid(keep){const f=$('#gridFrame'),source=S.doc,old=gridDoc();
 if(old&&gridSource===source&&S.course){
  gridSize();
  const cards=old.querySelectorAll('.he-card');
  paintGrid();
  if(keep==null)cards[S.cur]?.scrollIntoView({block:'center'});else old.defaultView.scrollTo(0,keep);
  old.defaultView.focus();return
 }
 f.style.visibility='hidden';f.onload=()=>{const dd=gridDoc();
 if(!dd||!gridOpen()||S.doc!==source){f.style.visibility='';return}
 const [W,Hh]=slideWH(),w=gridSize();
 const wrap=dd.getElementById('he-wrap');fillMiniGrid(wrap,w,W,Hh);gridSource=source;
 // 여러 장 보기 안에서도 Ctrl+Z / Ctrl+Y가 순서 변경을 되돌린다
 dd.addEventListener('keydown',gridKey);
 // 끌어 옮기기: 카드의 왼쪽 절반 위면 그 카드 앞, 오른쪽 절반이면 뒤 — 들어갈 사이에 파란 세로선을 그린다(사장 피드백, 계획 _docs/20261105_04 1d)
 const clear=()=>dd.querySelectorAll('.ins-l,.ins-r').forEach((x)=>x.classList.remove('ins-l','ins-r'));
 const sideOf=(c,e)=>{const r=c.getBoundingClientRect();return e.clientX<r.left+r.width/2?'l':'r'};
 drawSections(f,true);
 paintGrid();
 const card=(e)=>e.target.closest('.he-card');
 const openCard=(c)=>{closeGrid();H.goTo(+c.dataset.i)};
 wrap.onclick=(e)=>{const c=card(e);if(c)selectGrid(+c.dataset.i,e)};
 wrap.ondblclick=(e)=>{const c=card(e);if(c&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey)openCard(c)};
 wrap.addEventListener('keydown',(e)=>{
  const c=card(e);if(!c)return;
  if(e.key==='Enter'){e.preventDefault();openCard(c)}
  if(e.key===' '){e.preventDefault();selectGrid(+c.dataset.i,e)}
 });
 if(!S.live){
  let dragged=null;
  wrap.ondragstart=(e)=>{
   const c=card(e);if(!c||gridBusy){e.preventDefault();return}
   const i=+c.dataset.i,picked=gridIndices();
   if(picked.includes(i)&&picked.length>1){
    if(!gridRange||picked.at(-1)-picked[0]+1!==picked.length){e.preventDefault();return}
    dragged={from:picked[0],count:picked.length};
   }else{
    selectGrid(i,{});dragged={from:i,count:1};
   }
   e.dataTransfer.setData('text/plain',String(i));e.dataTransfer.effectAllowed='move';
  };
  wrap.ondragend=()=>{dragged=null;clear()};
  const dropGap=(c,e)=>+c.dataset.i+Number(sideOf(c,e)==='r');
  const canDrop=(gap)=>dragged&&(gap<dragged.from||gap>dragged.from+dragged.count);
  wrap.ondragover=(e)=>{
   const c=card(e);if(!c||!canDrop(dropGap(c,e))){clear();return}
   e.preventDefault();const s=sideOf(c,e);if(!c.classList.contains('ins-'+s)){clear();c.classList.add('ins-'+s)}
  };
  wrap.ondrop=(e)=>{
   const c=card(e),gap=c&&dropGap(c,e);clear();
   if(!c||!canDrop(gap))return;
   e.preventDefault();
   const {from,count}=dragged;dragged=null;
   const to=gap<from?gap:gap-count;
   gridAction(()=>H.sectionReorder(from,to,count));
  }
 }
 if(keep==null){const cur=dd.querySelectorAll('.he-card')[S.cur];if(cur)cur.scrollIntoView({block:'center'})}else dd.defaultView.scrollTo(0,keep);
 f.style.visibility='';f.contentWindow.focus()};f.srcdoc=miniDoc(230,1,!S.live,true)}
async function gridAction(action){
 if(gridBusy)return;
 gridBusy=true;const y=gridDoc()?.defaultView.scrollY??null;
 try{await action()}finally{
  gridBusy=false;
  if(gridOpen()){
   if(S.doc!==gridSource)grid(y);
   else{paintGrid();gridDoc()?.defaultView.focus()}
  }
 }
}
async function gridUndo(re){if(re?!S.redo.length:!S.undo.length)return;await gridAction(re?H.redo:H.undo)}
window.HEUI_gridUndo=gridUndo;
on('#bGrid',()=>{
 gridAnchor=gridId(H.slides()[S.cur]);gridSelected=new Set(gridAnchor?[gridAnchor]:[]);gridRange=false;
 $('#grid').classList.add('open');grid()
});on('#gridClose',closeGrid);on('#gridBack',closeGrid);
on('#gridZoomOut',()=>gridZoom(1));on('#gridZoomIn',()=>gridZoom(-1));
on('#gridHide',()=>gridAction(()=>H.toggleHide(gridIndices())));
on('#gridDelete',()=>{
 const picked=gridIndices(),list=H.slides();
 if(!picked.length||picked.length>=list.length)return;
 askSlideDelete(tt('dlg.delBody',{n:picked.map(i=>i+1).join(', '),total:list.length}),
  ()=>gridAction(()=>H.deleteGridSlides(gridIndices())));
});
addEventListener('resize',()=>{if(gridOpen())requestAnimationFrame(gridSize)});
// 모아보기가 떠 있는 동안 키는 뒤 편집 화면에 가지 않는다(안 보이는 개체가 지워지지 않게)
addEventListener('keydown',(e)=>{if(!gridOpen()||document.querySelector('dialog[open]'))return;e.stopImmediatePropagation();gridKey(e)},true);
