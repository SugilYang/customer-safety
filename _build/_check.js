
/* ===== 출입 전 체크 (현장관리책임자) ===== */
const CKEY='lges_check_me';
function ckSeason(){ const d=new Date(), m=d.getMonth()+1, dd=d.getDate(); if((m===11&&dd>=15)||m===12||m<=2||(m===3&&dd<=15)) return 'cold'; if(m>=6&&m<=9) return 'heat'; return ''; }
function ckInit(){
  if(T.ck) return;
  let me={}; try{ me=JSON.parse(localStorage.getItem(CKEY)||'{}'); }catch(e){}
  T.ck={step:1, site:me.site||'', project:'', name:me.name||'', phone:me.phone||'', company:me.company||'주식회사 이티에스', headcount:'', works:[], done:{}, reason:{}, sending:false};
}
function ckItems(){
  const C=D.checklist, out=[]; C.common.forEach((it,i)=>out.push({k:'c'+i, tag:it[0], t:it[1]}));
  C.works.filter(w=>T.ck.works.includes(w[0])).forEach(w=>w[3].forEach((t,i)=>out.push({k:w[0]+i, tag:w[2].split(' ')[0], t})));
  const sn=ckSeason(); if(sn&&C.season[sn]) C.season[sn][2].forEach((t,i)=>out.push({k:sn+i, tag:C.season[sn][1].split(' ')[0], t}));
  return out;
}
function checkView(){
  ckInit(); const k=T.ck, C=D.checklist;
  if(k.step===1) return `<div class="card ckcard f"><h3><span class="ic">✅</span>출입 전 체크 <small>1/3 · 기본 정보</small></h3>
    <p class="ckhelp">현장관리책임자가 작업 시작 전에 작성합니다. 완료하면 사내 관리자에게 자동으로 전달됩니다.</p>
    <label>현장 *</label><div class="seg"><button class="${k.site==='EP1'?'on':''}" onclick="T.ck.site='EP1';render()">EP1 (오창1)</button><button class="${k.site==='EP2'?'on':''}" onclick="T.ck.site='EP2';render()">EP2 (오창2)</button></div>
    <label>프로젝트·작업명 *</label><input id="ckProj" value="${esc(k.project)}" placeholder="예: OC9 Slitter 설치 / 2층 배관 보수">
    <label>최종확인자(현장관리책임자) *</label><input id="ckName" value="${esc(k.name)}" placeholder="이름">
    <label>연락처 *</label><input id="ckPhone" type="tel" value="${esc(k.phone)}" placeholder="010-0000-0000">
    <label>소속</label><input id="ckComp" value="${esc(k.company)}">
    <label>투입 인원</label><input id="ckHead" type="number" inputmode="numeric" value="${esc(k.headcount)}" placeholder="명">
    <button class="btn" style="margin-top:16px" onclick="ckNext1()">다음 — 작업 종류 선택</button></div>`;
  if(k.step===2){ const sn=ckSeason(); return `<div class="card ckcard f"><h3><span class="ic">🛠️</span>오늘 작업 종류 <small>2/3 · 해당하는 것 모두</small></h3>
    <div class="ckworks">${C.works.map(w=>`<button class="${k.works.includes(w[0])?'on':''}" onclick="ckToggleWork('${w[0]}')"><span>${w[1]}</span>${esc(w[2])}</button>`).join('')}</div>
    ${sn?`<p class="ckhelp">${C.season[sn][0]} ${esc(C.season[sn][1])} 항목이 자동으로 포함됩니다.</p>`:''}
    <p class="ckhelp">일반 작업만 있으면 아무것도 고르지 않고 넘어가도 됩니다 (공통 ${C.common.length}개만 체크).</p>
    <div class="ckbtns"><button class="btn ghost" onclick="T.ck.step=1;render()">이전</button><button class="btn" onclick="T.ck.step=3;render();window.scrollTo(0,0)">다음 — 체크 시작</button></div></div>`; }
  if(k.step===3){ const items=ckItems(); const n=items.filter(i=>k.done[i.k]==='y').length; const miss=items.filter(i=>k.done[i.k]==='n');
    return `<div class="card ckcard f"><h3><span class="ic">☑️</span>체크 <small>3/3 · ${n}/${items.length}</small></h3>
    <p class="ckhelp">확인됐으면 항목을 누르세요. 준비 안 된 것은 <b>✕</b>를 누르고 사유를 적으면 제출됩니다.</p>
    <div class="ckall"><button class="btn sm ghost" onclick="ckAll()">전부 확인됨으로 표시</button></div>
    <ul class="cklist">${items.map(i=>`<li class="${k.done[i.k]==='y'?'y':k.done[i.k]==='n'?'n':''}">
      <button class="ckmain" onclick="ckSet('${i.k}','y')"><span class="box">${k.done[i.k]==='y'?'✓':k.done[i.k]==='n'?'✕':''}</span><span class="tx"><small>${esc(i.tag)}</small>${esc(i.t)}</span></button>
      <button class="ckno" onclick="ckSet('${i.k}','n')" title="준비 안 됨">✕</button>
      ${k.done[i.k]==='n'?`<input class="ckreason" placeholder="사유 (예: 소화기 1개뿐 — 09시 추가 반입 예정)" value="${esc(k.reason[i.k]||'')}" oninput="T.ck.reason['${i.k}']=this.value">`:''}
    </li>`).join('')}</ul>
    ${miss.length?`<p class="ckwarn">준비 안 된 항목 ${miss.length}개 — 사유를 적어 주세요. 관리자가 메일로 확인합니다.</p>`:''}
    <div class="ckbtns"><button class="btn ghost" onclick="T.ck.step=2;render()">이전</button><button class="btn" id="ckSend" onclick="ckSubmit()" ${k.sending?'disabled':''}>${k.sending?'전송 중…':'완료 · 관리자에게 전송'}</button></div></div>`; }
  // step 4 done
  const r=k.result||{}; return `<div class="card ckcard ckdone"><div class="big">✅</div><h3 style="justify-content:center">출입 전 체크 완료</h3>
    <table class="ckkv"><tr><td>접수번호</td><td><b>${esc(r.no||'-')}</b></td></tr><tr><td>일시</td><td>${esc(r.at||'')}</td></tr><tr><td>현장</td><td>${esc(k.site)}</td></tr><tr><td>프로젝트</td><td>${esc(k.project)}</td></tr><tr><td>최종확인자</td><td>${esc(k.name)} (${esc(k.company)})</td></tr><tr><td>결과</td><td>${esc(r.summary||'')}</td></tr></table>
    <p class="ckhelp" style="text-align:center">사내 관리자에게 메일로 전달되었습니다. 현장에서 요구하면 이 화면을 보여 주세요.</p>
    <button class="btn" onclick="T.ck=null;go('home')">홈으로</button></div>`;
}
function ckNext1(){ const k=T.ck; k.project=$('#ckProj').value.trim(); k.name=$('#ckName').value.trim(); k.phone=$('#ckPhone').value.trim(); k.company=$('#ckComp').value.trim(); k.headcount=$('#ckHead').value.trim();
  if(!k.site) return toast('현장(EP1/EP2)을 선택해 주세요'); if(!k.project||!k.name||!k.phone) return toast('프로젝트·이름·연락처를 입력해 주세요');
  if(!normPhone(k.phone)) return toast('연락처 형식을 확인해 주세요'); k.phone=normPhone(k.phone);
  try{ localStorage.setItem(CKEY, JSON.stringify({site:k.site,name:k.name,phone:k.phone,company:k.company})); }catch(e){}
  k.step=2; render(); window.scrollTo(0,0); }
