import { describe, it, expect } from 'vitest';
import { gameReducer, initialState } from '../useGameReducer';

// 2026-11-26 마스터FC 밀어내기 15경기: 「대진변경」으로 팀상운 vs 팀보영을 골랐는데
// 화면을 다시 열면 추천 대진(팀상운 vs 팀수찬)으로 되돌아갔다. 수동 대진이 PushMatchView
// 로컬 state 에만 있었기 때문 → reducer 의 pushState.suggestedMatch 로 올려 RTDB 에 남긴다.
const pushState = {
  winStreak: { teamIdx: 1, count: 2 },
  teamPlayCounts: { 0: 7, 1: 8, 2: 7, 3: 6 },
  teamTotalGoals: { 0: 4, 1: 7, 2: 1, 3: 4 },
  lastLoser: 2,
  forcedRest: null,
  suggestedMatch: { home: 1, away: 3 },
};
const base = () => ({
  ...initialState,
  matchMode: 'push',
  teamCount: 4,
  teamNames: ['팀보영', '팀상운', '팀종현', '팀수찬'],
  pushState,
});

describe('gameReducer — SET_PUSH_MATCH (밀어내기 수동 대진변경)', () => {
  it('pushState.suggestedMatch 를 고른 대진으로 바꾸고 나머지 pushState 는 그대로 둔다', () => {
    const next = gameReducer(base(), { type: 'SET_PUSH_MATCH', home: 1, away: 0 });
    expect(next.pushState.suggestedMatch).toEqual({ home: 1, away: 0 });
    expect(next.pushState.winStreak).toEqual(pushState.winStreak);
    expect(next.pushState.teamPlayCounts).toEqual(pushState.teamPlayCounts);
    expect(next.pushState.lastLoser).toBe(2);
    // 원본 불변
    expect(pushState.suggestedMatch).toEqual({ home: 1, away: 3 });
  });

  it('같은 팀끼리·범위 밖 인덱스는 무시한다', () => {
    const s = base();
    expect(gameReducer(s, { type: 'SET_PUSH_MATCH', home: 1, away: 1 })).toBe(s);
    expect(gameReducer(s, { type: 'SET_PUSH_MATCH', home: 1, away: 4 })).toBe(s);
    expect(gameReducer(s, { type: 'SET_PUSH_MATCH', home: -1, away: 0 })).toBe(s);
    expect(gameReducer(s, { type: 'SET_PUSH_MATCH', home: 1, away: null })).toBe(s);
  });

  it('pushState 가 없으면(밀어내기 아님) 아무것도 하지 않는다', () => {
    const s = { ...base(), matchMode: 'schedule', pushState: null };
    expect(gameReducer(s, { type: 'SET_PUSH_MATCH', home: 1, away: 0 })).toBe(s);
  });
});
