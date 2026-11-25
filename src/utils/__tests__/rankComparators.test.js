// 포인트 순위 정렬 규칙 — 마스터FC 대시보드 시트 「포인트순」과 같은 동점 규칙(2026-11-25 유저 결정).
//
// 시트: order by Col18 desc, Col7 asc, Col10 asc, Col3 desc, Col5 desc, Col12 desc
//   Col18 = POINT를 100으로 나눈 나머지(★ 차감) — 앱은 이것만 따르지 않고 '누적 POINT'를 쓴다(유저 결정).
//   Col7 역주행·Col10 고구마는 음수(감점)로 저장돼 asc = 감점이 많은 쪽이 위.
import { describe, it, expect } from 'vitest';
import {
  dashboardRankComparator, dashboardColumnComparator, sessionRankComparator, sessionColumnComparator,
} from '../rankComparators';
import sheetRows from './fixtures/masterfcDashboard-2026-11-25.json';

const names = (rows) => rows.map(r => r.name);

describe('dashboardRankComparator — 누적 POINT + 시트 동점 규칙', () => {
  it('포인트가 같으면 역주행 감점이 많은 쪽이 위 (실측 124점: 조재상 -2 > 신관수 0)', () => {
    const rows = [
      { name: '신관수', point: 124, ownGoals: 0, goguma: -7, goals: 29, assists: 49, cleanSheets: 13 },
      { name: '조재상', point: 124, ownGoals: -2, goguma: -7, goals: 44, assists: 52, cleanSheets: 15 },
    ];
    expect(names([...rows].sort(dashboardRankComparator))).toEqual(['조재상', '신관수']);
  });

  it('역주행도 같으면 고구마 감점이 많은 쪽이 위', () => {
    const rows = [
      { name: '적게먹음', point: 50, ownGoals: -2, goguma: -1, goals: 20, assists: 20, cleanSheets: 5 },
      { name: '많이먹음', point: 50, ownGoals: -2, goguma: -9, goals: 20, assists: 20, cleanSheets: 5 },
    ];
    expect(names([...rows].sort(dashboardRankComparator))).toEqual(['많이먹음', '적게먹음']);
  });

  it('감점까지 같으면 골 → 어시 → 클린시트 순', () => {
    const base = { point: 30, ownGoals: 0, goguma: 0 };
    const rows = [
      { name: 'C', ...base, goals: 5, assists: 5, cleanSheets: 1 },
      { name: 'B', ...base, goals: 5, assists: 5, cleanSheets: 3 },
      { name: 'A', ...base, goals: 5, assists: 9, cleanSheets: 0 },
      { name: 'S', ...base, goals: 8, assists: 0, cleanSheets: 0 },
    ];
    expect(names([...rows].sort(dashboardRankComparator))).toEqual(['S', 'A', 'B', 'C']);
  });

  it('★ 차감 없이 누적 POINT가 1순위다 (152점 ★ 보유자가 94점보다 위)', () => {
    const rows = [
      { name: '주건호', point: 94, ownGoals: -4, goguma: -6, goals: 50, assists: 26, cleanSheets: 18 },
      { name: '정보영', point: 152, ownGoals: -2, goguma: -3, goals: 70, assists: 46, cleanSheets: 30 },
    ];
    expect(names([...rows].sort(dashboardRankComparator))).toEqual(['정보영', '주건호']);
  });

  it('모든 값이 같으면 들어온 순서(=시트 행 순서)를 유지한다', () => {
    const z = { point: 0, ownGoals: 0, goguma: 0, goals: 0, assists: 0, cleanSheets: 0 };
    const rows = [{ name: '하', ...z }, { name: '가', ...z }, { name: '나', ...z }];
    expect(names([...rows].sort(dashboardRankComparator))).toEqual(['하', '가', '나']);
  });

  it('자책을 개수(양수)로 주는 시트여도 "많은 쪽이 위" — 축구 대시보드 부호 방어', () => {
    const rows = [
      { name: '한개', point: 10, ownGoals: 1, goguma: 0, goals: 3, assists: 3, cleanSheets: 0 },
      { name: '두개', point: 10, ownGoals: 2, goguma: 0, goals: 3, assists: 3, cleanSheets: 0 },
    ];
    expect(names([...rows].sort(dashboardRankComparator))).toEqual(['두개', '한개']);
  });

  // 실데이터 대조: 2026-11-25 마스터FC 대시보드 85명(시트 행 순서 그대로 스냅샷).
  // 시트는 ★ 차감 점수로, 앱은 누적으로 정렬하므로 전체 순서는 다르다. 하지만 ★ 개수가 같은
  // 선수끼리는 (누적 − 100×★)의 차이가 누적의 차이와 같다 → 동점 규칙까지 같다면 그 안의 상대
  // 순서는 시트와 정확히 일치해야 한다.
  describe('실데이터 — 시트 「포인트순」과 상대 순서 일치', () => {
    const sorted = [...sheetRows].sort(dashboardRankComparator);

    it('★ 개수가 같은 선수끼리는 시트와 순서가 같다', () => {
      for (const stars of new Set(sheetRows.map(r => r.stars))) {
        const pick = (rows) => names(rows.filter(r => r.stars === stars));
        expect(pick(sorted)).toEqual(pick(sheetRows));
      }
    });

    it('대조가 공허하지 않다 — 감점으로 순서가 갈리는 동점이 실제로 있다', () => {
      const at = (name) => names(sorted).indexOf(name);
      expect(at('주건호')).toBeLessThan(at('서라현')); // 94 동점, 역주행 -4 vs 0
      expect(at('조재상')).toBeLessThan(at('신관수')); // 124 동점, 역주행 -2 vs 0
      expect(at('송대성')).toBeGreaterThan(at('박형조')); // 58 동점, 역주행 -4 vs 0 (고구마는 송대성이 더 많음)
    });

    it('1위는 누적 최고점(★ 보유자) — 시트 1위(주건호)와 다르다', () => {
      expect(sorted[0].name).toBe('정보영');
    });
  });
});

