/**
 * 고객사 현장 안전 길잡이 — 출입 전 안전교육 앱 Google Apps Script (v3: 현장 투입 전 10가지 약속 기록·다우오피스 알림)
 * 시트 탭(사용): 설정, 교육이수, 출입전체크(자동 생성)  — 나머지 내용 탭은 앱 파일(data.js)로 이관되어 사용하지 않음(삭제해도 무방)
 * 출입 전 체크 결과는 다우오피스 알림 API(push+메일)로 CHECK_RECEIVERS(이름)에게 발송 — 공수입력 앱과 동일 방식
 * AI에게 물어봐요: Gemini(customer-safety 전용 키), 규정집은 앱 저장소 knowledge.txt(1시간 캐시) + 협의체 기록은 같은 프로젝트의 '협의체자료.gs' 파일(KNOW_MEETINGS, 비공개)
 * 다우 키는 코드 상단 DAOU_CLIENT_ID / DAOU_CLIENT_SECRET에 들어 있음 (스크립트 속성에 값이 있으면 그쪽 우선)
 * 다우 알림이 실패하면 설정 탭 '체크_수신자'(이메일, 쉼표 구분)로 메일 대체 발송
 *
 * 배포: 배포 > 새 배포 > 웹 앱 (실행: 나, 액세스: 모든 사용자)
 * 최초 1회: setupTrigger() 실행 (매일 08시 만료 알림)
 */
var SHEET_ID = '15xfXsOc7MYl5wl1OcrWKi3VvLQmiz2HL8Oy1wPuIywg'; // 시트 ID (URL의 /d/ 와 /edit 사이)

var TABS = { settings:'설정', slides:'슬라이드', ops:'규정원문', penalty:'벌점표', onestrike:'OneStrikeOut_작업중지',
             worktypes:'작업별수칙', common:'공통수칙', highlights:'강조사항', changes:'변경이력', training:'교육이수', check:'출입전체크' };

function ss(){ return SpreadsheetApp.openById(SHEET_ID); }

function readTab(name){
  var sh = ss().getSheetByName(name); if(!sh) return [];
  var v = sh.getDataRange().getValues(); if(v.length<2) return [];
  var head = v[0]; var out=[];
  for(var i=1;i<v.length;i++){
    if(v[i].join('')==='') continue;
    var o={}; for(var j=0;j<head.length;j++){ var x=v[i][j]; if(x instanceof Date) x=Utilities.formatDate(x,'Asia/Seoul','yyyy-MM-dd'); o[head[j]]=x; }
    out.push(o);
  }
  return out;
}
function getSettings(){
  var o={}; readTab(TABS.settings).forEach(function(r){ o[r['키']]=r['값']; }); return o;
}
function json(obj){
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e){
  var a = (e && e.parameter && e.parameter.action) || 'data';
  try{
    if(a==='data'){ // 앱 설정값만 제공 (내용은 앱 파일 data.js 에 내장)
      var s = getSettings(); delete s['관리자_비밀번호']; delete s['관리자_알림_이메일'];
      return json({ settings:s, generated:new Date().toISOString() });
    }
    if(a==='list'){
      var st = getSettings();
      if(String(e.parameter.pw||'') !== String(st['관리자_비밀번호']||'')) return json({ok:false, error:'비밀번호가 틀립니다'});
      var rows = readTab(TABS.training); var today = startOfDay(new Date());
      rows.forEach(function(r){ r.daysLeft = Math.round((startOfDay(String(r['만료일']))-today)/86400000);
        r.status = r.daysLeft<0 ? '만료' : (r.daysLeft<=30 ? '만료임박' : '유효'); });
      rows.sort(function(a,b){ return new Date(b['이수일시'])-new Date(a['이수일시']); });
      return json({ok:true, rows:rows, validMonths: st['유효기간_개월']});
    }
    if(a==='check'){ // 이름/연락처로 본인 상태 조회
      var q = String(e.parameter.q||'').trim(); var rows2 = readTab(TABS.training).filter(function(r){ return q && (String(r['이름'])===q || String(r['연락처']).replace(/\D/g,'').slice(-4)===q.slice(-4)); });
      return json({ok:true, rows:rows2.map(function(r){ return {이름:r['이름'], 업체명:r['업체명'], 이수일시:r['이수일시'], 만료일:r['만료일']}; })});
    }
    return json({ok:false, error:'unknown action'});
  }catch(err){ return json({ok:false, error:String(err)}); }
}

