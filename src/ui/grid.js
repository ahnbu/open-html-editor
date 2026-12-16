// 모아보기
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/ui 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
// 여러 장 보기. 창 폭에 따라 한 줄 장 수를 정하고 카드가 줄을 꽉 채운다. −·+로 1~8칸을 고른다(다시 그리지 않고 크기만 바꾼다).
const GRID_MAX=8,GRID_GAP=16,GRID_PAD=18;
let gridWant=260; // 바라는 카드 폭(px). −·+로 바꾼 뒤에도 창 폭이 달라지면 이 크기에 가깝게 칸 수를 다시 정한다
const gridOpen=()=>$('#grid').classList.contains('open');
const gridDoc=()=>{const d=$('#gridFrame').contentDocument;return d&&d.getElementById('he-wrap')?d:null};
const gridCols=(full)=>Math.max(1,Math.min(GRID_MAX,Math.round(full/gridWant)));
function gridSize(){const dd=gridDoc();if(!dd||!gridOpen())return;
 const [W,Hh]=slideWH(),full=dd.documentElement.clientWidth,n=gridCols(full),w=Math.floor((full-GRID_PAD*2-GRID_GAP*(n-1))/n),k=w/W,h=Math.round(Hh*k);
 // 지금 보던 첫 카드를 잡아 두었다가 크기를 바꾼 뒤 같은 자리에 둔다
 const seen=[...dd.querySelectorAll('.he-card')].find((c)=>c.getBoundingClientRect().bottom>40);
 let st=dd.getElementById('he-grid-size');if(!st){st=dd.createElement('style');st.id='he-grid-size';dd.head.appendChild(st)}
 st.textContent='#he-wrap{grid-template-columns:repeat('+n+','+w+'px)!important}.he-mini{width:'+w+'px!important;height:'+h+'px!important;contain-intrinsic-size:'+w+'px '+h+'px!important}.he-z{transform:scale('+k+')!important}';
 if(seen&&seen.dataset.i!=='0')seen.scrollIntoView({block:'start'});
 $('#gridZoomOut').disabled=n>=GRID_MAX;$('#gridZoomIn').disabled=n<=1}
function gridZoom(step){const dd=gridDoc();if(!dd)return;const full=dd.documentElement.clientWidth;gridWant=full/Math.max(1,Math.min(GRID_MAX,gridCols(full)+step));gridSize()}
function closeGrid(){$('#grid').classList.remove('open');$('#stage').focus()}
function gridKey(e){const m=e.ctrlKey||e.metaKey;if(m&&e.code==='KeyZ'){e.preventDefault();gridUndo(e.shiftKey)}else if(m&&e.code==='KeyY'){e.preventDefault();gridUndo(true)}else if(e.code==='Escape'){e.preventDefault();closeGrid()}}
// keep: 순서를 바꾼 뒤 다시 그릴 때 보던 스크롤 자리. 없으면 지금 장이 보이게 연다
function grid(keep){const f=$('#gridFrame');f.onload=()=>{const dd=f.contentDocument;
 // 여러 장 보기 안에서도 Ctrl+Z / Ctrl+Y가 순서 변경을 되돌린다
 dd.addEventListener('keydown',gridKey);
 // 끌어 옮기기: 카드의 왼쪽 절반 위면 그 카드 앞, 오른쪽 절반이면 뒤 — 들어갈 사이에 파란 세로선을 그린다(사장 피드백, 계획 _docs/20261105_04 1d)
 const clear=()=>dd.querySelectorAll('.ins-l,.ins-r').forEach((x)=>x.classList.remove('ins-l','ins-r'));
 const sideOf=(c,e)=>{const r=c.getBoundingClientRect();return e.clientX<r.left+r.width/2?'l':'r'};
 dd.querySelectorAll('.he-card').forEach((c,i)=>{c.classList.toggle('cur',i===S.cur);c.onclick=()=>{closeGrid();H.goTo(i)};if(S.live)return;c.ondragstart=(e)=>{e.dataTransfer.setData('text/plain',String(i))};c.ondragend=clear;
  c.ondragover=(e)=>{e.preventDefault();const s=sideOf(c,e);if(!c.classList.contains('ins-'+s)){clear();c.classList.add('ins-'+s)}};
  c.ondrop=(e)=>{e.preventDefault();const s=sideOf(c,e);clear();const from=+e.dataTransfer.getData('text/plain'),gap=s==='l'?i:i+1,to=from<gap?gap-1:gap;if(to!==from){const y=dd.defaultView.scrollY;H.reorderSlides(from,to).then(()=>grid(y))}}});
 gridSize();
 if(keep==null){const cur=dd.querySelectorAll('.he-card')[S.cur];if(cur)cur.scrollIntoView({block:'center'})}else dd.defaultView.scrollTo(0,keep);
 f.contentWindow.focus()};f.srcdoc=miniDoc(230,5,!S.live)}
async function gridUndo(re){if(re?!S.redo.length:!S.undo.length)return;const dd=gridDoc(),y=dd?dd.defaultView.scrollY:null;await(re?H.redo():H.undo());if(gridOpen())grid(y)}
window.HEUI_gridUndo=gridUndo;
on('#bGrid',()=>{$('#grid').classList.add('open');grid()});on('#gridClose',closeGrid);on('#gridBack',closeGrid);
on('#gridZoomOut',()=>gridZoom(1));on('#gridZoomIn',()=>gridZoom(-1));
addEventListener('resize',()=>{if(gridOpen())requestAnimationFrame(gridSize)});
// 모아보기가 떠 있는 동안 키는 뒤 편집 화면에 가지 않는다(안 보이는 개체가 지워지지 않게)
addEventListener('keydown',(e)=>{if(!gridOpen()||document.querySelector('dialog[open]'))return;e.stopImmediatePropagation();gridKey(e)},true);
