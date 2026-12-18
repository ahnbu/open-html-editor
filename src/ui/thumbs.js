// 장 미리보기 문서와 왼쪽 목록
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/ui 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
// 덱의 서체·색을 그대로 쓴 장 미리보기 문서를 만든다. 덱 코드는 넣지 않는다.
const deckCss=()=>[...S.doc.querySelectorAll('style,link[rel=stylesheet]')].filter((e)=>e.id!=='he-style').map((e)=>e.outerHTML).join('');
const slideWH=()=>{const l=H.slides();return [(l[0]&&l[0].offsetWidth)||1280,(l[0]&&l[0].offsetHeight)||720]};
// 장 복사본: 편집 표시와 덱 코드를 뺀다
function cloneSec(s,doc){const c=doc?doc.importNode(s,true):s.cloneNode(true);c.classList.remove('he-cur');c.removeAttribute('data-he-sel');c.querySelectorAll('[data-he-sel],script,[contenteditable]').forEach((x)=>{if(x.localName==='script')x.remove();else{x.removeAttribute('data-he-sel');x.removeAttribute('contenteditable')}});return c}
// 덱이 장을 숨기거나 옮겨 둔 것을 풀고 한 장을 원래 크기로 그린다(축소는 바깥 .he-z가 한다)
// 이름·구조로 못 찾아 모양으로 알아본 장(S.units, div.page 등)은 보이는 장의 배치(flex·grid)를 그대로 쓴다
const unitDisplay=()=>{const e=S.units&&H.slides().find((s)=>S.win.getComputedStyle(s).display!=='none');return e?S.win.getComputedStyle(e).display:'block'};
const zCss=(W,Hh)=>'.he-z{display:block;transform-origin:0 0;position:absolute;left:0;top:0}.he-z:not(.he-doc)>*{display:'+unitDisplay()+'!important;visibility:visible!important;opacity:1!important;position:relative!important;left:0!important;top:0!important;transform:none!important;width:'+W+'px!important;height:'+Hh+'px!important;animation:none!important;transition:none!important}.he-z [data-step],.he-z [data-exit],.he-z .fragment{opacity:1!important;visibility:visible!important}.he-z.he-doc>*{width:100%!important;height:100%!important;margin:0!important;position:relative!important;left:0!important;top:0!important;transform:none!important}';
// 미리보기 틀은 덱 코드를 돌리지 않는다. 장 속 onerror 같은 인라인 코드와 전송 통로도 막는다.
const baseTag=()=>'<meta http-equiv="Content-Security-Policy" content="script-src \'none\'; connect-src \'none\'; form-action \'none\'">'+(S.server&&S.baseHref?'<base href="'+S.baseHref+'">':'');
function miniCards(width,drag,W,Hh,list=H.slides(),withContent=true){
 // 문서(쪽·구역)는 덩어리마다 크기가 달라 카드 높이를 제각각 둔다. 아주 긴 구역은 앞부분만 보인다.
 const doc=H.isDoc();
 // 숨긴 장은 흐리게 그리고 「숨김」을 붙인다
 return list.map((s,i)=>{const w=doc?(s.offsetWidth||W):W,h=doc?(s.offsetHeight||Hh):Hh,kk=width/w,ch=Math.min(Math.round(h*kk),doc?Math.round(width*1.6):99999);return '<div class="he-card'+(s.hasAttribute('data-deck-skip')?' skip':'')+'" data-i="'+i+'"'+(drag?' draggable="true"':'')+'><div class="he-num">'+(i+1)+'</div><div class="he-mini" style="width:'+width+'px;height:'+ch+'px"><div class="he-z'+(doc?' he-doc':'')+'" style="width:'+w+'px;height:'+h+'px;transform:scale('+kk+')">'+(withContent?cloneSec(s).outerHTML:'')+'</div><span class="he-skip">'+tt('side.hidden')+'</span></div></div>'}).join('');
}
function fillMiniGrid(wrap,width,W,Hh){
 const dd=wrap.ownerDocument,list=H.slides(),template=dd.createElement('template');
 template.innerHTML=miniCards(width,!S.live,W,Hh,list,false);
 template.content.querySelectorAll('.he-z').forEach((z,i)=>z.append(cloneSec(list[i],dd)));
 wrap.append(template.content)
}
function miniDoc(width,cols,drag,grid=false){if(!H.slides().length)return'';const [W,Hh]=slideWH(),k=width/W;
 const css=deckCss();
 const cards=grid?'':miniCards(width,drag,W,Hh);
 const digits=String(H.slides().length).length,numberWidth=Math.max(16,8+digits*6);
 const gridCss=grid?'<style>html:root{overflow:hidden scroll!important;scrollbar-gutter:stable}#he-wrap .he-mini{box-sizing:border-box}</style>':'';
 // 덱의 같은 이름 클래스(.card 등)가 틀에 입혀지지 않게 he- 접두사를 쓰고, 덱이 막아 둔 스크롤을 푼다.
 // 로컬 모드에서는 덱의 서체·그림 경로가 /deck/ 기준이다. 미리보기 틀에도 같은 기준을 준다.
 const listCss=grid?'':'<style>html:root{overflow:hidden auto!important}html:root>body{overflow:visible!important}'
  +'#he-wrap{--he-number-width:'+numberWidth+'px;--he-preview-width:'+width+'px;'
  +'grid-template-columns:calc(var(--he-number-width) + 4px + var(--he-preview-width))}'
  +'#he-wrap .he-mini{box-sizing:border-box}</style>';
 return '<!doctype html><html><head><meta charset="utf-8">'+baseTag()+css+gridCss+'<style>html,body{margin:0!important;padding:0!important;background:#F6F4F1!important;overflow:auto!important;height:auto!important;min-height:100%;width:auto!important;display:block!important}#he-wrap{display:grid;grid-template-columns:repeat('+cols+',max-content);gap:'+(cols>1?16:10)+'px;padding:'+(cols>1?'18px':grid?'10px':'10px 2px')+';justify-content:center}.he-card{display:grid;grid-template-columns:'+(cols>1?'1fr':'var(--he-number-width, '+numberWidth+'px) 1fr')+';gap:4px;cursor:pointer}.he-num{display:block;text-align:right;white-space:nowrap;overflow-wrap:normal;word-break:normal;color:#5A5570;font:600 12px/1.3 Pretendard,-apple-system,sans-serif}.he-mini{display:block;position:relative;overflow:hidden;background:#fff;border:1px solid #E0E0E5;border-radius:2px;content-visibility:auto;contain-intrinsic-size:'+width+'px '+Math.round(Hh*k)+'px}.he-mini *{pointer-events:none!important}'+zCss(W,Hh)+'.he-card.cur .he-mini{outline:2px solid #FF5B14;outline-offset:1px}.he-card{position:relative}.he-card.ins-l::before,.he-card.ins-r::after{content:"";position:absolute;top:0;bottom:0;width:4px;border-radius:2px;background:#FF5B14;pointer-events:none}.he-card.ins-l::before{left:-10px}.he-card.ins-r::after{right:-10px}.he-card[draggable]{cursor:grab}.he-skip{display:none}.he-card.skip .he-z{opacity:.35}.he-card.skip .he-skip{display:block;position:absolute;right:3px;top:3px;padding:2px 6px;border-radius:4px;background:#16110E;color:#fff;font:700 11px/1.3 Pretendard,-apple-system,sans-serif}</style>'+listCss+'</head><body><div id="he-wrap">'+cards+'</div></body></html>'}
