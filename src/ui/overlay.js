// 선택 상자·크기 손잡이
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/ui 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
// 좌표 변환은 여기 한 곳(계획 _docs/20261109_03 2번): 무대 안 좌표 → 덧씌움(#canvas 기준) 좌표 = 무대 위치 + 안쪽 좌표 × 배율(stageZoom, view-mode.js).
// 무대 안에서 잰 좌표가 CSS px의 몇 배로 보이는지. 크롬·파이어폭스는 1, 사파리(webkit)는 확대된 iframe 안 좌표를 배율로 한 번 더 나눠 돌려준다(1/배율, 2026-11-09 실측).
// 계산은 본체 H.rectK(input.js) 한 곳 — 배율 1일 때를 기준으로 삼아 덱 자체의 zoom은 1로 남긴다
function innerRectScale(){return H.rectK?H.rectK():1}
// 무대 안 좌표 1 → 바깥 화면 px. 크롬 = 배율, 사파리 = 배율²
// 문서는 배율이 문서 안(html zoom)에 있어 요소 좌표가 이미 화면 단위로 나온다 → 바깥 배율 1(계획 _docs/20261110_01 8번, 실측 spike-doczoom.mjs)
function stageFactor(){return outerZoom()/innerRectScale()}
function stageOrigin(){const f=$('#stage').getBoundingClientRect(),c=$('#canvas').getBoundingClientRect();return {ox:f.left-c.left,oy:f.top-c.top,z:stageFactor()}}
function toCanvas(r){const {ox,oy,z}=stageOrigin();return {left:ox+r.left*z,top:oy+r.top*z,width:r.width*z,height:r.height*z,right:ox+r.right*z,bottom:oy+r.bottom*z}}
// 덧씌움은 #canvas 전체를 덮으므로, 무대 칸(#stageWrap)의 보이는 영역 밖(노트 칸·회색 여백)에 그려진 것은 잘라 낸다
function clipOverlay(o){const w=$('#stageWrap'),c=$('#canvas').getBoundingClientRect(),r=w.getBoundingClientRect();const t=r.top-c.top+w.clientTop,l=r.left-c.left+w.clientLeft;o.style.clipPath=`inset(${Math.max(0,t)}px ${Math.max(0,c.width-(l+w.clientWidth))}px ${Math.max(0,c.height-(t+w.clientHeight))}px ${Math.max(0,l)}px)`}
function sync(){const o=$('#overlay');o.innerHTML='';if(!S.doc)return;clipOverlay(o);drawPins(o);
 if(cropSession?.image.isConnected){drawCrop(o);return}
 // 범위 선택 중인 사각형(본체 input.js의 S.marq, 무대 안 좌표)
 if(S.marq){const r=toCanvas(S.marq),m=document.createElement('div');m.className='marq';m.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;o.appendChild(m)}
 if(!S.sel.length)return;
 S.sel.forEach((e,idx)=>{if(!e.isConnected)return;const r=toCanvas(H.visRect(e));const b=document.createElement('div');b.className='box';b.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;o.appendChild(b);
  if(idx===0&&S.sel.length===1){if(!S.editing){const tag=document.createElement('div');tag.className='tag';const img=e.tagName==='IMG',shape=e.dataset.shape;tag.textContent=tt(img?'tag.image':shape?(['arrow','line'].includes(shape)?'ui.shapeMove':'ui.shapeText'):'tag.text');const top=r.top-28;tag.style.cssText=`left:${r.left}px;top:${top<2?r.bottom+6:top}px`;o.appendChild(tag);
    if(!e.closest('td,th'))for(const [n,x,y] of [['nw',0,0],['ne',1,0],['sw',0,1],['se',1,1],['e',1,.5]]){const h=document.createElement('div');h.className='hd';/* 손잡이는 요소 바깥에 둔다. 얇은 글자 줄의 클릭을 막지 않게 한다. */h.style.left=Math.max(0,Math.min(o.clientWidth-12,r.left+r.width*x+(x===1?2:-12)))+'px';h.style.top=Math.max(0,Math.min(o.clientHeight-12,r.top+r.height*y+(y===0?-12:y===1?2:-5)))+'px';h.style.cursor=n+'-resize';h.dataset.h=n;o.appendChild(h)}}}});}
// 크기 손잡이: 손잡이는 바깥 화면에서 끌므로 이동량을 「배율 × 덱 내부 배율」로 나눠 문서 안 거리로 바꾼다.
// 시작 폭·높이와 위치 고정 계산은 무대 안 좌표(요소의 보이는 위치 H.visRect, slides.js)와 덱 내부 배율(rz.s)로만 한다.
let rz=null;$('#overlay').addEventListener('pointerdown',(e)=>{const n=e.target.dataset&&e.target.dataset.h;if(!n)return;e.preventDefault();const el=S.sel[0],r=H.visRect(el),s=H.scaleOf(el);rz={n,el,x:e.clientX,y:e.clientY,w:r.width/s,h:r.height/s,s,k:s*stageFactor(),ratio:r.width/r.height,lx:0,ly:0,l:r.left,t:r.top};H.begin();$('#overlay').style.pointerEvents='auto';});
addEventListener('pointermove',(e)=>{if(!rz)return;const dx=(e.clientX-rz.x)/rz.k,dy=(e.clientY-rz.y)/rz.k;let w=rz.w,h=rz.h,mx=0,my=0;if(rz.n.includes('e'))w=rz.w+dx;if(rz.n.includes('w')){w=rz.w-dx;mx=dx}if(rz.n.includes('s'))h=rz.h+dy;if(rz.n.includes('n')){h=rz.h-dy;my=dy}
 if(rz.el.tagName==='IMG'&&rz.n.length===2){h=w/rz.ratio;if(rz.n.includes('n'))my=rz.h-h}
 H.resizeTo(rz.el,Math.max(8,w),rz.n==='e'?null:Math.max(8,h),mx-rz.lx,my-rz.ly);rz.lx=mx;rz.ly=my;if(!/[nw]/.test(rz.n)){const q=H.visRect(rz.el),ax=(rz.l-q.left)/rz.s,ay=(rz.t-q.top)/rz.s;if(Math.abs(ax)>.5||Math.abs(ay)>.5)H.moveBy([rz.el],ax,ay);}sync();});
