# AI 상담용 "규정집" 텍스트 생성 — data.json 전체를 AI가 한 번에 읽기 좋은 형태로 정리 → knowledge.txt
import os, json, re
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
d = json.load(open(os.path.join(here, 'data.json'), encoding='utf-8'))
clean = lambda s: re.sub(r'\*\*', '', str(s or '')).replace('|', ' / ').strip()
L = []
v = d['version']
L.append(f"# LG에너지솔루션 오창 공사·협력사 안전 규정집 ({v['자료기준']}, 최근 반영 {v['최근반영']})")
L.append("출처: LG에너지솔루션 오창 공사업체 안전보건 협의체 자료, 공사안전 운영표준(OPS), 공사 안전관리 내규, 감점기준(OPS-53)")

L.append("\n## 1. 문의처")
L.append("- 화재·사고·누출 등 비상: 방재센터 EP1 043-219-7119 / EP2 043-718-0119")
L.append("- 작업·안전 문의(규정 해석, 애매한 경우): Safety Police EP1 이상억 팀장 010-5487-3122 / EP2 변귀림 팀장 010-9800-6229")
L.append("- 안전 지도·법규·KOSHA: Safety Police 총괄 곽충호 소장 010-3871-7939")
L.append(f"- 7대 고위험 작업 사전신고 오픈채팅방: EP1 {v['prereport']['EP1']} / EP2 {v['prereport']['EP2']} (참여코드 {v['prereport']['code']})")
L.append("- 부적합·벌점·작업중지 통보 시: 당일 ETS 환경안전 담당 이상철 책임 010-3074-1016 또는 양수길 책임 010-3469-2346에게 보고 (ETS 사내 규칙)")

L.append("\n## 2. 공통 수칙")
for r in d['common']:
    L.append(f"- [{r['구분']}] {r['항목']}: {clean(r['내용'])} (출처: {r['출처']})")

L.append("\n## 3. 작업유형별 수칙")
for r in d['worktypes']:
    if r.get('상태') and r['상태'] != '유효': continue
    s = f"- [{r['작업유형']}] {clean(r['수칙'])}"
    if r.get('보호구'): s += f" / 보호구: {clean(r['보호구'])}"
    if r.get('사전절차'): s += f" / 사전절차: {clean(r['사전절차'])}"
    if r.get('관련벌점코드'): s += f" / 관련 벌점코드: {r['관련벌점코드']}"
    s += f" (출처: {r['출처']})"
    L.append(s)

L.append("\n## 4. 작업별 안전 가이드 (하세요 / 금지 / 위반 시)")
for g in d['guides']:
    L.append(f"\n### {g['제목']}{' (고위험)' if g.get('고위험') else ''}")
    if g.get('한줄'): L.append(f"요점: {clean(g['한줄'])}")
    for x in g.get('하세요', []): L.append(f"- 하세요: {clean(x)}")
    for x in g.get('금지', []): L.append(f"- 금지: {clean(x)}")
    for x in g.get('위반', []): L.append(f"- 위반 시: {clean(x)}")
    if g.get('근거OPS'): L.append(f"- 근거: {', '.join(g['근거OPS'])}")

L.append("\n## 5. OPS(공사안전 운영표준) 원문")
for o in d['ops']:
    L.append(f"\n### {o['코드']} {o['제목']} ({o.get('개정번호','')} {o.get('재개정일','')})")
    for part in str(o['내용']).split('|'):
        part = clean(part)
        if part: L.append(f"- {part}")
    if o.get('출처'): L.append(f"(출처: {o['출처']})")

L.append("\n## 6. One Strike Out·작업중지 Level")
for r in d['onestrike']:
    s = f"- [{r['구분']}] {r.get('번호','')}. {clean(r.get('위반내역',''))}"
    if r.get('협력사페널티'): s += f" → 협력사: {clean(r['협력사페널티'])}"
    if r.get('근로자페널티'): s += f" / 근로자: {clean(r['근로자페널티'])}"
    if r.get('비고'): s += f" ({clean(r['비고'])})"
    L.append(s)

L.append("\n## 7. 감점(벌점) 기준표 — OPS-53 (26.7.1 시행)")
L.append("형식: 코드 | 대분류 | 위반 내용 | 감점 | 작업중지 여부")
for r in d['penalty']:
    L.append(f"- {r['코드']} | {r['대분류']} | {clean(r['세부항목'])} | {r['감점']}점 | 작업중지 {'O' if r.get('작업중지')=='O' else 'X'}")
L.append("- 페널티 배점 산식: 누적 위반 점수 합과 (누적 위반 점수 합 × 30 ÷ 허가서 발행 건수) 중 낮은 값. 단, 무허가 작업 점수는 100% 적용")

L.append("\n## 8. 현장 투입 전 10가지 약속 (ETS 사내 규칙)")
for i, (tag, t) in enumerate(d['promise']['items'], 1):
    L.append(f"{i}. [{tag}] {t}")
L.append(f"7대 고위험 작업: {', '.join(d['promise']['highrisk'])} — {d['promise']['highrisk_note']}")

L.append("\n## 9. 월별 협의체 강조사항")
for r in d['highlights']:
    L.append(f"- {r['월']} {r['제목']}: {clean(r['내용'])}")

L.append("\n## 10. 최근 변경 이력")
for r in d['changes']:
    if isinstance(r, dict): L.append(f"- {' / '.join(str(x) for x in r.values())}")
    else: L.append(f"- {' / '.join(str(x) for x in r)}")

txt = '\n'.join(L) + '\n'
open(os.path.join(root, 'knowledge.txt'), 'w', encoding='utf-8').write(txt)
print('knowledge.txt', len(txt), 'chars')