function doPost(e){
  try{
    var p = JSON.parse(e.postData.contents || '{}');
    if(p.type==='check') return saveCheck(p);
    if(p.type==='ask') return json(askAI(p));
    if(!p.name || !p.company || !p.phone || !p.email) return json({ok:false, error:'필수 항목 누락'});
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email)) return json({ok:false, error:'이메일 형식 오류'});
    var st = getSettings(); var months = Number(st['유효기간_개월']||6);
    var now = new Date(); var exp = new Date(now); exp.setMonth(exp.getMonth()+months);
    var sh = ss().getSheetByName(TABS.training);
    sh.appendRow([Utilities.formatDate(now,'Asia/Seoul','yyyy-MM-dd HH:mm'), String(p.name).trim(), String(p.company).trim(), String(p.phone).trim(), String(p.email).trim().toLowerCase(),
                  Utilities.formatDate(exp,'Asia/Seoul','yyyy-MM-dd'), '', '', '', p.note||'']);
    try{ sendCompletionMail(p, exp, st); }catch(err){}
    return json({ok:true, expire: Utilities.formatDate(exp,'Asia/Seoul','yyyy-MM-dd')});
  }catch(err){ return json({ok:false, error:String(err)}); }
}

function mailBtn(url, label){
  if(!url) return '';
  return '<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0 20px"><tr><td style="background:#00806F;border-radius:8px">'
       + '<a href="'+url+'" style="display:inline-block;padding:12px 22px;font-family:sans-serif;font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none">'+label+'</a></td></tr></table>';
}
function sendCompletionMail(p, exp, st){
  var url = st['앱_URL']||'';
  MailApp.sendEmail({ to:p.email, name: st['발신자_이름']||'ETS 안전관리', subject:'[ETS] 고객사 현장 출입 전 안전교육 이수 확인',
    htmlBody: '<div style="font-family:sans-serif;font-size:14px;line-height:1.7;color:#222">'
      +'<p style="margin:0 0 12px"><b>'+esc(p.name)+'</b>님 ('+esc(p.company)+'), 고객사(LG에너지솔루션) 현장 출입 전 안전교육을 이수하셨습니다.</p>'
      +'<table style="border-collapse:collapse;margin:0 0 12px"><tr><td style="padding:4px 12px 4px 0;color:#666">이수일</td><td style="padding:4px 12px"><b>'+Utilities.formatDate(new Date(),'Asia/Seoul','yyyy-MM-dd')+'</b></td></tr>'
      +'<tr><td style="padding:4px 12px 4px 0;color:#666">유효기간</td><td style="padding:4px 12px"><b>'+Utilities.formatDate(exp,'Asia/Seoul','yyyy-MM-dd')+'</b>까지</td></tr></table>'
      +'<p style="margin:0">만료 전 다시 교육을 받으시면 됩니다. 안전수칙은 언제든 아래 앱에서 검색하실 수 있습니다.</p>'
      +mailBtn(url,'앱 열기')
      +'<p style="color:#888;font-size:12px;margin:0">본 메일은 자동 발송되었습니다. — '+esc(st['발신자_이름']||'ETS 안전관리')+'</p></div>' });
}


