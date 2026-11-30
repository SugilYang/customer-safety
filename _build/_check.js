
/* ===== 현장 투입 전 10가지 약속 (교육 마지막 장 + 현장관리책임자 체크 공용) ===== */
function promiseList(st){
  const P=D.promise, isTrain=(view==='train');
  return `<ul class="cklist">${P.items.map((it,i)=>{ const no=i+1;
    if(no===P.q7 && !isTrain) return `<li class="${st.q7?'y':''} q7">
      <div class="ckmain"><span class="box">${st.q7?'✓':''}</span><span class="tx"><small>${no}. ${esc(it[0])}</small>${hlHtml(esc(it[1]))}
        <span class="hrisk">${P.highrisk.map((h,k)=>`<em>${'①②③④⑤⑥⑦'[k]} ${esc(h)}</em>`).join('')}<em class="nt">※ ${esc(P.highrisk_note)}</em></span>
        <span class="q7b">${P.q7_opts.map(o=>`<button class="${st.q7===o?'on':''}" onclick="pmQ7('${o}')">${esc(o)}</button>`).join('')}</span></span></div></li>`;
    const hrl = no===P.q7 ? `<span class="hrisk">${P.highrisk.map((h,k)=>`<em>${'①②③④⑤⑥⑦'[k]} ${esc(h)}</em>`).join('')}<em class="nt">※ ${esc(P.highrisk_note)}</em></span>` : '';
    const txt = (no===P.q7 && isTrain) ? '금일 작업이 7대 고위험 작업인 경우, 전일 엔솔 오픈채팅방(사전신고방)에 엔솔 관련 인원에게 공유하겠습니다.' : it[1];
    return `<li class="${st.done[no]?'y':''}"><button class="ckmain" onclick="pmToggle(${no})"><span class="box">${st.done[no]?'✓':''}</span><span class="tx"><small>${no}. ${esc(it[0])}</small>${hlHtml(esc(txt))}${hrl}</span></button></li>`;
  }).join('')}</ul>
  <button class="oath ${st.oath?'on':''}" onclick="pmOath()"><span class="box">${st.oath?'✓':''}</span><span>${esc(P.oath)}</span></button>`;
}
function pmState(){ return view==='train' ? (T.pm=T.pm||{done:{},q7:'',oath:false}) : T.ck.pm; }
function pmComplete(st){ const P=D.promise, tr=(view==='train'); for(let i=1;i<=P.items.length;i++){ if(i===P.q7 && !tr){ if(!st.q7) return false; } else if(!st.done[i]) return false; } return st.oath; }
function pmLeft(st){ const P=D.promise, tr=(view==='train'); let n=0; for(let i=1;i<=P.items.length;i++){ if((i===P.q7 && !tr)?!st.q7:!st.done[i]) n++; } return n+(st.oath?0:1); }
function pmToggle(no){ const st=pmState(); st.done[no]=!st.done[no]; pmRefresh(); }
function pmQ7(o){ const st=pmState(); st.q7=(st.q7===o)?'':o; pmRefresh(); }
function pmOath(){ const st=pmState(); st.oath=!st.oath; pmRefresh(); }
function pmRefresh(){ const y=window.scrollY; render(); window.scrollTo(0,y); }