describe('dashboardColumnComparator — 대시보드 열 머리 정렬 (시트 정렬 옵션 대응)', () => {
  const p = (name, over) => ({
    name, point: 0, games: 0, goals: 0, assists: 0, ownGoals: 0, crova: 0, goguma: 0,
    cleanSheets: 0, keeperGames: 0, conceded: 0, concededRate: 0, ...over,
  });
  const sortBy = (key, rows, opts) => names([...rows].sort(dashboardColumnComparator(key, opts)));

  it('🍠 고구마: 감점이 많은 순 (0인 사람이 맨 위로 오던 버그) → 동점은 누적 POINT', () => {
    const rows = [p('없음', { goguma: 0, point: 90 }), p('조금', { goguma: -2, point: 10 }),
      p('많음A', { goguma: -9, point: 20 }), p('많음B', { goguma: -9, point: 40 })];
    expect(sortBy('goguma', rows)).toEqual(['많음B', '많음A', '조금', '없음']);
  });

  it('자책: 감점이 많은 순 → 동점은 누적 POINT', () => {
    const rows = [p('깨끗', { ownGoals: 0, point: 90 }), p('둘', { ownGoals: -4, point: 5 }), p('하나', { ownGoals: -2, point: 50 })];
    expect(sortBy('ownGoals', rows)).toEqual(['둘', '하나', '깨끗']);
  });

  it('골: 골 → 누적 POINT → 어시 (시트 득점순)', () => {
    const rows = [p('어시많음', { goals: 10, point: 30, assists: 9 }), p('점수많음', { goals: 10, point: 40, assists: 1 }),
      p('어시적음', { goals: 10, point: 30, assists: 2 })];
    expect(sortBy('goals', rows)).toEqual(['점수많음', '어시많음', '어시적음']);
  });

  it('어시: 어시 → 누적 POINT → 골 (시트 도움순)', () => {
    const rows = [p('골적음', { assists: 7, point: 30, goals: 1 }), p('골많음', { assists: 7, point: 30, goals: 6 }),
      p('점수많음', { assists: 7, point: 31, goals: 0 })];
    expect(sortBy('assists', rows)).toEqual(['점수많음', '골많음', '골적음']);
  });

  it('🍀 크로바: 크로바 → 누적 POINT (시트 크로바순)', () => {
    const rows = [p('A', { crova: 4, point: 10 }), p('B', { crova: 6, point: 1 }), p('C', { crova: 4, point: 20 })];
    expect(sortBy('crova', rows)).toEqual(['B', 'C', 'A']);
  });

  it('실점: 실점 → 실점률 → 누적 POINT (시트 실점상위)', () => {
    const rows = [p('A', { conceded: 5, concededRate: 1.0, point: 50 }), p('B', { conceded: 5, concededRate: 2.5, point: 1 }),
      p('C', { conceded: 5, concededRate: 1.0, point: 60 }), p('D', { conceded: 9, concededRate: 0.5 })];
    expect(sortBy('conceded', rows)).toEqual(['D', 'B', 'C', 'A']);
  });

  it('그 밖의 열(경기·CS·GK·실점률): 그 값 → 누적 POINT → 이름', () => {
    const rows = [p('다', { games: 5, point: 10 }), p('가', { games: 5, point: 10 }), p('나', { games: 5, point: 20 }), p('라', { games: 9 })];
    expect(sortBy('games', rows)).toEqual(['라', '나', '가', '다']);
  });

  it('PT: 포인트순 비교자와 같다', () => {
    expect(dashboardColumnComparator('point')).toBe(dashboardRankComparator);
  });

  it('선수: 가나다순', () => {
    expect(sortBy('name', [p('하'), p('가'), p('나')])).toEqual(['가', '나', '하']);
  });

  it('축구는 기존 열 정렬 그대로 — 그 값 → 골 → 어시 → 이름 (풋살 전용 변경)', () => {
    const rows = [p('점수많음', { games: 5, point: 40, goals: 1 }), p('골많음', { games: 5, point: 10, goals: 3 })];
    expect(sortBy('games', rows, { isSoccer: true })).toEqual(['골많음', '점수많음']);
    expect(sortBy('games', rows)).toEqual(['점수많음', '골많음']);
  });
});