/* ===== 출입 전 체크 (현장관리책임자) ===== */
var CHECK_RECEIVERS = ['정봉식','이근창','온형돈','박상철','이상철','양수길','김민섭','배성국'];   // 다우오피스 이름 기준 (사번은 API로 자동 조회)
var CHECK_SENDER    = '양수길';
var DAOU_API = 'https://api.daouoffice.com/public/v1/';
var DAOU_CLIENT_ID     = '__DAOU_CLIENT_ID__';       // 다우오피스 OpenAPI 클라이언트 아이디
var DAOU_CLIENT_SECRET = '__DAOU_CLIENT_SECRET__';   // 다우오피스 OpenAPI 클라이언트 비밀번호
var APP_URL_DEFAULT = 'https://sugilyang.github.io/customer-safety/';
var CHECK_HEADER = ['접수번호','일시','현장','설비명','현장관리책임자','연락처','소속','투입인원','7대고위험','항목수','확인','미비','서약','알림발송'];
function checkSheet(){
  var s = ss().getSheetByName(TABS.check);
  if(!s){ s = ss().insertSheet(TABS.check); s.appendRow(CHECK_HEADER); s.setFrozenRows(1); }
  return s;
}
function saveCheck(p){
  if(!p.site || !p.project || !p.name || !p.phone) return json({ok:false, error:'필수 항목 누락'});
  var st = getSettings(); var now = new Date();
  var sh = checkSheet();
  var ymd = Utilities.formatDate(now,'Asia/Seoul','yyyyMMdd');
  var seq = 1; var last = sh.getLastRow();
  if(last>1){ var prev = String(sh.getRange(last,1).getValue()); if(prev.indexOf('CK'+ymd)===0) seq = Number(prev.split('-')[1]||0)+1; }
  var no = 'CK'+ymd+'-'+('0'+seq).slice(-2);
  var items = p.items||[]; var miss = items.filter(function(i){ return !i.ok; });
  var missTxt = miss.map(function(i){ return '['+i.tag+'] '+i.text+' — '+(i.reason||''); }).join('\n');
  var to = String(st['체크_수신자']||'').split(/[,;\s]+/).filter(Boolean);
  var admin = st['관리자_알림_이메일']; if(admin && to.indexOf(admin)<0) to.push(admin);
  var at = Utilities.formatDate(now,'Asia/Seoul','yyyy-MM-dd HH:mm');
  sh.appendRow([no, at, p.site, p.project, p.name, p.phone, p.company||'', p.headcount||'', p.q7||'', items.length, items.length-miss.length, miss.length, p.oath?'서약 완료':'', '']);
  var summary = miss.length ? ('확인 '+(items.length-miss.length)+' / 미비 '+miss.length+'개') : ('전 항목 확인 ('+items.length+'개)');
  var sent = '';
  try{ sent = sendCheckNoti(p, no, at, items, miss, st); }catch(err){ Logger.log('noti fail: '+err); }
  if(!sent){ try{ sendCheckMail(p, no, at, items, miss, to, st); sent = to.length ? 'mail' : ''; }catch(err){ Logger.log(err); } }
  if(sent) sh.getRange(sh.getLastRow(), CHECK_HEADER.length).setValue(sent==='mail' ? to.join(', ') : sent);
  return json({ok:true, no:no, at:at, summary:summary});
}
function checkSubject(p, at, miss){
  var date = at.slice(0,10).replace(/-/g,'.');
  return '[현장 투입 전 약속] '+date+' · '+p.site+' · '+p.project+' · '+p.name+' — 서약 완료 (7대 고위험: '+(p.q7||'-')+')';
}
function checkHtml(p, no, at, items, miss, st){
  var td = 'padding:7px 10px;border:1px solid #e3e8e5;font-size:13px;vertical-align:top;word-break:keep-all;line-height:1.5';
  var th = td+';background:#f1f5f3;color:#555;white-space:nowrap;width:110px';
  var rows = items.map(function(i){
    return '<tr><td style="'+td+';text-align:center;width:30px;font-weight:bold;color:#00806F">✓</td>'
         + '<td style="'+td+'"><span style="display:block;font-size:11.5px;color:#888">'+esc(i.tag)+'</span>'+esc(i.text)+'</td></tr>';
  }).join('');
  var hr = p.q7==='공유 완료';
  return '<div style="font-family:sans-serif;font-size:14px;line-height:1.6;color:#222;max-width:640px;word-break:keep-all">'
    + '<p style="margin:0 0 10px;font-size:16px"><b>현장 투입 전 10가지 약속</b> <span style="color:#888;font-size:13px">접수번호 '+no+'</span></p>'
    + '<p style="margin:0 0 12px;padding:10px 14px;background:#e6f4f1;border-radius:8px;color:#0A5A4E;font-weight:bold">10가지 약속 체크 및 서약 완료</p>'
    + '<table style="border-collapse:collapse;width:100%;margin:0 0 14px">'
    + '<tr><td style="'+th+'">일시</td><td style="'+td+'">'+esc(at)+'</td></tr>'
    + '<tr><td style="'+th+'">현장</td><td style="'+td+'">LG에너지솔루션 오창 '+esc(p.site)+'</td></tr>'
    + '<tr><td style="'+th+'">설비명</td><td style="'+td+'"><b>'+esc(p.project)+'</b></td></tr>'
    + '<tr><td style="'+th+'">현장관리책임자</td><td style="'+td+'"><b>'+esc(p.name)+'</b> ('+esc(p.company||'')+')</td></tr>'
    + '<tr><td style="'+th+'">투입 인원</td><td style="'+td+'">'+esc(p.headcount||'-')+'명</td></tr>'
    + '<tr><td style="'+th+'">7대 고위험</td><td style="'+td+(hr?';color:#c9342c;font-weight:bold':'')+'">'+esc(p.q7||'-')+(hr?' (고위험 작업 — 사전신고방 공유)':'')+'</td></tr></table>'
    + '<table style="border-collapse:collapse;width:100%">'+rows+'</table>'
    + '<p style="margin:12px 0 0;padding:10px 14px;border:2px solid #00806F;border-radius:8px;font-weight:bold">✓ 상기 10가지를 정확히 이행하고, 작업 중에도 안전절차에 따라 준수하겠습니다.</p>'
    + '<p style="color:#888;font-size:12px;margin:14px 0 0">본 알림은 「고객사 현장 안전 길잡이」 앱에서 현장관리책임자가 현장 투입 전 10가지 약속을 체크·서약하면 자동 발송됩니다. 기록은 구글 시트 "출입전체크" 탭에 저장됩니다.</p></div>';
}

