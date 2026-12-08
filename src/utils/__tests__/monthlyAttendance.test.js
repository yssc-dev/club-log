import { describe, it, expect } from 'vitest';
import { buildMonthlyAttendance } from '../monthlyAttendance';

const pg = (date, player, o = {}) => ({ date, player, ...o });

describe('buildMonthlyAttendance — 경기일별 참석 인원의 월 평균', () => {
  it('같은 날 같은 선수는 1명으로 센다(로그_선수경기 중복 행·여러 경기 출전)', () => {
    const r = buildMonthlyAttendance([
      pg('2026-01-08', 'A'), pg('2026-01-08', 'A'), pg('2026-01-08', 'B'),
    ]);
    const jan = r.years[0].months[0];
    expect(jan).toEqual({ month: 1, days: 1, total: 2, avg: 2 });
  });

  it('월 평균 = 그 달 경기일별 인원의 평균', () => {
    const r = buildMonthlyAttendance([
      // 1월: 3명, 1명 → 평균 2
      pg('2026-01-08', 'A'), pg('2026-01-08', 'B'), pg('2026-01-08', 'C'),
      pg('2026-01-15', 'A'),
      // 2월: 4명 하루
      pg('2026-02-05', 'A'), pg('2026-02-05', 'B'), pg('2026-02-05', 'C'), pg('2026-02-05', 'D'),
    ]);
    const [jan, feb] = r.years[0].months;
    expect(jan).toEqual({ month: 1, days: 2, total: 4, avg: 2 });
    expect(feb).toEqual({ month: 2, days: 1, total: 4, avg: 4 });
  });

  it('1~12월 12칸을 항상 채우고, 경기 없는 달은 days 0·avg null', () => {
    const r = buildMonthlyAttendance([pg('2026-03-05', 'A')]);
    const months = r.years[0].months;
    expect(months).toHaveLength(12);
    expect(months.map(m => m.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(months[0]).toEqual({ month: 1, days: 0, total: 0, avg: null });
    expect(months[2].avg).toBe(1);
  });

  it('연 평균은 월 평균의 평균이 아니라 경기일 가중(총 인원 ÷ 총 경기일)', () => {
    const r = buildMonthlyAttendance([
      // 1월: 10명 하루
      ...'ABCDEFGHIJ'.split('').map(n => pg('2026-01-08', n)),
      // 2월: 1명씩 3일
      pg('2026-02-05', 'A'), pg('2026-02-12', 'A'), pg('2026-02-19', 'A'),
    ]);
    const y = r.years[0];
    expect(y.days).toBe(4);
    expect(y.total).toBe(13);
    expect(y.avg).toBeCloseTo(13 / 4); // 월 평균의 평균이면 (10+1)/2 = 5.5
  });

  it('연도별로 나눠 오름차순으로 돌려준다', () => {
    const r = buildMonthlyAttendance([
      pg('2026-01-08', 'A'), pg('2025-01-09', 'A'), pg('2025-01-09', 'B'),
    ]);
    expect(r.years.map(y => y.year)).toEqual([2025, 2026]);
    expect(r.years[0].months[0].avg).toBe(2);
    expect(r.years[1].months[0].avg).toBe(1);
  });

  it('대회(컵) 행도 그대로 센다 — 거르는 건 호출부 몫', () => {
    const r = buildMonthlyAttendance([
      pg('2026-10-08', 'A', { tournament_id: 'cup1' }), pg('2026-10-08', 'B', { tournament_id: 'cup1' }),
    ]);
    expect(r.years[0].months[9]).toEqual({ month: 10, days: 1, total: 2, avg: 2 });
  });

  it('이름 앞뒤 공백은 같은 사람으로, 빈 이름·잘못된 날짜는 버린다', () => {
    const r = buildMonthlyAttendance([
      pg('2026-01-08', ' A '), pg('2026-01-08', 'A'),
      pg('2026-01-08', ''), pg('2026-01-08', null),
      pg('', 'B'), pg(null, 'B'), pg('2026/01/08', 'B'), pg('2026-13-01', 'B'),
    ]);
    expect(r.years).toHaveLength(1);
    expect(r.years[0].months[0]).toEqual({ month: 1, days: 1, total: 1, avg: 1 });
  });

  it('날짜 뒤에 시각이 붙어 와도 앞 10자리로 경기일을 정한다', () => {
    const r = buildMonthlyAttendance([pg('2026-01-08T00:00:00.000Z', 'A'), pg('2026-01-08', 'B')]);
    expect(r.years[0].months[0]).toEqual({ month: 1, days: 1, total: 2, avg: 2 });
  });

  it('이름·날짜 키를 바꿔 쓸 수 있다(선수기록보관소·테니스 행 대비)', () => {
    const r = buildMonthlyAttendance(
      [{ day: '2026-01-06', name: 'A' }, { day: '2026-01-06', name: 'B' }],
      { dateKey: 'day', nameKey: 'name' },
    );
    expect(r.years[0].months[0].avg).toBe(2);
  });

  it('유효한 행이 없으면 null', () => {
    expect(buildMonthlyAttendance([])).toBeNull();
    expect(buildMonthlyAttendance(null)).toBeNull();
    expect(buildMonthlyAttendance([pg('', 'A')])).toBeNull();
  });
});