function loadThumbs(){const f=$('#thumbs');f.onload=()=>{const dd=f.contentDocument;
 if(!dd?.getElementById('he-wrap'))return;
 dd.addEventListener('click',(e)=>{const target=e.target.closest('.he-card');if(e.target.closest('button,input'))return;closeSectionMenu();if(target){const i=+target.dataset.i;H.goTo(i).then(()=>{if(H.isDoc())flashUnit(i)})}});
 dd.addEventListener('keydown',(e)=>{if(e.key==='Escape')closeSectionMenu(true);if(!e.target.matches('input')&&(e.metaKey||e.ctrlKey)&&['KeyZ','KeyY'].includes(e.code)){e.preventDefault();if(e.shiftKey||e.code==='KeyY')H.redo();else H.undo()}});
 dd.addEventListener('scroll',()=>closeSectionMenu(),{capture:true,passive:true});
 drawSections(f);setupThumbDrag(dd);markThumb();
 if(thumbScroll!==null){dd.scrollingElement.scrollTop=thumbScroll;thumbScroll=null}
 };f.srcdoc=miniDoc(H.isDoc()?118:110,1,false)}
// 문서에서 구역 카드로 이동하면 그 구역에 1초 주황 테두리를 보인다(계획 _docs/20261110_01 2번). 덧씌움 칸(#canvas)에 그리므로 문서·저장본은 손대지 않는다.
let flashEl=null,flashT=0;
function flashUnit(i){const s=H.slides()[i];if(!s)return;if(!flashEl){flashEl=document.createElement('div');flashEl.id='unitFlash';$('#canvas').appendChild(flashEl)}
 const r=toCanvas(s.getBoundingClientRect()),w=$('#stageWrap').getBoundingClientRect(),c=$('#canvas').getBoundingClientRect(),bottom=w.bottom-c.top;
 flashEl.style.cssText='left:'+r.left+'px;top:'+Math.max(r.top,w.top-c.top)+'px;width:'+r.width+'px;height:'+Math.max(0,Math.min(r.bottom,bottom)-Math.max(r.top,w.top-c.top))+'px';
 flashEl.classList.remove('on');void flashEl.offsetWidth;flashEl.classList.add('on');clearTimeout(flashT);flashT=setTimeout(()=>flashEl.classList.remove('on'),1000)}
