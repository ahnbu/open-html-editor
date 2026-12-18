// 본체가 부르는 화면 함수(HEUI)
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/ui 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
window.HEUI={
 onPresent(w,course,index){pvOpen(w,course,index)},
 onCourseAt(i,step){pvAt=i;pvStage=step;pvRender()},
 onEsc(){setCommentMode(false)},
 beforeSlideOp(){closePop();closeSectionMenu();thumbScroll=$('#thumbs').contentDocument?.scrollingElement?.scrollTop??null},
 onComments(id){comments();if(id)openPop(id);H.draftSoon();if(S.commentChanged)H.markBuildEdit()},
 onAiProgress(st){msg(tt('msg.aiProgress',{sec:st.elapsed?tt('msg.sec',{n:Math.round(st.elapsed/1000)}):'',note:st.note?' · '+st.note:''}),true)},
 askName(n){return new Promise((res)=>{const d=$('#dlgName');$('#nameIn').value=n.replace(/\.html?$/i,'');d.onclose=()=>res(d.returnValue==='go'?$('#nameIn').value:null);d.showModal()})},
 askConflict(){return new Promise((res)=>{const d=$('#dlgConflict');d.onclose=()=>res(d.returnValue||'no');d.showModal()})},
 // 키트 서버 저장은 장 파일(md)에 반영하는데 md에는 노트 자리가 없다. 적어도 사라지므로 칸을 숨긴다
 onZoomWheel(e){zoomWheelInner(e)},
 onOpen(){closeFind();closeSectionMenu();sectionFolded.clear();pendingSectionName=null;thumbScroll=null;S.zoom=1;$('#stageWrap').scrollLeft=0;$('#stageWrap').scrollTop=0;$('#notesBar').style.display=$('#bNotes').style.display=S.server?'none':'';$('#fname').value=H.fileName().replace(/\.html?$/i,'');fitName();aiLabels();comments();handoffRow();openedNotice();state();H.draftSoon();
  slideButtons();
 },
 onLoaded(){applyView();loadThumbs();state();sync();nAt=-1;noteLoad();slideButtons();if(!H.slides().length)msg(tt('msg.noSlides'),true);else if(!S.doc.querySelector('['+H.ID+']')){msg(tt('msg.saveDisabled'),true);$('#bSave').disabled=true}},
 onSlide(){markThumb();sync();setNeed();noteLoad();slideButtons()},
 onSelect(){setNeed();contextualButtons();sync()},
 onBeforeStageInput(){if(cropSession)endCrop(true)},
 cropKey(event){return cropKey(event)},
 onChange(){H.markBuildEdit();refreshFind();state();refreshThumb();markThumb();sync();noteLoad();slideButtons();H.draftSoon();H.courseChange()},
 onOrder(from,to){
  H.markBuildEdit(to);
  moveMiniCard($('#thumbs').contentDocument,from,to);
  if(gridSource===S.doc)moveMiniCard(gridDoc(),from,to);
  drawSections($('#thumbs'));if(gridOpen())drawSections($('#gridFrame'),true);thumbScroll=null;
  $('#pos').textContent=(S.cur+1)+' / '+H.slides().length;
  refreshFind();state();sync();noteLoad();slideButtons();H.draftSoon();H.courseChange(true)
 },
 // 강의 발표 파일은 저장본을 원본 교안에 되돌려 넣어야 발표자료가 바뀐다. 저장할 때마다 알린다.
 onSaved(j){H.clearBuildEditNames();S.savedOnce=true;state();H.draftSoon();if(j.file){$('#fname').value=H.fileName().replace(/\.html?$/i,'');fitName();if(S.course)msg(tt('msg.downloaded',{file:j.file})+tt('msg.courseSaved'),true)}else msg(tt('msg.savedServer',{n:j.changed||0,backup:j.backup||''}))},
 onOpenKey(){openPick()},
 onPrintKey(){printPdf()},
 onFindKey(){openFind()},
 onFileDrag(on){fileDrag(on)},
 async onDropFiles(dt){const out=await dropFiles(dt);if(out.length)switchTo(out)},
 onSaveFailed(why){state();if(why!==tt('msg.saveCanceled'))msg(tt('msg.saveFailed',{why}))},
 onLayers(){},
 onEditing(){sync()},
 syncOverlay:sync,
};
$('#stage').addEventListener('load',()=>H.onFrameLoad());
// 장표 바깥 회색 영역을 누르면 글자 고치기를 끝내고 선택을 푼다(계획 _docs/20261109_03 3번).
// 누른 대상이 #canvas 자신이나 무대 칸(#stageWrap)의 빈 곳일 때만 — 노트 칸·코멘트 창·손잡이·핀은 대상이 아니라 선택이 유지된다. 코멘트 모드여도 코멘트를 달지 않는다.
$('#canvas').addEventListener('pointerdown',(e)=>{if(!S.doc||(e.target!==$('#canvas')&&e.target!==$('#stageWrap')))return;closePop();H.finishText();if(S.sel.length)H.setSel([]);S.cycled=null});
addEventListener('resize',sync);setInterval(()=>{if(S.sel.length)sync()},400);
