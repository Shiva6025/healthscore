/** HealthDashboard — 4-dimension radial + progress bars */

const DIM_CONFIG = {
  coverage: { label: 'Coverage', icon: '📊', color: 'hsl(185 65% 50%)', desc: '% of hierarchy levels with ≥1 active node' },
  freshness: { label: 'Freshness', icon: '🌿', color: 'hsl(145 65% 48%)', desc: 'Active non-expiring / (active + review required)' },
  balance: { label: 'Balance', icon: '⚖️', color: 'hsl(260 65% 65%)', desc: '1 − StdDev(type counts) / avg(type counts)' },
  consistency: { label: 'Consistency', icon: '🔗', color: 'hsl(38 90% 55%)', desc: '(active − 2×contradicting pairs) / (active + review)' },
};

function getScoreGrade(pct) {
  if (pct >= 0.90) return { grade: 'A', color: 'hsl(145 65% 48%)' };
  if (pct >= 0.75) return { grade: 'B', color: 'hsl(185 65% 50%)' };
  if (pct >= 0.60) return { grade: 'C', color: 'hsl(38 90% 55%)' };
  return { grade: 'D', color: 'hsl(0 80% 58%)' };
}

/** SVG radial progress ring */
function RadialScore({ value, isPending, loading }) {
  const pct = value ?? 0;
  const { grade, color } = getScoreGrade(pct);
  const r = 52;
  const cx = 70;
  const circumference = 2 * Math.PI * r;
  const dash = pct * circumference;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <div style={{ position: 'relative', width: 140, height: 140 }}>
        <svg width={140} height={140} style={{ transform: 'rotate(-90deg)' }}>
          <circle cx={cx} cy={cx} r={r} fill="none" stroke="hsl(220 14% 14%)" strokeWidth={10} />
          <circle
            cx={cx} cy={cx} r={r}
            fill="none"
            stroke={color}
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference - dash}
            style={{
              transition: 'stroke-dashoffset 1s cubic-bezier(0.34,1.56,0.64,1), stroke 0.5s ease',
              filter: `drop-shadow(0 0 6px ${color}66)`,
            }}
          />
        </svg>
        <div style={{
          position: 'absolute', inset: 0,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          gap: 2,
        }}>
          <div style={{ fontSize: 28, fontWeight: 800, color, lineHeight: 1 }}>
            {loading ? '…' : `${Math.round(pct * 100)}%`}
          </div>
          <div style={{
            fontSize: 11, fontWeight: 700, color: 'hsl(220 15% 40%)',
            background: 'hsl(220 14% 14%)',
            padding: '1px 7px', borderRadius: 4, letterSpacing: '0.05em',
          }}>
            OVERALL
          </div>
        </div>
        {isPending && (
          <div style={{
            position: 'absolute', top: -4, right: -4,
            width: 20, height: 20, borderRadius: '50%',
            background: 'hsl(38 90% 55%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 9, fontWeight: 700, color: 'hsl(38 90% 15%)',
          }}>!</div>
        )}
      </div>
      <div style={{
        fontSize: 24, fontWeight: 800, color,
        letterSpacing: '-0.02em',
      }}>
        Grade {grade}
      </div>
    </div>
  );
}

/** Single dimension progress bar */
function DimBar({ dimKey, value }) {
  const cfg = DIM_CONFIG[dimKey];
  if (!cfg) return null;
  const pct = value ?? 0;
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 14 }}>{cfg.icon}</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'hsl(220 15% 75%)' }}>{cfg.label}</span>
        </div>
        <span style={{ fontSize: 13, fontWeight: 700, color: cfg.color }}>
          {Math.round(pct * 100)}%
        </span>
      </div>
      <div
        style={{
          height: 8,
          borderRadius: 999,
          background: `linear-gradient(90deg,
            ${cfg.color}aa 0%,
            ${cfg.color} ${pct * 100}%,
            hsl(220 14% 18%) ${pct * 100}%
          )`,
          boxShadow: `inset 0 0 8px ${cfg.color}22`,
          transition: 'background 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)',
        }}
      />
      <div style={{ fontSize: 10, color: 'hsl(220 15% 35%)', marginTop: 3 }}>{cfg.desc}</div>
    </div>
  );
}

