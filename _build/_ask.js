
/* ===== AI에게 물어봐요 ===== */
const ASK_EX=['3m 이상 올라가면 안전대 해야 돼?','안전모 안 쓰면 벌점 몇 점이야?','주말에 작업하려면 뭘 해야 해?','그라인더 쓸 때 화재감시자 필요해?'];
function askCid(){ let c=''; try{ c=localStorage.getItem('lges_cid')||''; if(!c){ c=Math.random().toString(36).slice(2,10); localStorage.setItem('lges_cid',c); } }catch(e){ c='nostore'; } return c; }
function askFmt(t){
  let h=esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
  h=h.replace(/(01[016789]-\d{3,4}-\d{4}|0\d{1,2}-\d{3,4}-\d{4})/g,'<a href="tel:$1">$1</a>');
  const lines=h.split(/\n+/).map(l=>l.trim()).filter(Boolean); let out='', inUl=false;
  lines.forEach((l,i)=>{
    if(/^[-•·]\s*/.test(l)){ if(!inUl){ out+='<ul>'; inUl=true; } out+='<li>'+l.replace(/^[-•·]\s*/,'')+'</li>'; return; }
    if(inUl){ out+='</ul>'; inUl=false; }
    if(/^근거\s*[:：]/.test(l)) out+='<p class="asrc">'+l+'</p>';
    else out+=(i===0?'<p class="lead">':'<p>')+l+'</p>';
  });
  if(inUl) out+='</ul>'; return out;
}
function askRefs(t){
  const codes=[...new Set((t.match(/OPS-[0-9A-Za-z가-힣]+/g)||[]))].filter(c=>D.ops.some(o=>o['코드']===c)).slice(0,3);
  return codes.length?`<div class="arefs">${codes.map(c=>`<button onclick="go('ops','${c}')">${esc(c)} 원문 보기 ›</button>`).join('')}</div>`:'';
}
function askView(){
  const A=T.ask=T.ask||{msgs:[],busy:false};
  const msgs=A.msgs.map(m=>m.role==='user'
    ? `<div class="am u"><div class="ab">${esc(m.text)}</div></div>`
    : `<div class="am a"><div class="av">AI</div><div class="ab">${m.err?`<p>${esc(m.text)}</p>`:askFmt(m.text)+askRefs(m.text)}</div></div>`).join('');
  return `<div class="askwrap">
    <div class="askhead"><b>💬 AI에게 물어봐요</b><small>LG에너지솔루션 오창 협의체 규정(${esc(D.version['자료기준'])})을 근거로 답합니다</small></div>
    ${A.msgs.length?'':`<div class="askintro"><p>작업하다 궁금한 걸 편하게 물어보세요.<br>규정을 찾아 이유와 함께 설명해 드립니다.</p><div class="aex">${ASK_EX.map(q=>`<button onclick="askSend(${JSON.stringify(q).replace(/"/g,'&quot;')})">${esc(q)}</button>`).join('')}</div></div>`}
    <div class="amsgs" id="amsgs">${msgs}${A.busy?`<div class="am a"><div class="av">AI</div><div class="ab typing"><i></i><i></i><i></i><span>규정 확인 중…</span></div></div>`:''}</div>
    <div class="anote"><span class="nw">AI 답변은 참고용입니다.</span> <span class="nw">애매하면 Safety Police에 꼭 확인하세요.</span><div class="acts"><a href="tel:010-5487-3122"><b>EP1</b> 이상억 팀장 010-5487-3122</a><a href="tel:010-9800-6229"><b>EP2</b> 변귀림 팀장 010-9800-6229</a></div></div>
    <div class="abar"><textarea id="aq" rows="1" placeholder="예: 사다리 몇 m부터 2인 1조야?" oninput="this.style.height='auto';this.style.height=Math.min(this.scrollHeight,120)+'px'" onkeydown="if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();askSend()}" ${A.busy?'disabled':''}></textarea><button onclick="askSend()" ${A.busy?'disabled':''} aria-label="보내기"><svg viewBox="0 0 24 24"><path d="M3 11.5 21 3l-8.5 18-2-7.5z"/></svg></button></div>
    ${A.msgs.length?`<button class="areset" onclick="T.ask={msgs:[],busy:false};render()">새로 물어보기</button>`:''}
  </div>`;
}
async function askSend(q){
  const A=T.ask=T.ask||{msgs:[],busy:false}; if(A.busy) return;
  q=(q||($('#aq')&&$('#aq').value)||'').trim(); if(!q) return;
  if(!hasGas()) return toast('서버 연결 전입니다');
  const hist=A.msgs.filter(m=>!m.err).slice(-8).map(m=>({role:m.role==='user'?'user':'model',text:m.text}));
  A.msgs.push({role:'user',text:q}); A.busy=true; render(); askScroll();
  try{
    const r=await fetch(GAS_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({type:'ask',q,history:hist,cid:askCid()})});
    const j=await r.json();
    A.msgs.push(j.ok?{role:'ai',text:j.answer}:{role:'ai',err:true,text:j.error||'지금은 답변이 어렵습니다. 검색 탭이나 Safety Police를 이용해 주세요.'});
  }catch(e){ A.msgs.push({role:'ai',err:true,text:'연결이 원활하지 않습니다. 신호가 잡히는 곳에서 다시 물어봐 주세요.'}); }
  A.busy=false; render(); askScroll();
}
function askScroll(){ setTimeout(()=>{ const l=document.querySelectorAll('.am'); if(l.length) l[l.length-1].scrollIntoView({block:'start',behavior:'smooth'}); },50); }
