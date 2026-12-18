// 문서에 저장되는 섹션과 장 소속. 장별 속성은 다른 도구가 읽을 수 있게 남긴다.
const SECTION_LAYOUT = 'he-section-layout';
const NEW_SLIDE = /^sl-added-[a-f0-9-]+$/;
const freshId = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
const sectionKey = (slide) => slide.dataset.slideId || slide.dataset.sectionSlide || slide.getAttribute(ID);
function sectionData(doc, list) {
  let saved;
  try { saved = JSON.parse(doc.getElementById(SECTION_LAYOUT)?.textContent || 'null'); } catch {}
  const keys = new Set(list.map(sectionKey));
  if (Array.isArray(saved)) {
    const bySlide = new Map(list.map((slide) => [sectionKey(slide), slide.dataset.sectionId]));
    const result = saved.filter((group) => group && typeof group.id === 'string'
      && typeof group.title === 'string' && Array.isArray(group.ids))
      .map((group) => ({ id: group.id, title: group.title, before: group.before ?? null,
        ids: list.map(sectionKey).filter((id) => bySlide.get(id) === group.id || (!bySlide.get(id) && group.ids.includes(id))) }));
    if (new Set(result.flatMap((group) => group.ids)).size === keys.size && result.length) return result;
  }
  const groups = [];
  for (const slide of list) {
    const last = groups.at(-1);
    const raw = slide.dataset.sectionId || slide.dataset.chapter || '';
    const title = slide.dataset.section || slide.dataset.chapter || '';
    if (last && last.source === raw) last.ids.push(sectionKey(slide));
    else groups.push({ id: slide.dataset.sectionId || (raw ? 'chapter-'+groups.length : 'default'), source:raw,
      title, ids:[sectionKey(slide)], before:null });
  }
  return groups.map(({source,...item}) => item);
}
function putSectionData(doc, slides, groups, automatic=false) {
  const byId = new Map(groups.flatMap((group) => group.ids.map((id) => [id, group])));
  slides.forEach((slide) => {
    const key = sectionKey(slide), group = byId.get(key);
    if (!group) return;
    if (!slide.dataset.slideId) slide.dataset.sectionSlide = key;
    slide.dataset.sectionId = group.id;
    slide.dataset.section = group.title;
  });
  let layout = doc.getElementById(SECTION_LAYOUT);
  if (!layout) {
    layout = doc.createElement('script');layout.id = SECTION_LAYOUT;layout.type = 'application/json';doc.head.appendChild(layout);
  }
  layout.textContent = JSON.stringify(groups).replace(/</g,'\\u003c');
  if(automatic)layout.dataset.layoutMode='automatic';
  else delete layout.dataset.layoutMode;
}
function sectionOp(action,value,extra) {
  if (S.live || isDoc()) return;
  return docOp(T('ui.sectionMenu'), (doc,list,current) => {
    const sections = sectionData(doc,list), keys = list.map(sectionKey);
    const at = sections.findIndex((group) => group.id === value);
    const same = sections[at];
    let target = current;
    if (action === 'name' && same) same.title = String(extra).trim();
    if (action === 'remove' && same) {
      const dest = sections[at-1] || sections[at+1];
      if (dest) {
        dest.ids = keys.filter((id) => same.ids.includes(id) || dest.ids.includes(id));
        sections.splice(at,1);
      } else sections.splice(0,1,{id:'default',title:'',ids:keys,before:null});
    }
    if (action === 'shift' && same && sections[at + extra]) {
      const next = sections[at+extra], order = new Map(list.map((slide,i)=>[keys[i],slide]));
      if (same.ids.length && next.ids.length) {
        const anchor = order.get(extra<0?next.ids[0]:next.ids.at(-1));
        for (const id of (extra<0?same.ids:same.ids.slice().reverse())) {
          const slide = order.get(id);
          if(extra<0)anchor.before(slide);else anchor.after(slide);
        }
      }
      [sections[at],sections[at+extra]]=[sections[at+extra],sections[at]];
      target = [...list[0].parentElement.children].filter((item)=>list.includes(item)).indexOf(list[current]);
    }
    if (action === 'section' || action === 'slide') {
      const prev = keys[value-1], after = keys[value];
      const left = sections.find((group)=>group.ids.includes(prev));
      const right = sections.find((group)=>group.ids.includes(after));
      const empty = sections.find((group)=>!group.ids.length&&group.before===(after??null));
      if (action === 'section') {
        const insertAt = left ? sections.indexOf(left)+1 : Math.max(0,sections.indexOf(right));
        const tail = left&&left===right ? left.ids.splice(left.ids.indexOf(after)) : [];
        sections.splice(insertAt,0,{id:extra,title:T('ui.sectionNew'),ids:tail,before:after??null});
      } else {
        const ref=list[value]||list.at(-1);if(!ref)return current;
        const slide = doc.createElement(ref.localName);
        slide.className=ref.className;
        slide.classList.remove(...shownMarks(ref,list));
        const id = 'sl-added-'+freshId();
        if (S.course) {
          slide.id=id;slide.dataset.slideId=id;slide.dataset.slug=id;
          slide.className='slide t-canvas';slide.dataset.oheNewSlide='1';
          slide.innerHTML='<div class="s-body"></div>';
        } else slide.dataset.sectionSlide=id;
        if(value<list.length)ref.before(slide);else ref.after(slide);
        const dest=empty||left||right;
        if(dest){
          const i=prev?dest.ids.indexOf(prev)+1:0;
          dest.ids.splice(i,0,id);
          dest.before=null;
        }
        list.splice(value,0,slide);target=value;
      }
    }
    // 빈 머리글의 위치는 편집 화면에서 바로 뒤에 오는 첫 장에 맞춘다.
    sections.forEach((group,i)=>{
      if(group.ids.length)group.before=null;
      else group.before=sections.slice(i+1).find((next)=>next.ids.length)?.ids[0]??null;
    });
    putSectionData(doc,list,sections);
    return target<0?current:target;
  });
}
function sectionReorder(from,to,count=1) {
  const layout=S.orig.getElementById(SECTION_LAYOUT);
  const model=S.course?.orderModel;
  const predict=S.course?.predictOrder;
  const automatic = predict && model && !model.explicitSections
    && (!layout || layout.dataset.layoutMode==='automatic');
  if (count===1 && S.course && !automatic && !layout) {
    const list=slides(),fromKey=list[from]&&sectionKey(list[from]),toKey=list[to]&&sectionKey(list[to]);
    if (sectionData(S.orig,list).some(group=>group.ids.includes(fromKey)&&group.ids.includes(toKey))) return reorderSlides(from,to);
  }
  return docOp(T('op.slideOrder'), (doc,list,current)=>{
    if (!list[from] || !list[from+count-1] || to<0 || to>list.length-count || from===to) return current;
    const groups=sectionData(doc,list), ordered=list.slice(), moved=ordered.splice(from,count);
    const anchor=ordered[to];
    if(count===1)putSlide(list,from,to);
    else if (list.every(slide=>slide.parentElement===list[0].parentElement)) {
      const parent=list[0].parentElement;
      const after=ordered.at(-1)?.nextSibling;
      for(const slide of moved)parent.insertBefore(slide,anchor||after);
    } else return current;
    ordered.splice(to,0,...moved);
    if (automatic) {
      const keys = new Set(ordered.map(sectionKey));
      const groups = new Map();
      for (const entry of predict(model,[...keys])) {
        if (!keys.has(entry.id)) continue;
        const id=entry.chapterId || 'chapter-'+entry.chapterIdx;
        if (!groups.has(id)) groups.set(id,{id,title:entry.chapterTitle||'',ids:[],before:null});
        groups.get(id).ids.push(entry.id);
      }
      putSectionData(doc,ordered,[...groups.values()],true);
      return ordered.indexOf(list[current]);
    }
    const neighbor=(slide)=>slide&&groups.find((g)=>g.ids.includes(sectionKey(slide)));
    const before=neighbor(ordered[to-1]),after=neighbor(ordered[to+count]);
    for(const slide of moved){
      const id=sectionKey(slide),previousGroup=neighbor(slide);
      const destination=S.course&&before!==after&&(before===previousGroup||after===previousGroup)
        ? previousGroup : before||after||previousGroup;
      if(previousGroup===destination)continue;
      previousGroup.ids=previousGroup.ids.filter((key)=>key!==id);
      destination.ids.push(id);
    }
    const pos=new Map(ordered.map((slide,i)=>[sectionKey(slide),i]));
    for(const group of groups)group.ids.sort((a,b)=>pos.get(a)-pos.get(b));
    groups.sort((a,b)=>(pos.get(a.ids[0]||a.before)??Infinity)-(pos.get(b.ids[0]||b.before)??Infinity));
    putSectionData(doc,ordered,groups);
    return ordered.indexOf(list[current]);
  });
}
Object.assign(api,{
  sections:()=> S.doc&&!isDoc()?sectionData(S.orig,slides()):[],
  sectionOp,sectionReorder,newSectionId:()=> 'section-'+freshId()
});
