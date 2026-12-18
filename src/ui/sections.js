// 섹션과 틈 메뉴는 두 미리보기 문서의 장 카드에 붙는다.
const sectionFolded = new Set();
let thumbMenu=null, pendingSectionName=null, thumbScroll=null;
function sectionButton(doc,label,className,text){
 const button=doc.createElement('button');button.type='button';button.className=className;
 button.setAttribute('aria-label',label);button.title=label;if(text)button.textContent=text;return button;
}
function closeSectionMenu(restore=false){
 if(!thumbMenu)return;
 const {menu,anchor}=thumbMenu;thumbMenu=null;menu.remove();
 anchor.setAttribute('aria-expanded','false');if(restore&&anchor.isConnected)anchor.focus();
}
addEventListener('pointerdown',e=>{if(thumbMenu&&!thumbMenu.menu.contains(e.target))closeSectionMenu()});
addEventListener('resize',()=>closeSectionMenu());
function showSectionMenu(frame,anchor,actions,note,keyboard=false){
 closeSectionMenu();document.querySelectorAll('.menu.open').forEach(el=>el.classList.remove('open'));
 const menu=document.createElement('div');menu.className='menu open section-popup';
 menu.setAttribute('role','menu');
 for(const {label,action,icon,disabled,danger} of actions){
  const button=sectionButton(document,label,'mi'+(danger?' dg':''));button.disabled=!!disabled;
  button.setAttribute('role','menuitem');
  if(icon)button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icon+'"/></svg>';
  button.append(document.createTextNode(label));
  button.onclick=()=>{closeSectionMenu();action()};menu.append(button);
 }
 if(note){const tip=document.createElement('div');tip.className='mh';tip.textContent=note;menu.append(tip)}
 document.body.append(menu);
 const f=frame.getBoundingClientRect(),a=anchor.getBoundingClientRect();
 menu.style.left=Math.min(f.right+6,innerWidth-menu.offsetWidth-8)+'px';
 menu.style.top=Math.max(8,Math.min(f.top+a.top,innerHeight-menu.offsetHeight-8))+'px';
 anchor.setAttribute('aria-expanded','true');thumbMenu={menu,anchor};
 menu.addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeSectionMenu(true)}
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   const choices=[...menu.querySelectorAll('button:not(:disabled)')];if(!choices.length)return;
   const i=choices.indexOf(document.activeElement),step=event.key==='ArrowDown'?1:-1;
   choices[i<0?0:(i+step+choices.length)%choices.length].focus();event.preventDefault();
  }
 });
 if(keyboard)menu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
 else {menu.tabIndex=-1;menu.focus({preventScroll:true})}
}
function editSectionHeading(header,group){
 const label=header.querySelector('.he-section-name'),doc=header.ownerDocument,input=doc.createElement('input');
 input.setAttribute('aria-label',tt('ui.sectionRename'));input.value=group.title||'';
 label.replaceWith(input);input.focus({preventScroll:true});input.select();
 let settled=false;
 function finish(commit){
  if(settled)return;settled=true;
  if(commit&&input.value.trim()!==group.title)H.sectionOp('name',group.id,input.value);
  else if(input.isConnected)input.replaceWith(label);
 }
 input.addEventListener('blur',()=>finish(true));
 input.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(e.key==='Enter')}});
}
function drawSections(frame,grid=false){
 const doc=frame.contentDocument,wrap=doc?.getElementById('he-wrap');
 if(!wrap||H.isDoc()||!H.slides().length)return;
 if(!doc.getElementById('he-section-style')){
  const style=doc.createElement('style');style.id='he-section-style';style.textContent=`
   .he-section{grid-column:1/-1;min-width:0;display:flex;align-items:center;gap:5px;padding:6px 4px;color:#292321;font:600 12px/1.3 Pretendard,-apple-system,sans-serif;border-radius:4px}
   .he-section:has(button[aria-expanded=true].he-section-more){outline:1px solid #ff5b14}
   .he-section-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}
   .he-section small{margin-left:auto;white-space:nowrap;color:#5a514a}
   .he-section button{flex:none;padding:0 2px;border:0;background:transparent;color:inherit;cursor:pointer}
   .he-section input{width:0;min-width:0;flex:1;padding:3px 2px;border:1px solid #ff5b14;border-radius:3px;color:#16110e;font:inherit}
   .he-card[hidden]{display:none}
   .he-gap{position:absolute;left:calc(var(--he-number-width) + 10px);top:-14px;width:calc(var(--he-preview-width) - 12px);height:21px;display:grid;place-items:center;background:none;border:0;padding:0;z-index:1;cursor:pointer;color:#16110e}
   .he-gap.he-gap-after{top:auto;bottom:-14px}
   .he-gap:before{content:"";position:absolute;left:0;right:0;top:50%;height:2px;background:#ff5b14}
   .he-gap svg{position:relative;width:21px;height:21px;background:white;border:1.5px solid #ff5b14;border-radius:50%;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;box-sizing:border-box}
   .he-gap:not(:hover):not(:focus-visible):not([aria-expanded=true]) :is(svg),.he-gap:not(:hover):not(:focus-visible):not([aria-expanded=true]):before{visibility:hidden}
   .he-reordering .he-gap{display:none}
   .he-insert-above:before,.he-insert-below:after{content:"";position:absolute;height:3px;left:0;right:0;background:#1c60ef;border-radius:3px;pointer-events:none}
   .he-insert-above:before{top:-6px}.he-insert-below:after{bottom:-6px}
  `;doc.head.append(style);
 }
 const groups=H.sections(), slides=H.slides();
 const cards=[...wrap.querySelectorAll('.he-card')];
 const idOf=(s)=>s.dataset.slideId||s.dataset.sectionSlide||s.getAttribute(H.ID);
 const byId=new Map(slides.map((slide,i)=>[idOf(slide),cards[i]]));
 wrap.querySelectorAll('.he-section,.he-gap').forEach(el=>el.remove());
 cards.forEach((card)=>{card.hidden=false;card.draggable=!S.live});
 for(const [index,group] of groups.entries()){
  const members=group.ids.map(id=>byId.get(id)).filter(Boolean);
  const first=members[0]||byId.get(group.before);
  const head=doc.createElement('div');head.className='he-section';
  const name=doc.createElement('span');name.className='he-section-name';name.textContent=group.title||tt('ui.sectionDefault');name.title=name.textContent;
  const count=doc.createElement('small');count.textContent=tt('ui.sectionCount',{n:members.length});
  const collapsed=sectionFolded.has(group.id);
  const toggle=sectionButton(doc,tt('ui.sectionToggle'),'he-section-toggle',collapsed?'▸':'▾');
  toggle.setAttribute('aria-expanded',String(!collapsed));
  const more=sectionButton(doc,tt('ui.sectionMenu'),'he-section-more','⋯');
  more.disabled=!!S.live;more.setAttribute('aria-haspopup','menu');more.setAttribute('aria-expanded','false');
  head.append(toggle,name,count,more);
  if(first)first.before(head);else wrap.append(head);
  members.forEach((card)=>card.hidden=collapsed);
  toggle.onclick=()=>{if(collapsed)sectionFolded.delete(group.id);else sectionFolded.add(group.id);drawSections(frame,grid)};
  const openHeading=event=>{
   if(more.disabled)return;
   event.stopPropagation();
   const dest=groups[index-1]||groups[index+1];
   const fold=(open)=>{for(const item of groups){if(open)sectionFolded.delete(item.id);else sectionFolded.add(item.id)}drawSections(frame,grid)};
   showSectionMenu(frame,more,[
    {label:tt('ui.sectionRename'),action:()=>editSectionHeading(head,group)},
    {label:tt('ui.sectionUp'),disabled:index===0,action:()=>H.sectionOp('shift',group.id,-1)},
    {label:tt('ui.sectionDown'),disabled:index===groups.length-1,action:()=>H.sectionOp('shift',group.id,1)},
    {label:tt('ui.sectionCollapseAll'),action:()=>fold(false)},{label:tt('ui.sectionExpandAll'),action:()=>fold(true)},
    {label:tt('ui.sectionDelete'),danger:true,action:()=>{sectionFolded.delete(group.id);H.sectionOp('remove',group.id)}},
   ],dest&&members.length?tt('ui.sectionMerge',{n:members.length,name:dest.title||tt('ui.sectionDefault')}):tt('ui.sectionKeep'),event.detail===0);
  };
  more.onclick=openHeading;name.onclick=openHeading;
  if(!grid&&pendingSectionName===group.id){pendingSectionName=null;requestAnimationFrame(()=>{if(head.isConnected)editSectionHeading(head,group)})}
 }
 if(grid||S.live)return;
 function addGap(parent,index,bottom=false){
  const gap=sectionButton(doc,tt('ui.gapMenu'),'he-gap'+(bottom?' he-gap-after':''));
  gap.setAttribute('aria-haspopup','menu');gap.setAttribute('aria-expanded','false');
  gap.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8h8m-4-4v8"/></svg>';
  parent.append(gap);
  gap.onclick=event=>{
   event.stopPropagation();
   showSectionMenu(frame,gap,[
    {label:tt('ui.sectionAdd'),icon:'M3 5h18M4 9h8v9H4zm12 6h6m-3-3v6',action:()=>{const id=H.newSectionId();pendingSectionName=id;H.sectionOp('section',index,id)}},
    {label:tt('ui.slideAdd'),icon:'M3 5h18v14H3zm6 7h6m-3-3v6',action:()=>H.sectionOp('slide',index)},
   ],null,event.detail===0);
  };
 }
 cards.forEach((card,n)=>{if(!card.hidden)addGap(card,n)});
 if(cards.length&&!cards.at(-1).hidden)addGap(cards.at(-1),cards.length,true);
}
function setupThumbDrag(doc){
 let dragged=null;
 const clear=()=>doc.querySelectorAll('.he-insert-above,.he-insert-below').forEach(el=>el.classList.remove('he-insert-above','he-insert-below'));
 const cardOf=(event)=>event.target.closest('.he-card');
 doc.addEventListener('dragstart',e=>{
  if(S.live||e.target.closest('.he-gap')){e.preventDefault();return}
  const card=cardOf(e);if(!card)return;
  closeSectionMenu();dragged=card;doc.body.classList.add('he-reordering');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',card.dataset.i);
 });
 const finish=()=>{clear();dragged=null;doc.body.classList.remove('he-reordering')};
 doc.addEventListener('dragend',finish);
 const below=(card,e)=>e.clientY>(card.getBoundingClientRect().top+card.getBoundingClientRect().bottom)/2;
 doc.addEventListener('dragover',e=>{const card=cardOf(e);if(!dragged||!card){clear();return}e.preventDefault();clear();card.classList.add(below(card,e)?'he-insert-below':'he-insert-above')});
 doc.addEventListener('drop',e=>{
  const card=cardOf(e);if(!dragged||!card){finish();return}
  e.preventDefault();const from=Number(dragged.dataset.i),gap=Number(card.dataset.i)+Number(below(card,e));
  finish();const to=from<gap?gap-1:gap;if(to!==from)H.sectionReorder(from,to);
 });
}