export function HealthDashboard({ health, loading, onRefresh }) {
  const isPending = health?.isPending;

  return (
    <div style={{ height: '100%', overflowY: 'auto', paddingRight: 4 }}>
      {/* Pending banner */}
      {isPending && (
        <div className="animate-slide-in" style={{
          background: 'hsl(38 90% 55% / 0.12)',
          border: '1px solid hsl(38 90% 55% / 0.4)',
          borderRadius: 10, padding: '10px 14px', marginBottom: 14,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'hsl(38 90% 65%)' }}>
              ⏳ Score Recomputation Deferred
            </div>
            <div style={{ fontSize: 11, color: 'hsl(220 15% 50%)', marginTop: 2 }}>
              A cascade is in progress. Showing last known score.
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onRefresh} disabled={loading}>
            {loading ? '⟳' : '↺ Refresh'}
          </button>
        </div>
      )}

      {/* Radial overall score */}
      <div className="glass-bright" style={{ padding: '20px 20px 16px', marginBottom: 14, textAlign: 'center' }}>
        <div style={{
          fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
          color: 'hsl(220 15% 40%)', letterSpacing: '0.08em', marginBottom: 14,
        }}>Knowledge Health Score</div>
        <RadialScore value={health?.overall} isPending={isPending} loading={loading} />
        {health?.details && (
          <div style={{
            display: 'flex', justifyContent: 'center', gap: 16, marginTop: 14,
            fontSize: 10, color: 'hsl(220 15% 42%)',
          }}>
            <span>🟢 Active: <strong style={{ color: 'hsl(145 65% 50%)' }}>{health.details.activeCount}</strong></span>
            <span>🟡 Review: <strong style={{ color: 'hsl(38 90% 60%)' }}>{health.details.reviewCount}</strong></span>
            {health.details.contradictions > 0 && (
              <span>⚠ Contradictions: <strong style={{ color: 'hsl(0 80% 58%)' }}>{health.details.contradictions}</strong></span>
            )}
          </div>
        )}
        {!isPending && (
          <button
            className="btn btn-ghost btn-sm"
            style={{ marginTop: 12 }}
            onClick={onRefresh}
            disabled={loading}
          >
            {loading ? '⟳ Computing…' : '↺ Recompute'}
          </button>
        )}
      </div>

      {/* 4 dimension bars */}
      <div className="glass" style={{ padding: '16px 18px' }}>
        <div style={{
          fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
          color: 'hsl(220 15% 40%)', letterSpacing: '0.08em', marginBottom: 14,
        }}>Dimensions</div>
        {['coverage', 'freshness', 'balance', 'consistency'].map(dim => (
          <DimBar key={dim} dimKey={dim} value={health?.[dim]} />
        ))}

        {/* Type distribution */}
        {health?.details?.typeCounts?.length > 0 && (
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid hsl(220 14% 18%)' }}>
            <div style={{
              fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
              color: 'hsl(220 15% 40%)', letterSpacing: '0.08em', marginBottom: 10,
            }}>Type Distribution</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {health.details.typeCounts.map(({ type, count }) => (
                <div key={type} style={{
                  padding: '3px 9px', borderRadius: 6,
                  background: 'hsl(220 14% 14%)', border: '1px solid hsl(220 14% 22%)',
                  fontSize: 11,
                }}>
                  <span style={{ color: 'hsl(220 15% 55%)' }}>{type}</span>
                  <span style={{ color: 'hsl(185 65% 55%)', fontWeight: 700, marginLeft: 6 }}>{count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
