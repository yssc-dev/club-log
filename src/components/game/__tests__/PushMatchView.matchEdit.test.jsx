import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../../../hooks/useTheme';
import { gameReducer, initialState } from '../../../hooks/useGameReducer';
import PushMatchView from '../PushMatchView';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (q) => ({ matches: false, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){} }),
});

// 2026-11-26 마스터FC 밀어내기 15경기 재현: 추천은 팀상운 vs 팀수찬, 실제로는 팀상운 vs 팀보영.
// 「대진변경」으로 팀보영을 골라도 화면을 다시 열면(컴포넌트 재마운트) 팀수찬으로 돌아갔다.
const teams = [['A1', 'A2'], ['B1', 'B2'], ['C1', 'C2'], ['D1', 'D2']];
const teamNames = ['팀보영', '팀상운', '팀종현', '팀수찬'];
const pushState = {
  winStreak: { teamIdx: 1, count: 2 },
  teamPlayCounts: { 0: 7, 1: 8, 2: 7, 3: 6 },
  teamTotalGoals: { 0: 4, 1: 7, 2: 1, 3: 4 },
  lastLoser: 2,
  forcedRest: null,
  suggestedMatch: { home: 1, away: 3 },
};

const props = (over = {}) => ({
  teams, teamNames, teamColorIndices: [0, 1, 2, 3],
  gks: {}, gksHistory: {}, allEvents: [],
  onRecordEvent(){}, onUndoEvent(){}, onDeleteEvent(){}, onEditEvent(){},
  onConfirmPushRound: vi.fn(), onUnconfirmLastRound(){}, completedMatches: [],
  attendees: teams.flat(), onGkChange(){},
  liveMercs: {}, onAddLiveMerc(){}, onRemoveLiveMerc(){},
  onEditPastGk(){}, onEditPastMercAdd(){}, onEditPastMercRemove(){},
  absentees: {}, onToggleAbsent(){},
  pushState,
  onSetPushMatch: vi.fn(),
  styles: new Proxy({}, { get: (_, k) => (typeof k === 'string' && k.startsWith('btn') ? () => ({}) : {}) }),
  ...over,
});

let container, root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (p) => act(() => root.render(createElement(ThemeProvider, null, createElement(PushMatchView, p))));
const remount = (p) => {
  act(() => root.unmount());
  root = createRoot(container);
  render(p);
};
const clickButton = (label) => {
  const btn = [...container.querySelectorAll('button')].find(b => b.textContent.trim() === label);
  expect(btn, `버튼 「${label}」`).toBeTruthy();
  act(() => btn.click());
};
// 라이브 경기 코트에 보이는 선수(팀 이름은 상단 출전횟수 칸에 항상 4팀 다 나오므로 선수로 판별)
const shows = (player) => container.textContent.includes(player);

// 잔류팀 팀상운을 둔 채 도전팀을 팀보영으로 바꾼다
const pickBoyoung = () => {
  clickButton('대진변경');
  clickButton('팀보영');
  clickButton('확인');
};

describe('PushMatchView 대진변경 — 화면을 다시 열어도 유지', () => {
  it('확인을 누르면 고른 대진을 onSetPushMatch(잔류팀, 도전팀)로 올린다', () => {
    const p = props();
    render(p);
    pickBoyoung();
    expect(p.onSetPushMatch).toHaveBeenCalledWith(1, 0);
  });

  it('리듀서에 저장된 대진은 재마운트 후에도 그대로 보인다 (팀수찬으로 돌아가지 않음)', () => {
    let state = { ...initialState, matchMode: 'push', teamCount: 4, teams, teamNames, pushState };
    const onSetPushMatch = (home, away) => { state = gameReducer(state, { type: 'SET_PUSH_MATCH', home, away }); };

    render(props({ onSetPushMatch }));
    expect(shows('D1')).toBe(true); // 추천: 팀상운 vs 팀수찬
    pickBoyoung();

    remount(props({ pushState: state.pushState, onSetPushMatch }));
    expect(shows('B1')).toBe(true);
    expect(shows('A1')).toBe(true);
    expect(shows('D1')).toBe(false);
  });

  it('다른 기기가 바꾼 대진(pushState prop)이 들어오면 그 대진을 보여준다', () => {
    render(props());
    expect(shows('D1')).toBe(true);
    render(props({ pushState: { ...pushState, suggestedMatch: { home: 1, away: 0 } } }));
    expect(shows('A1')).toBe(true);
    expect(shows('D1')).toBe(false);
  });
});
