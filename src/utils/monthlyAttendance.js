// 대시보드 「월별 평균 참석」 카드의 계산 — 순수 함수.
//
// 정의: 경기일마다 참석 인원(같은 날 여러 경기를 뛰어도 1명)을 세고, 그 달 경기일들의 평균을 낸다.
// 용병·게스트도 사람이므로 포함한다(행에 이름이 있으면 참석). 정규/대회 구분 같은 필터는
// 호출부 몫 — 이 함수는 받은 행을 전부 센다.
//
// 연 평균은 월 평균의 평균이 아니라 경기일 가중(총 인원 ÷ 총 경기일)이다. 경기일이 1일뿐인 달이
// 4일인 달과 같은 무게를 가지면 연 평균이 한 날에 끌려간다.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

function dayKey(v) {
  if (typeof v !== 'string') return null;
  const m = DATE_RE.exec(v);
  if (!m) return null;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

// rows: [{ [dateKey]: 'YYYY-MM-DD…', [nameKey]: '이름' }]
// → { years: [{ year, days, total, avg, months: [{ month, days, total, avg|null } × 12] }] } (연도 오름차순)
//   유효한 행이 하나도 없으면 null.
export function buildMonthlyAttendance(rows, { dateKey = 'date', nameKey = 'player' } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return null;

  const byDay = new Map(); // 'YYYY-MM-DD' → Set(이름)
  for (const r of rows) {
    const d = dayKey(r?.[dateKey]);
    const name = typeof r?.[nameKey] === 'string' ? r[nameKey].trim() : '';
    if (!d || !name) continue;
    if (!byDay.has(d)) byDay.set(d, new Set());
    byDay.get(d).add(name);
  }
  if (byDay.size === 0) return null;

  const byYear = new Map(); // year → [12 × { days, total }]
  for (const [d, names] of byDay) {
    const year = Number(d.slice(0, 4));
    const mi = Number(d.slice(5, 7)) - 1;
    if (!byYear.has(year)) byYear.set(year, Array.from({ length: 12 }, () => ({ days: 0, total: 0 })));
    const cell = byYear.get(year)[mi];
    cell.days += 1;
    cell.total += names.size;
  }

  const years = [...byYear.keys()].sort((a, b) => a - b).map(year => {
    const cells = byYear.get(year);
    const months = cells.map((c, i) => ({
      month: i + 1, days: c.days, total: c.total, avg: c.days ? c.total / c.days : null,
    }));
    const days = cells.reduce((s, c) => s + c.days, 0);
    const total = cells.reduce((s, c) => s + c.total, 0);
    return { year, days, total, avg: days ? total / days : null, months };
  });
  return { years };
}
