// src/components/dashboard/analytics/MonthlyAttendanceCard.jsx
// 대시보드 「월별 평균 참석」 카드 — 1~12월 세로 막대 + 막대 아래 같은 칸에 맞춘 숫자 표.
//
// 계산은 utils/monthlyAttendance 단일 소스. 연도는 데이터에서 뽑고 최근 2개 연도까지 나란히
// 그린다(작년=흐린 회색, 올해=강조색). 데이터가 한 해뿐이면 막대 하나씩 — 다음 해가 되면
// 별도 작업 없이 비교 막대가 생긴다.
//
// 숫자는 막대 위가 아니라 막대 바로 아래 표 행에 칸을 맞춰 둔다(12개 막대마다 숫자를 얹으면
// 두 해 비교 때 라벨이 겹친다). 표가 곧 값 라벨이자 표 보기다.
//
// 대시보드는 로그_선수경기를 읽지 않으므로 이 컴포넌트가 자기 fetch를 소유한다(지연 로드) —
// RecentFormTop3·DefenseTopCards와 같은 규약.
import { useEffect, useMemo, useState } from 'react';
import SheetCache from '../../../services/sheetCache';
import { buildMonthlyAttendance } from '../../../utils/monthlyAttendance';

// 종목별 참석 출처. 여기 없는 종목은 카드를 그리지 않는다(하버FC·테니스는 2026-12 보류).
const SOURCES = {
  // 정규 + 마스터스컵 전체 행. 컵 경기일도 팀의 정기 경기일이다 — 정규만 쓰면 컵이 열린 10월이 통째로 빈다.
  '풋살': { dataset: 'allPlayerGameLog', dateKey: 'date', nameKey: 'player', note: '컵대회 경기일 포함' },
};

const TITLE = '📅 월별 평균 참석';
const fmtAvg = (v) => (v == null ? '–' : v.toFixed(1));

// 위가 둥근 막대(바닥은 기준선에 붙어 각지게).
function barPath(x, y, w, h) {
  const r = Math.min(2, w / 2, h);
  const b = y + h;
  return `M${x},${b}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${b}Z`;
}

