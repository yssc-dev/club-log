// MonthlyAttendanceCard 실렌더(act) — 계산 결과가 화면 숫자로 꽂히는지, 종목별 출처 배선이 맞는지.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import MonthlyAttendanceCard, { MonthlyAttendanceView } from '../MonthlyAttendanceCard';
import { buildMonthlyAttendance } from '../../../../utils/monthlyAttendance';

const getSpy = vi.fn();
vi.mock('../../../../services/sheetCache', () => ({
  default: { get: (...args) => getSpy(...args) },
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const C = {
  accent: 'blue', gray: 'gray', grayLight: 'lightgray', grayDarker: 'darkgray',
  white: 'black', card: 'white', borderColor: 'silver',
};
const ds = { section: {}, sectionTitle: {}, card: {} };

const pg = (date, player, o = {}) => ({ date, player, ...o });
const names = (n) => Array.from({ length: n }, (_, i) => `P${i}`);
const day = (date, n, o) => names(n).map(p => pg(date, p, o));

let container, root;
beforeEach(() => { getSpy.mockReset(); container = document.createElement('div'); document.body.appendChild(container); });
afterEach(() => { act(() => root?.unmount()); container.remove(); });

async function render(el) {
  await act(async () => { root = createRoot(container); root.render(el); });
}

// SVG text 를 칸 순서대로 — 표 행(평균/경기일)이 월 칸에 맞춰 들어갔는지 본다.
const svgTexts = () => [...container.querySelectorAll('svg text')].map(t => t.textContent);

describe('MonthlyAttendanceView', () => {
  it('한 해: 월별 평균·경기일이 칸마다, 빈 달은 –, 연 요약·NaN 없음', async () => {
    const data = buildMonthlyAttendance([
      ...day('2026-01-08', 30), ...day('2026-01-15', 26),   // 1월 평균 28.0, 2일
      ...day('2026-03-05', 21),                             // 3월 21.0, 1일
    ]);
    await render(createElement(MonthlyAttendanceView, { data, note: '컵대회 경기일 포함', C, ds }));
    const text = container.textContent;
    expect(text).toContain('월별 평균 참석');
    expect(text).toContain('2026년 경기일 3일 · 평균 25.7명'); // 77/3 — 월 평균의 평균(24.5)이 아님
    expect(text).toContain('컵대회 경기일 포함');
    expect(text).not.toContain('NaN');

    const t = svgTexts();
    // 1월 칸: 월 라벨 → 평균 → 경기일 순서
    const jan = t.indexOf('1월');
    expect(t.slice(jan, jan + 3)).toEqual(['1월', '28.0', '2']);
    const feb = t.indexOf('2월');
    expect(t.slice(feb, feb + 3)).toEqual(['2월', '–', '–']);
    const mar = t.indexOf('3월');
    expect(t.slice(mar, mar + 3)).toEqual(['3월', '21.0', '1']);
    // 한 해뿐이면 범례 없음, 행 이름은 연도 없이
    expect(t).toContain('평균');
    expect(t).toContain('경기일');
    expect(t.some(s => s.startsWith("'26"))).toBe(false);
    // 막대는 경기가 있는 달만(1월·3월)
    expect(container.querySelectorAll('svg path')).toHaveLength(2);
  });

  it('두 해: 최근 2개 연도만, 범례·연도 붙은 행 이름, 달마다 막대 2개까지', async () => {
    const data = buildMonthlyAttendance([
      ...day('2024-01-04', 10),
      ...day('2025-01-09', 20), ...day('2025-02-06', 22),
      ...day('2026-01-08', 30),
    ]);
    await render(createElement(MonthlyAttendanceView, { data, C, ds }));
    const t = svgTexts();
    expect(container.textContent).toContain('2025');
    expect(container.textContent).toContain('2026');
    expect(container.textContent).not.toContain('2024');
    expect(t).toEqual(expect.arrayContaining(["'26 평균", "'25 평균", "'26 경기일", "'25 경기일"]));
    const jan = t.indexOf('1월');
    // 올해 평균 → 작년 평균 → 올해 경기일 → 작년 경기일
    expect(t.slice(jan, jan + 5)).toEqual(['1월', '30.0', '20.0', '1', '1']);
    // 1월 2개 + 2월(작년만) 1개
    expect(container.querySelectorAll('svg path')).toHaveLength(3);
  });

  it('데이터가 없으면 「참석 기록 없음」', async () => {
    await render(createElement(MonthlyAttendanceView, { data: null, C, ds }));
    expect(container.textContent).toContain('참석 기록 없음');
  });
});

describe('MonthlyAttendanceCard — 출처 배선', () => {
  it('풋살은 정규+컵 전체(allPlayerGameLog)를 같은 종목으로 읽고 컵 경기일도 센다', async () => {
    getSpy.mockResolvedValue([
      ...day('2026-09-03', 28),
      ...day('2026-10-08', 29, { tournament_id: 'cup1' }),
    ]);
    await render(createElement(MonthlyAttendanceCard, { activeSport: '풋살', C, ds }));
    expect(getSpy).toHaveBeenCalledWith('allPlayerGameLog', { sport: '풋살' });
    const t = svgTexts();
    const oct = t.indexOf('10월');
    expect(t.slice(oct, oct + 3)).toEqual(['10월', '29.0', '1']);
  });

  it('출처가 등록되지 않은 종목(축구)은 조회도 렌더도 하지 않는다', async () => {
    await render(createElement(MonthlyAttendanceCard, { activeSport: '축구', C, ds }));
    expect(getSpy).not.toHaveBeenCalled();
    expect(container.textContent).toBe('');
  });

  it('조회 실패는 0명이 아니라 실패로 보여준다', async () => {
    getSpy.mockRejectedValue(new Error('로그_선수경기 조회 실패: 응답 없음'));
    await render(createElement(MonthlyAttendanceCard, { activeSport: '풋살', C, ds }));
    expect(container.textContent).toContain('참석 기록을 불러오지 못했습니다');
    expect(container.querySelector('svg')).toBeNull();
  });
});
