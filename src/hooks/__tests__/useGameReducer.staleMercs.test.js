import { describe, it, expect } from 'vitest';
import { gameReducer, initialState } from '../useGameReducer';

// 2026-12-23 마스터FC 밀어내기 14경기: 추천 대진(팀영문 vs 팀희종)에 팀종현의 차동헌·김종현을
// 용병 키퍼로 넣은 뒤 「대진변경」으로 팀성태 vs 팀종현이 됐는데, 옛 용병 기록이 남아
// 두 사람이 자기 팀(팀종현) 확정 명단에서 사라졌다. 11경기 우상운도 같은 원인.
const teams = [
  ['오희종', '박형조'],
  ['김성태', '박재운'],
  ['김종현', '정보영', '차동헌'],
  ['이영문', '남인진'],
];
const teamNames = ['팀희종', '팀성태', '팀종현', '팀영문'];
const run = (s, ...actions) => actions.reduce(gameReducer, s);
const merc = (matchId, player, teamIdx) => ({ type: 'ADD_LIVE_MERC', matchId, player, teamIdx });
const result = (matchId, homeIdx, awayIdx, homeGk, awayGk) => ({
  matchId, homeIdx, awayIdx, homeTeam: teamNames[homeIdx], awayTeam: teamNames[awayIdx],
  homeGk, awayGk, homeScore: 0, awayScore: 0,
});

describe('밀어내기 — 대진변경 후 옛 대진 용병 정리', () => {
  const base = () => ({
    ...initialState, matchMode: 'push', phase: 'match', teamCount: 4, teams, teamNames,
    pushState: { suggestedMatch: { home: 3, away: 0 } },
  });
  const confirm = (s) => gameReducer(s, {
    type: 'CONFIRM_PUSH_ROUND', matchResult: result('P1_C0', 1, 2, '박재운', '박형조'), newPushState: s.pushState,
  });

  it('새 대진에 없는 팀의 용병과 그 GK 지정을 지우고, 확정 명단에 원소속 선수가 남는다', () => {
    let s = run({ ...base(), gks: { 0: '차동헌', 3: '김종현', 1: '박재운' } },
      merc('P1_C0', '차동헌', 0), merc('P1_C0', '김종현', 3),
      { type: 'SET_PUSH_MATCH', home: 1, away: 2 });
    expect(s.liveMercs).toEqual({});
    expect(s.gks).toEqual({ 1: '박재운' });
    s = confirm(run(s, merc('P1_C0', '박형조', 2)));
    expect(s.completedMatches[0].awayPlayers).toEqual(['김종현', '정보영', '차동헌', '박형조']);
    expect(s.completedMatches[0].mercenaries).toEqual([{ player: '박형조', teamIdx: 2 }]);
  });

  it('계속 뛰는 팀의 용병·GK와 휴식은 유지하고, 빠진 용병의 휴식만 지운다', () => {
    const s = run({
      ...base(), gks: { 0: '정보영', 3: '김종현' },
      absentees: { P1_C0: { 0: ['오희종'], 3: ['김종현'] } },
      liveMercs: { P1_C0: [{ player: '정보영', teamIdx: 0 }, { player: '김종현', teamIdx: 3 }] },
    }, { type: 'SET_PUSH_MATCH', home: 0, away: 1 });
    expect(s.liveMercs).toEqual({ P1_C0: [{ player: '정보영', teamIdx: 0 }] });
    expect(s.gks).toEqual({ 0: '정보영' });
    expect(s.absentees).toEqual({ P1_C0: { 0: ['오희종'] } });
  });

  it('대진변경을 거치지 않고 남은 용병도 확정 때 걸러진다', () => {
    const s = confirm({
      ...base(), gks: { 0: '차동헌', 1: '박재운', 2: '박형조' },
      liveMercs: { P1_C0: [{ player: '차동헌', teamIdx: 0 }, { player: '박형조', teamIdx: 2 }] },
    });
    expect(s.completedMatches[0].awayPlayers).toEqual(['김종현', '정보영', '차동헌', '박형조']);
    expect(s.completedMatches[0].mercenaries).toEqual([{ player: '박형조', teamIdx: 2 }]);
    expect(s.gksHistory[0]).toEqual({ 1: '박재운', 2: '박형조' });
  });
});

describe('자유대진 — 대진 재선택 후 옛 대진 용병 정리', () => {
  const base = () => ({
    ...initialState, matchMode: 'free', phase: 'match', teamCount: 4, courtCount: 2, teams, teamNames,
    freeCourtMatches: { 0: { home: 3, away: 0 } },
  });

  it('그 코트의 옛 팀 용병만 지우고 다른 코트 용병은 그대로 둔다', () => {
    const s = run(base(), merc('F1_C0', '차동헌', 0), merc('F2_C1', '남인진', 1),
      { type: 'SET_FREE_COURT_MATCH', courtIdx: 0, home: 3, away: 2 });
    expect(s.liveMercs).toEqual({ F2_C1: [{ player: '남인진', teamIdx: 1 }] });
  });

  it('두 코트 확정: 한 코트의 유령 용병이 다른 코트 명단에서 선수를 빼지 않는다', () => {
    const s = gameReducer({ ...base(), liveMercs: { F1_C0: [{ player: '차동헌', teamIdx: 1 }] } }, {
      type: 'CONFIRM_FREE_ROUND',
      results: [result('F1_C0', 3, 0, '이영문', '오희종'), result('F2_C1', 1, 2, '박재운', '정보영')],
    });
    expect(s.completedMatches[1].awayPlayers).toEqual(teams[2]);
    expect(s.completedMatches[0].mercenaries).toEqual([]);
  });

  it('한 코트 확정(FINISH_MATCH)에서도 걸러진다', () => {
    const s = gameReducer({ ...base(), liveMercs: { F1_C0: [{ player: '차동헌', teamIdx: 0 }] } },
      { type: 'FINISH_MATCH', match: result('F1_C0', 1, 2, '박재운', '정보영') });
    expect(s.completedMatches[0].awayPlayers).toEqual(teams[2]);
  });
});