export function MonthlyAttendanceView({ data, note, C, ds }) {
  const shown = useMemo(() => (data?.years || []).slice(-2), [data]);

  if (!shown.length) {
    return (
      <div style={ds.section}>
        <div style={ds.sectionTitle}>{TITLE}</div>
        <div style={{ ...ds.card, fontSize: 12, color: C.gray }}>참석 기록 없음</div>
      </div>
    );
  }

  const cur = shown[shown.length - 1];
  const prev = shown.length > 1 ? shown[0] : null;
  const colorOf = (y) => (y === cur ? C.accent : C.grayLight);
  const yy = (y) => String(y.year).slice(2);

  // ── 기하 (viewBox 고정 폭 → 화면 폭에 맞춰 같은 비율로 확대) ──
  const vW = 320;
  const labelW = 46;                 // 왼쪽 행 이름 칸
  const plotX = labelW;
  const plotW = vW - labelW - 2;
  const step = plotW / 12;
  const padT = 8;
  const plotH = 84;
  const baseY = padT + plotH;
  const monthY = baseY + 11;
  const rowH = 12;
  const rows = [
    ...shown.slice().reverse().map(y => ({ kind: 'avg', y, label: prev ? `'${yy(y)} 평균` : '평균' })),
    ...shown.slice().reverse().map(y => ({ kind: 'days', y, label: prev ? `'${yy(y)} 경기일` : '경기일' })),
  ];
  const rowsTop = monthY + 8;
  const vH = rowsTop + rows.length * rowH + 2;

  const maxAvg = Math.max(...shown.flatMap(y => y.months.map(m => m.avg || 0)), 1);
  const yMax = Math.ceil(maxAvg / 5) * 5;
  const hOf = (v) => (v ? (v / yMax) * plotH : 0);

  const barW = prev ? Math.min(8, step * 0.34) : Math.min(14, step * 0.55);
  const gap = 2;
  const barX = (i, y) => {
    const cx = plotX + (i + 0.5) * step;
    if (!prev) return cx - barW / 2;
    return y === prev ? cx - gap / 2 - barW : cx + gap / 2;
  };
  const curAvgY = cur.avg ? baseY - hOf(cur.avg) : null;

  return (
    <div style={ds.section}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <div style={ds.sectionTitle}>{TITLE}</div>
        <div style={{ fontSize: 10, color: C.gray, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
          {cur.year}년 경기일 {cur.days}일 · 평균 {fmtAvg(cur.avg)}명
        </div>
      </div>
      <div style={ds.card}>
        {prev && (
          <div style={{ display: 'flex', gap: 12, fontSize: 11, color: C.gray, marginBottom: 6 }}>
            {shown.map(y => (
              <span key={y.year} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: colorOf(y), display: 'inline-block' }} />
                {y.year}
              </span>
            ))}
          </div>
        )}
        <svg viewBox={`0 0 ${vW} ${vH}`} style={{ width: '100%', display: 'block' }}
          role="img" aria-label={`${shown.map(y => y.year).join('·')}년 월별 경기일 평균 참석 인원 막대 차트`}>
          {/* 기준선 */}
          <line x1={plotX} y1={baseY} x2={plotX + plotW} y2={baseY} stroke={C.grayDarker} strokeWidth={0.75} />

          {/* 올해 연평균 기준선 — 어느 달이 평소보다 많았는지 */}
          {curAvgY != null && (
            <g>
              <line x1={plotX} y1={curAvgY} x2={plotX + plotW} y2={curAvgY}
                stroke={C.gray} strokeWidth={0.6} strokeDasharray="2 2" />
              <text x={plotX - 4} y={curAvgY + 2.5} textAnchor="end" fontSize={7} fill={C.gray}
                style={{ fontVariantNumeric: 'tabular-nums' }}>{prev ? `'${yy(cur)} 평균` : '연평균'} {fmtAvg(cur.avg)}</text>
            </g>
          )}

          {Array.from({ length: 12 }, (_, i) => {
            const cx = plotX + (i + 0.5) * step;
            const tip = shown.map(y => {
              const m = y.months[i];
              return m.days ? `${y.year}년 ${i + 1}월 · 경기일 ${m.days}일 · 평균 ${fmtAvg(m.avg)}명` : `${y.year}년 ${i + 1}월 · 경기 없음`;
            }).join('\n');
            return (
              <g key={i}>
                <title>{tip}</title>
                {/* 막대보다 넓은 터치·호버 영역 */}
                <rect x={plotX + i * step} y={0} width={step} height={vH} fill="transparent" />
                {shown.map(y => {
                  const h = hOf(y.months[i].avg);
                  return h > 0
                    ? <path key={y.year} d={barPath(barX(i, y), baseY - h, barW, h)} fill={colorOf(y)} />
                    : null;
                })}
                <text x={cx} y={monthY} textAnchor="middle" fontSize={8} fill={C.gray}>{i + 1}월</text>
                {rows.map((r, ri) => {
                  const m = r.y.months[i];
                  const v = r.kind === 'avg' ? fmtAvg(m.avg) : (m.days ? String(m.days) : '–');
                  const strong = r.kind === 'avg' && r.y === cur && m.days > 0;
                  return (
                    <text key={ri} x={cx} y={rowsTop + ri * rowH + 8} textAnchor="middle"
                      fontSize={r.kind === 'avg' ? 8 : 7.5} fontWeight={strong ? 600 : 400}
                      fill={m.days ? (strong ? C.white : C.gray) : C.grayLight}
                      style={{ fontVariantNumeric: 'tabular-nums' }}>{v}</text>
                  );
                })}
              </g>
            );
          })}

          {/* 행 이름 */}
          {rows.map((r, ri) => (
            <text key={ri} x={0} y={rowsTop + ri * rowH + 8} fontSize={7.5} fill={C.gray}>{r.label}</text>
          ))}
        </svg>
      </div>
      <div style={{ fontSize: 10, color: C.gray, marginTop: 6, lineHeight: 1.5 }}>
        경기일마다 참석 인원을 세어 월별로 평균(용병 포함, 같은 날 여러 경기는 1명){note ? `. ${note}` : ''}
      </div>
    </div>
  );
}

export default function MonthlyAttendanceCard({ activeSport, C, ds }) {
  const src = SOURCES[activeSport];
  // 로드된 종목을 데이터와 한 덩어리로 — 종목 전환 직후 이전 종목 카드가 남지 않게(loadedSport 가드).
  const [loaded, setLoaded] = useState({ sport: null, rows: [], error: null });

  useEffect(() => {
    if (!src) return undefined;
    let alive = true;
    SheetCache.get(src.dataset, { sport: activeSport })
      .then(rows => { if (alive) setLoaded({ sport: activeSport, rows: rows || [], error: null }); })
      .catch(err => { if (alive) setLoaded({ sport: activeSport, rows: [], error: err?.message || '조회 실패' }); });
    return () => { alive = false; };
  }, [activeSport, src]);

  const data = useMemo(
    () => (src && loaded.sport === activeSport ? buildMonthlyAttendance(loaded.rows, src) : null),
    [src, loaded, activeSport]
  );

  if (!src) return null;
  if (loaded.sport !== activeSport || loaded.error) {
    return (
      <div style={ds.section}>
        <div style={ds.sectionTitle}>{TITLE}</div>
        <div style={{ ...ds.card, fontSize: 12, color: C.gray }}>
          {loaded.error ? `참석 기록을 불러오지 못했습니다 (${loaded.error})` : '불러오는 중...'}
        </div>
      </div>
    );
  }
  return <MonthlyAttendanceView data={data} note={src.note} C={C} ds={ds} />;
}