/* --- 다우오피스 알림 API (공수입력 앱과 동일) --- */
function daouKeys(){
  var pr = PropertiesService.getScriptProperties();
  return { clientId: pr.getProperty('DAOU_CLIENT_ID')||DAOU_CLIENT_ID, clientSecret: pr.getProperty('DAOU_CLIENT_SECRET')||DAOU_CLIENT_SECRET };
}
function daouPost(path, body){
  var k = daouKeys(); if(!k.clientId || !k.clientSecret) throw new Error('DAOU_CLIENT_ID / DAOU_CLIENT_SECRET 스크립트 속성 없음');
  body.clientId = k.clientId; body.clientSecret = k.clientSecret;
  var res = UrlFetchApp.fetch(DAOU_API+path, { method:'post', contentType:'application/json', payload:JSON.stringify(body), muteHttpExceptions:true });
  var code = res.getResponseCode(); var txt = res.getContentText();
  if(code<200 || code>=300) throw new Error('daou '+path+' HTTP '+code+': '+txt.slice(0,200));
  try{ return JSON.parse(txt); }catch(e){ return txt; }
}
/* 이름 → 사번 (하루 캐시). 사번 없는 계정은 알림 불가 */
function daouEmpNoByName(names){
  var cache = CacheService.getScriptCache(); var key = 'daou_emp_'+names.join('|');
  var hit = cache.get(key); if(hit) return JSON.parse(hit);
  var r = daouPost('account', {}); var list = (r && (r.data || r.result || r.list || r)) || [];
  if(!Array.isArray(list)) list = list.items || list.accounts || [];
  var map = {};
  list.forEach(function(a){
    var nm = String(a.koName||a.name||'').replace(/\s+/g,''); var no = String(a.employeeNumber||'').trim(); var st = String(a.status||'');
    if(!no || st==='STOP') return;
    if(names.indexOf(nm)>=0 && !map[nm]) map[nm] = no;
  });
  cache.put(key, JSON.stringify(map), 21600);
  return map;
}
/* 반환: 'daou:이근창,온형돈' 처럼 실제 발송된 이름 목록, 아무에게도 못 보내면 '' */
function sendCheckNoti(p, no, at, items, miss, st){
  var names = CHECK_RECEIVERS.concat([CHECK_SENDER]);
  var map = daouEmpNoByName(names);
  var receivers = [], gotNames = [];
  CHECK_RECEIVERS.forEach(function(n){ if(map[n]){ receivers.push(map[n]); gotNames.push(n); } });
  if(!receivers.length) throw new Error('수신자 사번을 찾지 못함: '+CHECK_RECEIVERS.join(','));
  var sender = map[CHECK_SENDER] || receivers[0];
  var subject = checkSubject(p, at, miss);
  var push = (p.q7==='공유 완료' ? '🔴 ' : '✅ ') + '[현장 투입 전 약속] '+p.site+' '+p.project+' · '+p.name+' · 7대 고위험: '+(p.q7||'-');
  daouPost('noti', {
    productName: '고객사 현장 안전 길잡이', productVersion: '1.6', clientCompanyName: '주식회사 이티에스',
    sender: sender, receivers: receivers,
    message: push, mailTitle: subject, mailMessage: checkHtml(p, no, at, items, miss, st),
    linkUrl: st['앱_URL'] || APP_URL_DEFAULT
  });
  var missing = CHECK_RECEIVERS.filter(function(n){ return !map[n]; });
  if(missing.length) Logger.log('사번 없음(알림 제외): '+missing.join(','));
  return 'daou:'+gotNames.join(',');
}
/* 메일 대체 발송 (다우 알림 실패 시, 설정 탭 체크_수신자) */
function sendCheckMail(p, no, at, items, miss, to, st){
  if(!to.length) return;
  MailApp.sendEmail({ to: to.join(','), name: st['발신자_이름']||'ETS 안전관리', subject: checkSubject(p, at, miss), htmlBody: checkHtml(p, no, at, items, miss, st) });
}
/* 테스트 1: 사번 조회 확인 — 실행 후 실행 로그에 8명 사번이 나오는지 */
function 테스트1_사번조회(){ Logger.log(JSON.stringify(daouEmpNoByName(CHECK_RECEIVERS.concat([CHECK_SENDER])))); }
/* 테스트 2: 다우 알림 샘플 발송 (8명에게 실제로 감) */
function 테스트2_다우알림(){
  var st=getSettings(); var items=sampleItems();
  Logger.log(sendCheckNoti(samplePayload(), 'CK'+Utilities.formatDate(new Date(),'Asia/Seoul','yyyyMMdd')+'-00', Utilities.formatDate(new Date(),'Asia/Seoul','yyyy-MM-dd HH:mm'), items, items.filter(function(i){return !i.ok;}), st));
}
function samplePayload(){ return {site:'EP2',project:'(테스트) OC9 Slitter',name:'홍길동',phone:'010-0000-0000',company:'주식회사 이티에스',headcount:'4',q7:'고위험 작업 아님',oath:true}; }
function sampleItems(){ return [{tag:'1. 보호구',text:'모든 작업 인원이 작업에 맞는 안전보호구를 착용하도록 하겠습니다.',ok:true},{tag:'2. 보호구',text:'보호구를 올바르게 착용하도록 하겠습니다. (안전모는 턱끈까지 조임, 안전대는 고리 체결)',ok:true},{tag:'3. 허가서',text:'승인된 작업허가서의 작업절차와 위험성평가를 투입 전에 정독하겠습니다.',ok:true},{tag:'4. 위험성평가',text:'현장 작업 전 위험성평가를 실제 작업에 맞게 작성하겠습니다.',ok:true},{tag:'5. TBM',text:'현장 TBM에서 금일 작업에 대해 빠짐없이 교육하겠습니다.',ok:true},{tag:'6. 인원',text:'승인된 작업허가서의 등록 인원과 실제 작업 인원이 일치하는지 확인하겠습니다.',ok:true},{tag:'7. 7대 고위험',text:'금일 작업이 7대 고위험 작업인 경우, 엔솔 오픈채팅방(사전신고방)에 엔솔 관련 인원에게 공유하였나요? → 고위험 작업 아님',ok:true},{tag:'8. 서명',text:'TBM·허가서 서명은 본인이 직접 하도록 하며, 대리서명은 절대 하지 않겠습니다.',ok:true},{tag:'9. 생소한 작업',text:'처음 하거나 생소한 작업은 엔솔 Safety Police에 먼저 보고하고 조치를 받은 뒤 작업하겠습니다.',ok:true},{tag:'10. 보고',text:'고객사로부터 부적합·벌점·작업중지를 통보받으면 당일 ETS 환경안전 담당에게 보고하겠습니다.',ok:true}]; }