addEventListener('pointerup',()=>{if(!rz)return;const el=rz.el;rz=null;$('#overlay').style.pointerEvents='';H.end(tt('op.resize'),[el]);sync();});

let cropSession=null,cropDrag=null;
function startCrop(image){
 if(cropSession)endCrop(true);
 cropSession={image,insets:H.cropInsets(image)};$('#bCrop').setAttribute('aria-pressed','true');sync();
}
function endCrop(save){
 if(!cropSession)return;
 const {image,insets}=cropSession;cropSession=cropDrag=null;
 $('#bCrop').setAttribute('aria-pressed','false');
 if(save&&image.isConnected)H.cropPicture(image,insets);
 sync();
}
function cropKey(event){
 if(!cropSession||!['Escape','Enter'].includes(event.key))return false;
 event.preventDefault();event.stopPropagation();endCrop(event.key==='Enter');return true;
}
addEventListener('keydown',cropKey,true);
addEventListener('pointerdown',event=>{
 if(cropSession&&!event.target.closest('[data-crop-edge],#bCrop'))endCrop(true);
},true);
function drawCrop(overlay){
 const r=toCanvas(cropSession.image.getBoundingClientRect()),[t,e,b,l]=cropSession.insets;
 const left=r.left+r.width*l/100,right=r.right-r.width*e/100,top=r.top+r.height*t/100,bottom=r.bottom-r.height*b/100;
 const border=document.createElement('div');border.className='crop-border';
 border.style.cssText=`left:${left}px;top:${top}px;width:${right-left}px;height:${bottom-top}px`;overlay.append(border);
 for(const [edge,x,y] of [['nw',left,top],['n',(left+right)/2,top],['ne',right,top],['e',right,(top+bottom)/2],
  ['se',right,bottom],['s',(left+right)/2,bottom],['sw',left,bottom],['w',left,(top+bottom)/2]]){
  const grip=document.createElement('div');grip.className='crop-grip';grip.dataset.cropEdge=edge;
  grip.style.cssText=`left:${x}px;top:${y}px;cursor:${edge}-resize`;overlay.append(grip);
 }
}
$('#overlay').addEventListener('pointerdown',event=>{
 const edge=event.target.dataset.cropEdge;if(!cropSession||!edge)return;
 event.preventDefault();event.stopPropagation();
 const box=toCanvas(cropSession.image.getBoundingClientRect());
 cropDrag={id:event.pointerId,edge,x:event.clientX,y:event.clientY,box,base:cropSession.insets.slice()};
 $('#overlay').setPointerCapture(event.pointerId);
});
addEventListener('pointermove',event=>{
 if(!cropDrag||event.pointerId!==cropDrag.id)return;
 const d=cropDrag;const [t,r,b,l]=d.base;
 const x=(event.clientX-d.x)*100/d.box.width,y=(event.clientY-d.y)*100/d.box.height;
 const clamp=(v,max)=>Math.round(Math.max(0,Math.min(v,max))*10)/10;
 cropSession.insets=[d.edge.includes('n')?clamp(t+y,98-b):t,d.edge.includes('e')?clamp(r-x,98-l):r,
  d.edge.includes('s')?clamp(b-y,98-t):b,d.edge.includes('w')?clamp(l+x,98-r):l];
 sync();
});
for(const name of ['pointerup','pointercancel'])addEventListener(name,event=>{if(cropDrag?.id===event.pointerId)cropDrag=null});

// 무대 바깥에서 틀 안으로 끌 때도 안쪽 범위 선택과 같은 좌표·선택 규칙을 사용한다.
const marginStage = $('#stageWrap');
let marginSelect = null;
function marginPoint(event) {
 const f=$('#stage').getBoundingClientRect(),z=stageFactor();
 return [(event.clientX-f.left)/z,(event.clientY-f.top)/z];
}
marginStage.addEventListener('pointerdown',event=>{
 if(event.target!==marginStage||event.button!==0||!S.doc||S.mode==='view'||S.mode==='comment'||H.isDoc())return;
 H.finishText();const previous=event.shiftKey?S.sel.slice():[];
 marginSelect={id:event.pointerId,start:marginPoint(event),previous,x:event.clientX,y:event.clientY};
 marginStage.setPointerCapture(event.pointerId);
});
marginStage.addEventListener('pointermove',event=>{
 if(!marginSelect||event.pointerId!==marginSelect.id)return;
 if(!S.marq&&Math.abs(event.clientX-marginSelect.x)+Math.abs(event.clientY-marginSelect.y)<4)return;
 S.marq=H.boxOf(...marginSelect.start,...marginPoint(event));sync();
});
for(const name of ['pointerup','pointercancel'])marginStage.addEventListener(name,event=>{
 if(!marginSelect||event.pointerId!==marginSelect.id)return;
 const r=S.marq,previous=marginSelect.previous;
 marginSelect=null;S.marq=null;
 if(name==='pointerup')H.setSel(r?[...new Set([...previous,...H.inBox(r)])]:previous);
 else sync();
});