/* ===== 출입 전 체크 (현장관리책임자) ===== */
const CKEY='lges_check_me';
function ckInit(){
  if(T.ck) return;
  let me={}; try{ me=JSON.parse(localStorage.getItem(CKEY)||'{}'); }catch(e){}
  T.ck={step:1, site:me.site||'', project:'', name:me.name||'', phone:me.phone||'', company:me.company||'주식회사 이티에스', headcount:'', pm:{done:{},q7:'',oath:false}, sending:false};
}
function checkView(){
  ckInit(); const k=T.ck;
  if(k.step===1) return `<div class="card ckcard f"><h3><span class="ic">✅</span>현장 투입 전 약속 <small>1/2 · 기본 정보</small></h3>
    <p class="ckhelp">현장관리책임자가 <b>휴대폰을 보관하기 전, 현장에 들어가기 전에</b> 작성합니다. 완료하면 사내 관리자에게 다우오피스 알림으로 전달됩니다.</p>
    <label>현장 *</label><div class="seg"><button class="${k.site==='EP1'?'on':''}" onclick="T.ck.site='EP1';render()">EP1 (오창1)</button><button class="${k.site==='EP2'?'on':''}" onclick="T.ck.site='EP2';render()">EP2 (오창2)</button></div>
    <label>프로젝트·작업명 *</label><input id="ckProj" value="${esc(k.project)}" placeholder="예: OC9 Slitter 설치 / 2층 배관 보수">
    <label>현장관리책임자 *</label><input id="ckName" value="${esc(k.name)}" placeholder="이름">
    <label>연락처 *</label><input id="ckPhone" type="tel" value="${esc(k.phone)}" placeholder="010-0000-0000">
    <label>소속</label><input id="ckComp" value="${esc(k.company)}">
    <label>투입 인원</label><input id="ckHead" type="number" inputmode="numeric" value="${esc(k.headcount)}" placeholder="명">
    <button class="btn" style="margin-top:16px" onclick="ckNext1()">다음 — 10가지 약속</button></div>`;
  if(k.step===2){ const left=pmLeft(k.pm);
    return `<div class="card ckcard"><h3><span class="ic">☑️</span>현장 투입 전 10가지 약속 <small>2/2</small></h3>
    <p class="ckhelp">항목을 하나씩 누르고, 7번은 해당하는 쪽을 고르세요. 마지막 서약까지 체크해야 제출됩니다.</p>
    ${promiseList(k.pm)}
    <div class="ckbtns"><button class="btn ghost" onclick="T.ck.step=1;render()">이전</button><button class="btn" id="ckSend" onclick="ckSubmit()" ${(k.sending||left)?'disabled':''}>${k.sending?'전송 중…':left?`${left}개 남음`:'제출 · 관리자에게 전달'}</button></div></div>`; }
  const r=k.result||{}; return `<div class="card ckcard ckdone"><div class="big">✅</div><h3 style="justify-content:center">현장 투입 전 약속 완료</h3>
    <table class="ckkv"><tr><td>접수번호</td><td><b>${esc(r.no||'-')}</b></td></tr><tr><td>일시</td><td>${esc(r.at||'')}</td></tr><tr><td>현장</td><td>${esc(k.site)}</td></tr><tr><td>프로젝트</td><td>${esc(k.project)}</td></tr><tr><td>책임자</td><td>${esc(k.name)} (${esc(k.company)})</td></tr><tr><td>7대 고위험</td><td>${esc(k.pm.q7)}</td></tr></table>
    <p class="ckhelp" style="text-align:center">사내 관리자에게 다우오피스 알림으로 전달되었습니다.</p>
    <button class="btn" onclick="T.ck=null;go('home')">홈으로</button></div>`;
}
function ckNext1(){ const k=T.ck; k.project=$('#ckProj').value.trim(); k.name=$('#ckName').value.trim(); k.phone=$('#ckPhone').value.trim(); k.company=$('#ckComp').value.trim(); k.headcount=$('#ckHead').value.trim();
  if(!k.site) return toast('현장(EP1/EP2)을 선택해 주세요'); if(!k.project||!k.name||!k.phone) return toast('프로젝트·이름·연락처를 입력해 주세요');
  if(!normPhone(k.phone)) return toast('연락처 형식을 확인해 주세요'); k.phone=normPhone(k.phone);
  try{ localStorage.setItem(CKEY, JSON.stringify({site:k.site,name:k.name,phone:k.phone,company:k.company})); }catch(e){}
  k.step=2; render(); window.scrollTo(0,0); }
async function ckSubmit(){
  const k=T.ck, P=D.promise; if(!pmComplete(k.pm)) return toast('모든 항목과 서약을 체크해 주세요');
  if(!hasGas()) return toast('전송 설정이 없습니다 (GAS_URL)');
  const rec={type:'check', site:k.site, project:k.project, name:k.name, phone:k.phone, company:k.company, headcount:k.headcount, q7:k.pm.q7, oath:true,
    items:P.items.map((it,i)=>({tag:(i+1)+'. '+it[0], text:it[1]+(i+1===P.q7?' → '+k.pm.q7:''), ok:true, reason:''})), ua:navigator.userAgent.slice(0,80)};
  k.sending=true; render();
  try{ const j=await postRecord(rec); k.result={no:j.no, at:j.at}; k.step=3; render(); window.scrollTo(0,0); }
  catch(e){ k.sending=false; render(); toast('전송 실패 — 신호가 잡히는 곳에서 다시 눌러 주세요 ('+(e.message||e)+')'); }
}