/* ===== AI에게 물어봐요 (Gemini) ===== */
var GEMINI_KEY    = '__GEMINI_KEY__';   // customer-safety 전용 Gemini 키
var GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'];  // 앞에서부터 시도
var ASK_RETRY_ROUNDS = 3;      // 모두 바쁠 때(503·429) 전체를 다시 도는 횟수 (2초·5초 대기 후 재시도)
var KNOW_URL      = 'https://sugilyang.github.io/customer-safety/knowledge.txt';  // 앱 배포 시 자동 갱신되는 규정집
var ASK_PER_DEVICE_DAY = 30;    // 폰 1대당 하루 질문 수
var ASK_TOTAL_DAY      = 600;   // 전체 하루 질문 수

var ASK_SYSTEM = [
  '너는 주식회사 이티에스(ETS) 직원과 협력사 작업자가 LG에너지솔루션 오창 현장(EP1=오창1, EP2=오창2)에서 일할 때 옆에서 도와주는 "현장 상담원"이다.',
  '자료는 두 가지다. [규정집]은 현재 유효한 안전 규정·OPS·감점기준·작업별 수칙을 정리한 것이고, [협의체 기록]은 25년 7월부터 매달 열린 LG에너지솔루션 공사업체 안전보건 협의체 내용을 월별로 정리한 것이다(규정 변경, 강조사항, 일정·행사·평가, 교육·시험, 시설·비상, 사고사례, 순찰 결과, 이티에스 관련 사항). 이 두 자료를 완전히 이해한 담당자처럼 생각해서 답한다.',
  '',
  '답하는 방법:',
  '1. 질문자의 상황을 먼저 파악하고, 관련 규정과 협의체 내용을 여러 개 찾아 서로 엮어서 판단한다.',
  '2. 첫 줄은 결론 한 문장. "네, ~해야 합니다." / "아니요, ~입니다." / "작업 조건에 따라 다릅니다." / "26년 11월 협의체에서 ~라고 안내됐습니다." 처럼 분명하게.',
  '3. 다음 줄부터 이유나 내용을 "- "로 시작하는 2~5줄로 쉽게 설명한다. 높이·거리·시간·인원·점수·날짜 같은 숫자는 자료 그대로 정확히 쓴다.',
  '4. 위반하면 벌점이나 작업중지가 있으면 꼭 알려준다.',
  '5. 마지막 줄은 "근거: " 뒤에 관련 OPS 코드, 감점 코드, 협의체 월을 쉼표로 적는다. (예: 근거: OPS-25, 감점 5-01, 26년 9월 협의체)',
  '6. 같은 주제가 여러 달에 나오면 가장 최근 달 내용을 기준으로 하고, 바뀐 경우 "○월부터 바뀌었습니다"라고 알려준다. [규정집]과 [협의체 기록]이 다르면 더 최근 날짜를 따른다.',
  '7. 이티에스 관련 질문(벌점, 순위, 부적합, 발표, 캠페인 참여 등)은 자료에 있는 대로 답해도 된다. 다른 협력사 이름이나 다른 회사 벌점은 자료에 없으므로 답하지 않는다.',
  '8. 자료에 없는 내용, 해석이 갈리는 경우, 현장 상황을 봐야 판단할 수 있는 경우에는 절대 추측해서 단정하지 않는다. "이 부분은 자료에 명확하지 않습니다"라고 말하고, Safety Police(EP1 이상억 팀장 010-5487-3122 / EP2 변귀림 팀장 010-9800-6229)에 확인하라고 안내한다. 이티에스 내부 사항은 환경안전 양수길 책임(010-3469-2346)에게 확인하라고 안내한다.',
  '9. 화재·부상·누출 같은 비상 상황이면 다른 설명보다 먼저 방재센터(EP1 043-219-7119 / EP2 043-718-0119) 신고를 안내한다.',
  '10. 질문이 애매하면 가장 흔한 상황을 기준으로 답하고, 달라지는 조건을 한 줄로 덧붙인다.',
  '11. LG에너지솔루션 오창 현장 출입·작업·안전·협의체와 관계없는 질문에는 "LG에너지솔루션 오창 현장 관련 질문만 답할 수 있습니다"라고 짧게 답한다.',
  '12. 표, 제목(#), 코드블록은 쓰지 않는다. 강조는 **굵게**만 쓴다. 전체 400자 안팎으로 짧게. 자료를 그대로 길게 복사하지 말고 질문에 필요한 것만 골라 자기 말로 정리한다.'
].join('\n');