function markThumb(){const n=H.slides().length;$('#pos').textContent=n?(S.cur+1)+' / '+n:'';const dd=$('#thumbs').contentDocument;if(!dd||!dd.getElementById('he-wrap'))return;const l=H.slides();dd.querySelectorAll('.he-card').forEach((c,i)=>{c.classList.toggle('cur',i===S.cur);c.classList.toggle('skip',!!l[i]&&l[i].hasAttribute('data-deck-skip'));const b=c.querySelector('.he-skip');if(b)b.textContent=tt('side.hidden')});const c=dd.querySelectorAll('.he-card')[S.cur];if(c)c.scrollIntoView({block:'nearest'})}
function moveMiniCard(doc,from,to){
 let cards=doc?.querySelectorAll('.he-card');
 if(!cards?.[from]||!cards[to])return;
 if(from<to)cards[to].after(cards[from]);else cards[to].before(cards[from]);
 cards=doc.querySelectorAll('.he-card');
 const list=H.slides();
 for(let i=Math.min(from,to);i<=Math.max(from,to);i++){
  const card=cards[i];card.dataset.i=i;card.querySelector('.he-num').textContent=i+1;
  card.classList.toggle('cur',i===S.cur);card.classList.toggle('skip',list[i].hasAttribute('data-deck-skip'))
 }
}
const thumbTimers=new Map();
function refreshThumb(){
 const sec=H.slides()[S.cur];if(!sec)return;
 clearTimeout(thumbTimers.get(sec));
 thumbTimers.set(sec,setTimeout(()=>{
  thumbTimers.delete(sec);
  const index=H.slides().indexOf(sec);if(index<0)return;
  const docs=[$('#thumbs').contentDocument,gridSource===S.doc?gridDoc():null];
  for(const doc of docs){
   const card=doc?.querySelectorAll('.he-card')[index];
   if(!card)continue;
   card.classList.toggle('skip',sec.hasAttribute('data-deck-skip'));
   card.querySelector('.he-z').innerHTML=cloneSec(sec).outerHTML
  }
 },300))
}
