// apps-script/Code.js 의 moveSessionDate(2026-12-09 일회성 정정) — 가짜 시트로 돌려 본다.
// 실제 시트에서 편집기로 실행되는 함수라, 대상 행만 바뀌는지·칸 종류(날짜값/글자)가 유지되는지·
// 안전장치가 멈추는지를 적용 전에 여기서 확인한다.
//
// 경로 의존(fragile) — Code.js 의 함수 선언 형태가 바뀌면 이 테스트의 추출 정규식도 손봐야 한다.
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const codeJs = fs.readFileSync(path.resolve(__dirname, '../../../apps-script/Code.js'), 'utf8');

function extract(name) {
  const m = codeJs.match(new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}`));
  if (!m) throw new Error(`${name} 을 Code.js 에서 찾지 못했다`);
  return m[0];
}
const constLine = (name) => {
  const m = codeJs.match(new RegExp(`var ${name} = [^;]+;`));
  if (!m) throw new Error(`${name} 상수 없음`);
  return m[0];
};

const seoul = (d, opts) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', ...opts }).format(d);
const Utilities = {
  formatDate(d, tz, fmt) {
    expect(tz).toBe('Asia/Seoul');
    if (fmt === 'yyyy-MM-dd') return seoul(d, { year: 'numeric', month: '2-digit', day: '2-digit' });
    if (fmt === 'yyyyMMdd_HHmm') return '20261209_0100';
    throw new Error('모킹하지 않은 형식: ' + fmt);
  },
  parseDate(s, tz) {
    expect(tz).toBe('Asia/Seoul');
    const m = /^(\d{4})-(\d{2})-(\d{2}) 00:00:00$/.exec(s);
    return new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00+09:00`);
  },
};

// 행렬 기반 가짜 시트 — 1행 헤더.
function makeSS(tabs) {
  const sheets = {};
  const make = (name, grid) => {
    const sh = {
      grid, writes: 0,
      getName: () => name,
      getLastRow: () => grid.length,
      getLastColumn: () => grid[0].length,
      getRange(r, c, nr = 1, nc = 1) {
        return {
          getValues: () => grid.slice(r - 1, r - 1 + nr).map(row => row.slice(c - 1, c - 1 + nc)),
          getValue: () => grid[r - 1][c - 1],
          setValue: (v) => { sh.writes++; grid[r - 1][c - 1] = v; },
        };
      },
      copyTo: () => {
        const copy = make('(copy)', grid.map(row => row.slice()));
        copy.setName = (n) => { delete sheets['(copy)']; sheets[n] = copy; };
        return copy;
      },
    };
    sheets[name] = sh;
    return sh;
  };
  for (const [name, grid] of Object.entries(tabs)) make(name, grid);
  return {
    sheets,
    getSheetByName: (n) => sheets[n] || null,
    getSpreadsheetTimeZone: () => 'Asia/Seoul',
  };
}

function load(ss) {
  const body = [
    constLine('RAW_EVENTS_SHEET'), constLine('RAW_PLAYER_GAMES_SHEET'), constLine('RAW_MATCHES_SHEET'),
    extract('_backupSheet'), extract('_toDateStr'), extract('_toDateCell'),
    extract('moveSessionDate'), extract('_mastersCupDay1Opts'),
    extract('fixMastersCupDay1Date_dryRun'), extract('fixMastersCupDay1Date_apply'),
    'return { moveSessionDate, fixMastersCupDay1Date_dryRun, fixMastersCupDay1Date_apply };',
  ].join('\n');
  const SpreadsheetApp = { getActiveSpreadsheet: () => ss, flush() {} };
  const Logger = { log() {} };
  return new Function('SpreadsheetApp', 'Utilities', 'Logger', body)(SpreadsheetApp, Utilities, Logger);
}

const D = (ymd) => new Date(`${ymd}T00:00:00+09:00`);
const CUP = '마스터스컵 2026';
const GID = 'g_1790750028758';

// 필요한 열만 둔 축소판 — 함수는 헤더 이름으로 열을 찾는다.
function fixture() {
  return {
    '로그_매치': [
      ['team', 'sport', 'tournament_id', 'date', 'game_id', 'match_id'],
      ['마스터FC', '풋살', CUP, D('2026-09-30'), GID, 'R1_C0'],
      ['마스터FC', '풋살', CUP, '2026-09-30', GID, 'R1_C1'],                 // 글자로 굳은 칸
      ['마스터FC', '풋살', '', D('2026-09-23'), 'g_other', 'P1_C0'],
      ['하버FC', '축구', '', D('2026-09-30'), 'g_harbor', '1'],               // 다른 팀 같은 날
      ['마스터FC', '풋살', CUP, D('2026-10-08'), 'g_1791416439078', 'R1_C0'],
    ],
    '로그_이벤트': [
      ['team', 'sport', 'tournament_id', 'date', 'match_id', 'game_id'],
      ['마스터FC', '풋살', CUP, D('2026-09-30'), 'R1_C0', GID],
      ['마스터FC', '풋살', CUP, D('2026-09-30'), 'R1_C1', GID],
      ['하버FC', '축구', '', D('2026-09-30'), '1', 'g_harbor'],
    ],
    '로그_선수경기': [
      ['team', 'sport', 'tournament_id', 'date', 'player'],
      ['마스터FC', '풋살', CUP, D('2026-09-30'), 'A'],
      ['마스터FC', '풋살', CUP, '2026-09-30', 'B'],
      ['마스터FC', '풋살', '', D('2026-09-23'), 'A'],
      ['하버FC', '축구', '', D('2026-09-30'), 'Z'],
    ],
  };
}