function ckToggleWork(id){ const w=T.ck.works; const i=w.indexOf(id); if(i<0) w.push(id); else w.splice(i,1); render(); }
function ckSet(key,v){ T.ck.done[key]=(T.ck.done[key]===v)?undefined:v; render(); }
function ckAll(){ ckItems().forEach(i=>{ if(T.ck.done[i.k]!=='n') T.ck.done[i.k]='y'; }); render(); }
async function ckSubmit(){
  const k=T.ck, items=ckItems(); const un=items.filter(i=>!k.done[i.k]); if(un.length) return toast(`아직 ${un.length}개 항목이 비어 있습니다`);
  const miss=items.filter(i=>k.done[i.k]==='n'); const noReason=miss.filter(i=>!(k.reason[i.k]||'').trim()); if(noReason.length) return toast('준비 안 된 항목의 사유를 적어 주세요');
  if(!hasGas()) return toast('전송 설정이 없습니다 (GAS_URL)');
  const C=D.checklist; const workNames=C.works.filter(w=>k.works.includes(w[0])).map(w=>w[2]); const sn=ckSeason(); if(sn) workNames.push(C.season[sn][1].split(' (')[0]);
  const rec={type:'check', site:k.site, project:k.project, name:k.name, phone:k.phone, company:k.company, headcount:k.headcount, works:workNames,
    items:items.map(i=>({tag:i.tag, text:i.t, ok:k.done[i.k]==='y', reason:k.done[i.k]==='n'?(k.reason[i.k]||'').trim():''})), ua:navigator.userAgent.slice(0,80)};
  k.sending=true; render();
  try{ const j=await postRecord(rec); k.result={no:j.no, at:j.at, summary:j.summary}; k.step=4; render(); window.scrollTo(0,0); }
  catch(e){ k.sending=false; render(); toast('전송 실패 — 신호가 잡히는 곳에서 다시 눌러 주세요 ('+(e.message||e)+')'); }
}
