// 포인트 순위 정렬 규칙 — 단일 소스.
//
// 기준은 마스터FC 대시보드 시트의 「포인트순」 QUERY 정렬이다:
//   order by Col18 desc, Col7 asc, Col10 asc, Col3 desc, Col5 desc, Col12 desc
//   (Col18 = POINT를 100으로 나눈 나머지 = ★ 차감 점수, Col7 역주행, Col10 고구마,
//    Col3 골, Col5 어시, Col12 클린시트)
//
// 2026-11-25 유저 결정:
//   - 1순위는 ★ 차감 없이 '누적 POINT'. (시트의 Col18만 따르지 않는다. 2026-09-04 결정 유지)
//   - 동점은 시트와 같게 역주행 → 고구마 순, 둘 다 '감점이 많은 쪽이 위'.
//     시트는 두 값을 음수(감점 포인트)로 저장하고 asc로 정렬하므로 결과가 감점 많은 쪽 위다.
//     (2026-09-04 f61e74d 에서 이를 버그로 보고 '적은 쪽 위'로 뒤집었던 것을 되돌린다.)
//
// '감점이 많은 쪽'은 부호가 아니라 크기로 비교한다(penaltyMoreFirst). 풋살 대시보드는
// 역주행·고구마를 음수 포인트(-2, -1 …)로, 하루 기록 행은 자책을 개수(양수)로, 축구
// 대시보드는 자책 열이 개수라서다. 크기로 비교하면 세 경우 모두 '많은 쪽 위'가 된다.

const num = (v) => Number(v) || 0;
const desc = (key) => (a, b) => num(b[key]) - num(a[key]);
const penaltyMoreFirst = (key) => (a, b) => Math.abs(num(b[key])) - Math.abs(num(a[key]));
const byName = (a, b) => String(a.name ?? '').localeCompare(String(b.name ?? ''), 'ko');

const chain = (...cmps) => (a, b) => {
  for (const cmp of cmps) {
    const d = cmp(a, b);
    if (d !== 0) return d;
  }
  return 0;
};

// 대시보드 포인트순 — 개인 누적 기록 표, 포인트 TOP 5, ▲▼ 이전 순위 재구성이 공유한다.
// 이름 비교를 넣지 않는다: 완전 동률은 들어온 순서(= 시트 행 순서)를 유지해야 시트와 같다
// (Array.prototype.sort 는 안정 정렬).
export const dashboardRankComparator = chain(
  desc('point'),
  penaltyMoreFirst('ownGoals'),
  penaltyMoreFirst('goguma'),
  desc('goals'),
  desc('assists'),
  desc('cleanSheets'),
);

// 대시보드 열 머리 정렬 — 시트의 다른 정렬 옵션(득점순·도움순·크로바순·고구마순·실점상위)과 같게.
// 시트 옵션에 없는 열은 '그 값 → 누적 POINT'. 마지막은 이름순으로 결정적으로 만든다.
const FUTSAL_COLUMN_CHAINS = {
  goals: [desc('goals'), desc('point'), desc('assists')],
  assists: [desc('assists'), desc('point'), desc('goals')],
  crova: [desc('crova'), desc('point')],
  goguma: [penaltyMoreFirst('goguma'), desc('point')],
  ownGoals: [penaltyMoreFirst('ownGoals'), desc('point')],
  conceded: [desc('conceded'), desc('concededRate'), desc('point')],
};

export function dashboardColumnComparator(key, { isSoccer = false } = {}) {
  if (key === 'name') return byName;
  if (key === 'point') return dashboardRankComparator;
  if (isSoccer) {
    // 축구(하버FC)는 이번 변경 대상이 아니다 — 기존 정렬(그 값 → 골 → 어시 → 이름) 그대로.
    const others = ['goals', 'assists'].filter(k => k !== key).map(desc);
    return chain(desc(key), ...others, byName);
  }
  return chain(...(FUTSAL_COLUMN_CHAINS[key] || [desc(key), desc('point')]), byName);
}

// 하루 단위 선수 기록 — 경기마감 후 최종 집계, 오늘의 선수기록 모달, 보관소 상세가 공유한다.
// 행 모양: total(그날 총점), owngoals(개수), goguma(감점, 음수), goals, assists, cleanSheets.
// 대시보드 포인트순과 같은 규칙을 하루 총점에 적용하고, 끝은 이름순으로 결정적으로 만든다
// (입력 순서 = 참석자 입력 순서라 의미가 없다).
export const sessionRankComparator = chain(
  desc('total'),
  penaltyMoreFirst('owngoals'),
  penaltyMoreFirst('goguma'),
  desc('goals'),
  desc('assists'),
  desc('cleanSheets'),
  byName,
);

// 오늘의 선수기록 모달의 열 정렬 — 그 값이 큰 순(고구마는 감점이 많은 순) → 하루 포인트순.
// 모달의 열은 고구마만 음수이고 나머지는 0 이상이라 크기 비교로 전부 '많은 순'이 된다.
export function sessionColumnComparator(key) {
  if (key === 'name') return byName;
  if (key === 'total') return sessionRankComparator;
  return chain(penaltyMoreFirst(key), sessionRankComparator);
}