let ss, fns;
beforeEach(() => { ss = makeSS(fixture()); fns = load(ss); });
const dateCol = (tab, row) => ss.sheets[tab].grid[row][3];

describe('moveSessionDate — 마스터스컵 첫날 09-30 → 10-01', () => {
  it('미리보기는 시트를 건드리지 않고 대상 행 수·칸 종류를 알려준다', () => {
    const r = fns.fixMastersCupDay1Date_dryRun();
    expect(r.success).toBe(true);
    expect(r.dryRun).toBe(true);
    expect(r.summary['로그_매치']).toEqual({ rows: 2, dateCells: 1, textCells: 1 });
    expect(r.summary['로그_이벤트']).toEqual({ rows: 2, dateCells: 2, textCells: 0 });
    expect(r.summary['로그_선수경기']).toEqual({ rows: 2, dateCells: 1, textCells: 1 });
    expect(Object.values(ss.sheets).reduce((s, sh) => s + sh.writes, 0)).toBe(0);
    expect(Object.keys(ss.sheets)).toHaveLength(3); // 백업 탭 없음
  });

  it('적용: 대상 행 date 만 10-01 로, 날짜값은 서울 자정 날짜값·글자는 글자로', () => {
    const r = fns.fixMastersCupDay1Date_apply();
    expect(r.success).toBe(true);
    expect(r.verify).toEqual({ '로그_매치': 'OK', '로그_이벤트': 'OK', '로그_선수경기': 'OK' });

    const m1 = dateCol('로그_매치', 1);
    expect(m1).toBeInstanceOf(Date);
    expect(seoul(m1, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }))
      .toBe('2026-10-01, 00:00');
    expect(dateCol('로그_매치', 2)).toBe('2026-10-01');
    expect(seoul(dateCol('로그_이벤트', 1), { year: 'numeric', month: '2-digit', day: '2-digit' })).toBe('2026-10-01');
    expect(seoul(dateCol('로그_이벤트', 2), { year: 'numeric', month: '2-digit', day: '2-digit' })).toBe('2026-10-01');
    expect(seoul(dateCol('로그_선수경기', 1), { year: 'numeric', month: '2-digit', day: '2-digit' })).toBe('2026-10-01');
    expect(dateCol('로그_선수경기', 2)).toBe('2026-10-01');

    // 대상 밖 행은 그대로
    expect(dateCol('로그_매치', 3)).toEqual(D('2026-09-23'));
    expect(dateCol('로그_매치', 4)).toEqual(D('2026-09-30'));   // 하버FC 같은 날
    expect(dateCol('로그_매치', 5)).toEqual(D('2026-10-08'));
    expect(dateCol('로그_이벤트', 3)).toEqual(D('2026-09-30'));
    expect(dateCol('로그_선수경기', 3)).toEqual(D('2026-09-23'));
    expect(dateCol('로그_선수경기', 4)).toEqual(D('2026-09-30'));

    // date 칸 외 쓰기 없음 — 대상 행 수만큼만
    expect(ss.sheets['로그_매치'].writes).toBe(2);
    expect(ss.sheets['로그_이벤트'].writes).toBe(2);
    expect(ss.sheets['로그_선수경기'].writes).toBe(2);

    // 세 탭 백업, 백업은 원래 날짜를 들고 있다
    expect(r.backups).toEqual(['로그_매치_백업_20261209_0100', '로그_이벤트_백업_20261209_0100', '로그_선수경기_백업_20261209_0100']);
    expect(ss.sheets['로그_매치_백업_20261209_0100'].grid[1][3]).toEqual(D('2026-09-30'));
  });

  it('두 번 실행하면 두 번째는 대상 세션이 없어 멈춘다(멱등)', () => {
    expect(fns.fixMastersCupDay1Date_apply().success).toBe(true);
    const again = fns.fixMastersCupDay1Date_apply();
    expect(again.success).toBe(false);
    expect(again.error).toContain('이미 행이 있음');
  });

  it('옮길 날짜에 이미 같은 팀·종목 행이 있으면 아무것도 안 바꾸고 멈춘다', () => {
    ss.sheets['로그_선수경기'].grid.push(['마스터FC', '풋살', '', D('2026-10-01'), 'X']);
    const r = fns.fixMastersCupDay1Date_apply();
    expect(r.success).toBe(false);
    expect(r.error).toContain('로그_선수경기 1행');
    expect(Object.values(ss.sheets).reduce((s, sh) => s + sh.writes, 0)).toBe(0);
  });

  it('원래 날짜에 다른 세션이 있으면(선수경기 행을 가를 수 없음) 멈춘다', () => {
    ss.sheets['로그_매치'].grid.push(['마스터FC', '풋살', '', D('2026-09-30'), 'g_same_day', 'P1_C0']);
    const r = fns.fixMastersCupDay1Date_apply();
    expect(r.success).toBe(false);
    expect(r.error).toContain('g_same_day');
    expect(Object.values(ss.sheets).reduce((s, sh) => s + sh.writes, 0)).toBe(0);
  });

  it('대상 세션이 로그_매치에 없으면 멈춘다', () => {
    const r = fns.moveSessionDate({ team: '마스터FC', sport: '풋살', gameId: 'g_none', tournamentId: CUP,
      fromDate: '2026-09-30', toDate: '2026-10-01', dryRun: false });
    // 09-30 에 g_1790750028758 이 있으니 "다른 세션" 가드가 먼저 막는다 — 어느 쪽이든 쓰기는 0
    expect(r.success).toBe(false);
    expect(Object.values(ss.sheets).reduce((s, sh) => s + sh.writes, 0)).toBe(0);
  });
});
