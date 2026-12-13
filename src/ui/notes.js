// 발표자 노트 입력 칸
// 이 파일은 단독 모듈이 아니다. build-single.mjs가 src/ui 조각을 정해진 순서로 한 함수 안에 이어 붙인다(같은 범위를 쓴다).
// ---------- 발표자 노트 입력 ----------
// 쓰다가 잠깐 멈추거나 칸을 벗어나면 그 장에 적는다. 되돌리기 한 번에 그만큼 돌아간다.
const nIn=$('#notesIn');let nAt=-1,nTimer=0;
function noteLoad(){if(document.activeElement===nIn&&nAt===S.cur)return;nAt=S.cur;nIn.value=S.doc?H.noteOf(S.cur):''}
function noteSave(){clearTimeout(nTimer);if(nAt<0||!S.doc)return;H.setNote(nAt,nIn.value)}
nIn.addEventListener('input',()=>{clearTimeout(nTimer);nTimer=setTimeout(noteSave,700)});
nIn.addEventListener('blur',noteSave);
nIn.addEventListener('keydown',(e)=>{e.stopPropagation();if(e.code==='Escape'){e.preventDefault();nIn.blur()}if((e.ctrlKey||e.metaKey)&&e.code==='KeyS'){e.preventDefault();noteSave();if(e.shiftKey)H.saveAs();else H.save()}});
// 노트 칸은 기본으로 화면에 없다. 위 「노트」 버튼으로 켜고, 켠 브라우저만 켠 채로 연다(사장 2026-12-13). 발표 보기의 노트(#pvNotes)는 이와 상관없이 보인다.
// 예전 접기 기억(he-notes)은 읽지 않는다 — 한 번 펼쳤던 브라우저도 숨긴 상태에서 시작한다.
const notesPressed=()=>$('#bNotes').setAttribute('aria-pressed',String(document.body.classList.contains('notes-on')));
on('#bNotes',()=>{const show=!document.body.classList.contains('notes-on');if(!show)noteSave();fold('notes-on',show,'notes-on');notesPressed()});
if(pref('notes-on')==='1')document.body.classList.add('notes-on');
notesPressed();