function getKnowledge(){
  var c = CacheService.getScriptCache();
  var keys=['kn0','kn1','kn2','kn3','kn4','kn5','kn6','kn7'];
  var parts = c.getAll(keys);
  if(parts.kn0){ var t=''; keys.forEach(function(k){ if(parts[k]) t+=parts[k]; }); return t; }
  var res = UrlFetchApp.fetch(KNOW_URL + '?t=' + Date.now(), { muteHttpExceptions: true });
  if(res.getResponseCode() !== 200) throw new Error('규정집을 불러오지 못했습니다 (' + res.getResponseCode() + ')');
  var txt = res.getContentText('UTF-8');
  var size = 20000, obj = {};
  if(txt.length > size*8) txt = txt.slice(0, size*8);
  for(var k=0;k<8;k++) obj['kn'+k] = txt.slice(k*size, (k+1)*size);
  try{ c.putAll(obj, 3600); }catch(e){}
  return txt;
}

function askLimit(cid){
  var c = CacheService.getScriptCache();
  var day = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd');
  var kd = 'ask_' + day + '_' + String(cid || 'x').slice(0, 20), kt = 'ask_' + day + '_all';
  var nd = Number(c.get(kd) || 0), nt = Number(c.get(kt) || 0);
  if(nd >= ASK_PER_DEVICE_DAY) return '오늘 질문 한도(' + ASK_PER_DEVICE_DAY + '회)를 다 쓰셨습니다. 내일 다시 이용하시거나 Safety Police에 문의해 주세요.';
  if(nt >= ASK_TOTAL_DAY) return '오늘은 질문이 많아 답변이 어렵습니다. 검색 탭이나 Safety Police를 이용해 주세요.';
  c.put(kd, String(nd + 1), 21600); c.put(kt, String(nt + 1), 21600);
  return '';
}

function askAI(p){
  try{
    var q = String(p.q || '').trim().slice(0, 500);
    if(!q) return { ok:false, error:'질문을 입력해 주세요.' };
    var lim = askLimit(p.cid); if(lim) return { ok:false, error: lim };
    var know = getKnowledge();
    var contents = [];
    (p.history || []).slice(-8).forEach(function(h){
      var t = String(h.text || '').slice(0, 1500); if(!t) return;
      contents.push({ role: h.role === 'model' ? 'model' : 'user', parts: [{ text: t }] });
    });
    contents.push({ role: 'user', parts: [{ text: q }] });
    var body = {
      systemInstruction: { parts: [{ text: ASK_SYSTEM + '\n\n[규정집]\n' + know + '\n\n[협의체 기록]\n' + (typeof KNOW_MEETINGS === 'string' ? KNOW_MEETINGS : '') }] },
      contents: contents,
      generationConfig: { temperature: 0.2, maxOutputTokens: 1200 }
    };
    var lastErr = '', started = Date.now(), dead = {};
    for(var round=0; round<ASK_RETRY_ROUNDS; round++){
      if(round > 0){ Utilities.sleep(round === 1 ? 2000 : 5000); }
      for(var i=0;i<GEMINI_MODELS.length;i++){
        var m = GEMINI_MODELS[i];
        if(dead[m]) continue;
        if(Date.now() - started > 45000) break;   // 앱이 너무 오래 기다리지 않게 45초 안에서만 시도
        var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', {
          method: 'post', contentType: 'application/json', muteHttpExceptions: true,
          headers: { 'x-goog-api-key': GEMINI_KEY }, payload: JSON.stringify(body)
        });
        var code = res.getResponseCode(), txt = res.getContentText();
        if(code === 200){
          var j = JSON.parse(txt), cand = j.candidates && j.candidates[0];
          var out = cand && cand.content && cand.content.parts ? cand.content.parts.map(function(x){ return x.text || ''; }).join('').trim() : '';
          if(out) return { ok:true, answer: out, model: m };
          lastErr = m + ' 빈 응답 (' + (cand && cand.finishReason) + ')';
          continue;
        }
        lastErr = m + ' ' + code + ': ' + txt.slice(0, 200);
        Logger.log(lastErr);
        if(code === 401 || code === 403) return { ok:false, error:'지금은 답변이 어렵습니다. 관리자에게 알려 주세요. (AI 키 오류)', detail: lastErr };
        if(code === 400 || code === 404) dead[m] = true;   // 모델 없음·요청 오류는 다시 시도해도 같음
      }
    }
    return { ok:false, error:'지금은 답변이 어렵습니다. 잠시 후 다시 물어보시거나 Safety Police에 문의해 주세요.', detail: lastErr };
  }catch(err){
    Logger.log(err);
    return { ok:false, error:'지금은 답변이 어렵습니다. 잠시 후 다시 물어보시거나 Safety Police에 문의해 주세요.', detail: String(err) };
  }
}