describe('sessionRankComparator — 경기마감 최종 집계·오늘의 선수기록·보관소 (하루 단위)', () => {
  // 하루 기록 행 모양: owngoals 는 '개수'(양수), goguma 는 감점(음수), total 은 그날 총점.
  const r = (name, over) => ({ name, total: 0, goals: 0, assists: 0, owngoals: 0, cleanSheets: 0, crova: 0, goguma: 0, ...over });
  const sorted = (rows) => names([...rows].sort(sessionRankComparator));

  it('총점 내림차순', () => {
    expect(sorted([r('A', { total: 1 }), r('B', { total: 5 }), r('C', { total: -2 })])).toEqual(['B', 'A', 'C']);
  });

  it('총점 동점 → 자책이 많은 쪽 위 (개수 기준)', () => {
    expect(sorted([r('깨끗', { total: 3, goals: 3 }), r('자책', { total: 3, goals: 5, owngoals: 1 })])).toEqual(['자책', '깨끗']);
  });

  it('자책도 같으면 고구마 감점이 많은 쪽 위 (탄고구마 -2 > 고구마 -1)', () => {
    expect(sorted([r('고구마', { total: 2, goguma: -1 }), r('탄고구마', { total: 2, goguma: -2 })])).toEqual(['탄고구마', '고구마']);
  });

  it('감점까지 같으면 골 → 어시 → 클린시트 → 이름', () => {
    const rows = [r('하', { total: 2 }), r('가', { total: 2 }), r('클린', { total: 2, cleanSheets: 2 }),
      r('어시', { total: 2, assists: 2 }), r('골', { total: 2, goals: 2 })];
    expect(sorted(rows)).toEqual(['골', '어시', '클린', '가', '하']);
  });

  it('빈 값(undefined)도 0으로 다룬다', () => {
    expect(sorted([{ name: '나', total: 1 }, { name: '가', total: 1 }])).toEqual(['가', '나']);
  });
});

describe('sessionColumnComparator — 오늘의 선수기록 모달 열 정렬', () => {
  const r = (name, over) => ({ name, total: 0, goals: 0, assists: 0, owngoals: 0, cleanSheets: 0, crova: 0, goguma: 0, keeperGames: 0, conceded: 0, ...over });
  const sortBy = (key, rows) => names([...rows].sort(sessionColumnComparator(key)));

  it('🍠: 감점이 많은 순 (0인 사람이 위로 오던 버그) → 동점은 하루 포인트순', () => {
    const rows = [r('없음', { goguma: 0, total: 9 }), r('탄', { goguma: -2 }), r('고구마A', { goguma: -1, total: 1 }), r('고구마B', { goguma: -1, total: 4 })];
    expect(sortBy('goguma', rows)).toEqual(['탄', '고구마B', '고구마A', '없음']);
  });

  it('골: 골 많은 순 → 동점은 하루 포인트순(총점 → 자책 많은 쪽 …)', () => {
    const rows = [r('A', { goals: 2, total: 2 }), r('B', { goals: 2, total: 5 }), r('C', { goals: 3, total: 0 })];
    expect(sortBy('goals', rows)).toEqual(['C', 'B', 'A']);
  });

  it('합계 = sessionRankComparator, 선수 = 가나다순', () => {
    expect(sessionColumnComparator('total')).toBe(sessionRankComparator);
    expect(sortBy('name', [r('하'), r('가')])).toEqual(['가', '하']);
  });
});