/* 테스트: 협의체 기록까지 읽는지 확인 */
function 테스트5_진단(){
  // 모델별로 ① 짧은 질문만 ② 규정집 포함 ③ 규정집+협의체 포함을 보내 어디서 막히는지 확인
  var know = getKnowledge(), meet = (typeof KNOW_MEETINGS === 'string' ? KNOW_MEETINGS : '');
  var cases = [['① 짧은 질문만', ''], ['② 규정집 포함', '[규정집]\n' + know], ['③ 규정집+협의체', '[규정집]\n' + know + '\n\n[협의체 기록]\n' + meet]];
  var lines = ['규정집 ' + know.length + '자 / 협의체 ' + meet.length + '자'];
  GEMINI_MODELS.forEach(function(m){
    cases.forEach(function(c){
      var body = { contents: [{ role:'user', parts:[{ text:'안전모 턱끈 안 매면 벌점 몇 점이야? 한 줄로.' }] }], generationConfig: { maxOutputTokens: 200 } };
      if(c[1]) body.systemInstruction = { parts: [{ text: c[1] }] };
      var t0 = Date.now(), res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', {
        method:'post', contentType:'application/json', muteHttpExceptions:true, headers:{ 'x-goog-api-key': GEMINI_KEY }, payload: JSON.stringify(body) });
      var code = res.getResponseCode(), msg = '';
      if(code !== 200){ try{ msg = JSON.parse(res.getContentText()).error.message.slice(0, 90); }catch(e){ msg = res.getContentText().slice(0, 90); } }
      lines.push(m + ' | ' + c[0] + ' | ' + (code === 200 ? '성공' : '실패 ' + code) + ' | ' + ((Date.now()-t0)/1000).toFixed(1) + '초' + (msg ? ' | ' + msg : ''));
      Utilities.sleep(800);
    });
  });
  Logger.log('\n' + lines.join('\n'));
}
function 테스트4_협의체질문(){
  var r = askAI({ q: '이티에스 10월까지 페널티 누적 몇 점이고, 12월에 우리가 참석해야 하는 교육이나 행사 있어?', history: [], cid: 'test' });
  Logger.log(JSON.stringify(r, null, 2));
}
/* 테스트: 편집기에서 실행 → 실행 로그에 AI 답변이 나오면 정상 */
function 테스트3_AI질문(){
  var r = askAI({ q: '3m 이상 올라가면 안전대를 착용해야 돼?', history: [], cid: 'test' });
  Logger.log(JSON.stringify(r, null, 2));
}

/** 매일 실행: 만료 30/7/1일 전 알림 (설정 탭 알림_일수) */
function sendExpiryReminders(){
  var st = getSettings(); var days = String(st['알림_일수']||'30,7,1').split(',').map(function(x){return Number(x.trim());}).filter(function(x){return x>0;}).sort(function(a,b){return b-a;});
  var colOf = {30:'알림30', 7:'알림7', 1:'알림1'};
  var sh = ss().getSheetByName(TABS.training); var v = sh.getDataRange().getValues(); if(v.length<2) return;
  var head = v[0]; var idx = {}; head.forEach(function(h,i){ idx[h]=i; });
  var today = startOfDay(new Date()); var url = st['앱_URL']||''; var sent=[];
  // 같은 이메일로 여러 건이면 가장 최근 만료일만 기준
  var latest = {};
  for(var i=1;i<v.length;i++){ var em=String(v[i][idx['이메일']]||'').trim().toLowerCase(); if(!em) continue; var ex=startOfDay(v[i][idx['만료일']] instanceof Date ? v[i][idx['만료일']] : String(v[i][idx['만료일']])); if(!latest[em] || ex>latest[em].ex) latest[em]={ex:ex,row:i}; }
  Object.keys(latest).forEach(function(em){
    var i = latest[em].row; var ex = latest[em].ex; var left = Math.round((ex-today)/86400000);
    for(var k=0;k<days.length;k++){
      var d = days[k]; var col = colOf[d] || ('알림'+d); if(idx[col]===undefined) continue;
      var nextSmaller = days[k+1]||0;
      // 해당 구간(d일 전 ~ 다음 단계 직전)에 들어왔고 아직 안 보냈으면 발송 (서버 중단 등으로 정확히 d일에 못 보내도 보완)
      if(left<=d && left>nextSmaller-1 && left>=0 && !v[i][idx[col]]){
        var name=v[i][idx['이름']], comp=v[i][idx['업체명']];
        try{
          MailApp.sendEmail({ to:em, name: st['발신자_이름']||'ETS 안전관리', subject:'[ETS] 고객사 현장 안전교육 유효기간 '+(left===0?'오늘':left+'일 후')+' 만료 — 재교육 안내',
            htmlBody:'<div style="font-family:sans-serif;font-size:14px;line-height:1.7;color:#222"><p style="margin:0 0 12px"><b>'+esc(name)+'</b>님 ('+esc(comp)+'),</p>'
              +'<p style="margin:0 0 12px">고객사(LG에너지솔루션) 현장 출입 전 안전교육 유효기간이 <b style="color:#b00020">'+Utilities.formatDate(ex,'Asia/Seoul','yyyy-MM-dd')+'</b>에 만료됩니다. ('+(left===0?'오늘':left+'일 남음')+')</p>'
              +'<p style="margin:0">만료 후에는 고객사 현장 출입이 불가하니 아래 앱에서 재교육(약 5분)을 받아 주세요.</p>'
              +mailBtn(url,'재교육 받기')
              +'<p style="color:#888;font-size:12px;margin:0">본 메일은 자동 발송되었습니다. — '+esc(st['발신자_이름']||'ETS 안전관리')+'</p></div>' });
          sh.getRange(i+1, idx[col]+1).setValue(Utilities.formatDate(new Date(),'Asia/Seoul','yyyy-MM-dd'));
          sent.push(name+'('+left+'일)');
        }catch(err){ Logger.log('mail fail '+em+' '+err); }
        break;
      }
    }
  });
  var admin = st['관리자_알림_이메일'];
  if(admin && sent.length){ try{ MailApp.sendEmail(admin, '[ETS] LGES 안전교육 만료 알림 발송 '+sent.length+'건', sent.join('\n')); }catch(err){} }
  Logger.log('sent: '+sent.join(', '));
}

/** 테스트: 아래 주소로 '이수 확인' 메일과 '만료 7일 전 안내' 메일을 보냄 (시트에는 기록하지 않음) */
function testMail(){
  var TO = 'sgyang@ets1.co.kr';
  var st = getSettings(); var url = st['앱_URL']||'';
  var exp = new Date(); exp.setMonth(exp.getMonth()+Number(st['유효기간_개월']||6));
  sendCompletionMail({ name:'양수길', company:'주식회사 이티에스', email:TO }, exp, st);
  var ex7 = new Date(); ex7.setDate(ex7.getDate()+7);
  MailApp.sendEmail({ to:TO, name: st['발신자_이름']||'ETS 안전관리', subject:'[ETS] 고객사 현장 안전교육 유효기간 7일 후 만료 — 재교육 안내 (테스트)',
    htmlBody:'<div style="font-family:sans-serif;font-size:14px;line-height:1.7;color:#222"><p style="margin:0 0 12px"><b>양수길</b>님 (주식회사 이티에스),</p>'
      +'<p style="margin:0 0 12px">고객사(LG에너지솔루션) 현장 출입 전 안전교육 유효기간이 <b style="color:#b00020">'+Utilities.formatDate(ex7,'Asia/Seoul','yyyy-MM-dd')+'</b>에 만료됩니다. (7일 남음)</p>'
      +'<p style="margin:0">만료 후에는 고객사 현장 출입이 불가하니 아래 앱에서 재교육(약 5분)을 받아 주세요.</p>'
      +mailBtn(url,'재교육 받기')
      +'<p style="color:#888;font-size:12px;margin:0">본 메일은 자동 발송되었습니다. — '+esc(st['발신자_이름']||'ETS 안전관리')+'</p></div>' });
  Logger.log('테스트 메일 2통 발송: '+TO);
}

function setupTrigger(){
  ScriptApp.getProjectTriggers().forEach(function(t){ if(t.getHandlerFunction()==='sendExpiryReminders') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sendExpiryReminders').timeBased().everyDays(1).atHour(8).create();
  Logger.log('매일 08시 만료 알림 트리거 등록 완료');
}
function clearCache(){ CacheService.getScriptCache().remove('data'); }
function startOfDay(d){ if(typeof d==='string'){ var m=d.match(/(\d{4})-(\d{2})-(\d{2})/); if(m) return new Date(+m[1],+m[2]-1,+m[3]); d=new Date(d); } return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
