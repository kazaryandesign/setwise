import { useEffect, useRef, useState } from 'react';
import { findExercise, getDay } from '../program';
import { saveSettings } from '../db';
import type { Data } from '../hooks';
import { fmtW, formatElapsed, useNow } from '../hooks';
import type { Session } from '../db';
import { cursor, exerciseProgress } from '../logic/session';
import { plannedWeight } from '../logic/progression';
import { formatClock, restFor } from '../logic/rest';
import { useRestTimer } from '../timer/useRestTimer';
import { Chip, Icon, SessionHeader, TickGauge } from '../components/ui';

const PRESETS = [90, 120, 150, 180];
const MIN_REST = 15;
const MAX_REST = 600;

export function Rest({ data, session, onAdd30, onSetRest, onSkip, onEdit, onMenu }: {
  data: Data; session: Session;
  onAdd30: () => void; onSetRest: (sec: number) => void; onSkip: () => void; onEdit: () => void; onMenu: () => void;
}) {
  const [sheet, setSheet] = useState(false);
  const now = useNow();
  const left = useRestTimer(session.restEndAt, data.settings.sound);
  const total = session.restTotal ?? 0;
  const fill = total ? Math.min(1, 1 - left / total) : 1;
  const day = getDay(session.dayId);
  const logs = data.logs.filter((l) => l.sessionId === session.id).sort((a, b) => a.loggedAt - b.loggedAt);
  const last = logs[logs.length - 1];
  const next = cursor(session, logs);
  const nextPlan = next ? plannedWeight(next.slot.ex.kind, next.slot.name, next.slot.ex.sets, data.logs, session.id) : null;
  const nextFailure = !!next && day.failureLastSet && next.isLastSetOfExercise;
  const sameExercise = !!next && !!last && next.slot.slotId === last.slotId;
  const soon = left <= 10;
  const done = left <= 0;
  const lastEx = last ? findExercise(session.dayId, last.slotId) : null;
  const lastName = last?.name ?? '';

  return (
    <div className={`app day-${session.dayId}`} data-screen={`rest:${logs.length}`}>
      <SessionHeader title={`${day.name} · Rest`} clock={formatElapsed(now - session.startedAt)} progress={exerciseProgress(session, logs)} onMenu={onMenu} />
      <main className="main">
        <section className="card" aria-label="Rest timer" style={{ padding: '18px 16px 16px' }}>
          <div className="card-head">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 className="h2 lg">Rest</h2>
              <span style={{ color: 'var(--text3)' }} title={day.restNote}>{Icon.info}</span>
            </span>
            <Chip tone={soon ? 'up' : 'accent'}>{done ? 'Ready' : soon ? 'Get set' : `${Math.round(fill * 100)}% rested`}</Chip>
          </div>
          <TickGauge fill={fill}>
            <div role="timer" aria-live="off" style={{ position: 'absolute', left: 0, right: 0, top: '44%', display: 'flex', justifyContent: 'center' }}>
              <button type="button" className="clock-btn big" aria-label={`${formatClock(left)} left. Change rest time`} style={{ fontSize: 64, lineHeight: 1, padding: '6px 10px' }} onClick={() => setSheet(true)}>{formatClock(left)}</button>
            </div>
            <div className="num" style={{ position: 'absolute', left: 0, right: 0, top: '80%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 15, fontWeight: 500, color: 'var(--text2)' }}>
              of {formatClock(total)} rest ·<button type="button" className="link-btn" style={{ fontSize: 15 }} onClick={() => setSheet(true)}>Change</button>
            </div>
            <span className="meta" style={{ position: 'absolute', left: 4, top: '90%' }}>0:00</span>
            <span className="meta num" style={{ position: 'absolute', right: 4, top: '90%' }}>{formatClock(total)}</span>
          </TickGauge>

          {last && (
            <button type="button" className="pill-link" style={{ marginTop: 14 }} onClick={onEdit}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--up)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{Icon.check}</span>
                <span>Set {last.setIndex + 1} logged · <span className="num" style={{ color: 'var(--text)', fontWeight: 600 }}>{fmtW(last.weight)} × {last.reps}</span></span>
              </span>
              <span style={{ fontWeight: 600, color: 'var(--accent-text)' }}>Edit</span>
            </button>
          )}
        </section>

        {next && (
          <section className="card" aria-label="Up next">
            <div className="card-head">
              <span className="meta">Up next</span>
              {nextFailure ? <Chip tone="dark">{Icon.bolt}To failure</Chip> : <Chip tone="neutral">{next.slot.ex.reps} reps</Chip>}
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginTop: 8 }}>
              <span style={{ fontSize: 17, fontWeight: 600, minWidth: 0 }}>{next.slot.name} · Set {next.setIndex + 1} of {next.slot.ex.sets}</span>
              <span className="big" style={{ fontSize: 28, letterSpacing: '-0.03em', flex: '0 0 auto' }}>
                {nextPlan?.weight != null ? fmtW(nextPlan.weight) : '—'}<span className="unit" style={{ fontSize: 15 }}> lb</span>
              </span>
            </div>
            <span className="sub" style={{ display: 'block', marginTop: 4, fontSize: 14 }}>
              {nextFailure ? 'Set the safeties or grab a spotter now.' : sameExercise ? 'Same weight. Shake out, breathe.' : `New exercise — set up the ${next.slot.name.toLowerCase()} now.`}
            </span>
          </section>
        )}

        <span className="meta" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          {Icon.bell}{data.settings.sound ? 'Chime + flash at 0:10 and 0:00' : 'Sound off · flash at 0:10 and 0:00'}
        </span>
      </main>

      <footer className="bottom">
        <div className="bottom-inner two">
          <button type="button" className="pill secondary" onClick={onAdd30}><span className="num">+30s</span></button>
          <button type="button" className="pill" onClick={onSkip}>{done ? 'Start set' : 'Skip rest'}{Icon.chevron}</button>
        </div>
      </footer>

      {sheet && (
        <RestSheet
          total={total}
          exName={lastName}
          defaultSec={lastEx ? restFor(session.dayId, lastEx, data.settings.restOverrides) : total}
          onClose={() => setSheet(false)}
          onApply={(sec, save) => {
            setSheet(false);
            onSetRest(sec);
            if (save && lastEx) {
              const o = { ...data.settings.restOverrides };
              if (sec === restFor(session.dayId, lastEx)) delete o[lastEx.id]; else o[lastEx.id] = sec;
              void saveSettings({ restOverrides: o });
            }
          }}
        />
      )}
    </div>
  );
}

/** Bottom sheet: change this rest's length, optionally saving it as the exercise's default. */
function RestSheet({ total, exName, defaultSec, onClose, onApply }: {
  total: number; exName: string; defaultSec: number;
  onClose: () => void; onApply: (sec: number, save: boolean) => void;
}) {
  const [pick, setPick] = useState(() => Math.min(MAX_REST, Math.max(MIN_REST, Math.round(total))));
  const [save, setSave] = useState(false);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);

  return (
    <>
      <button type="button" className="sheet-backdrop" aria-label="Close" tabIndex={-1} onClick={onClose} style={{ border: 0, padding: 0, cursor: 'default' }} />
      <section ref={ref} className="sheet" role="dialog" aria-modal="true" aria-labelledby="rest-sheet-title" tabIndex={-1} style={{ outline: 'none' }}>
        <div className="grabber" aria-hidden="true" />
        <div className="card-head">
          <h2 id="rest-sheet-title" className="h2 lg">Rest time</h2>
          {exName && <span className="meta">{exName}</span>}
        </div>

        <div className="stepper" style={{ marginTop: 14 }}>
          <button type="button" className="step-btn" aria-label="15 seconds less" disabled={pick <= MIN_REST} onClick={() => setPick((p) => Math.max(MIN_REST, p - 15))}>{Icon.minus}</button>
          <div className="step-val"><span className="big" aria-live="polite" style={{ fontSize: 64 }}>{formatClock(pick)}</span></div>
          <button type="button" className="step-btn" aria-label="15 seconds more" disabled={pick >= MAX_REST} onClick={() => setPick((p) => Math.min(MAX_REST, p + 15))}>{Icon.plus}</button>
        </div>

        <div role="radiogroup" aria-label="Presets" className="radio-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', marginTop: 14 }}>
          {PRESETS.map((v) => (
            <button key={v} type="button" role="radio" className="radio num" aria-checked={pick === v} onClick={() => setPick(v)}>{formatClock(v)}</button>
          ))}
        </div>

        {exName && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--line2)' }}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span id="rest-default-label" style={{ fontSize: 15, fontWeight: 600 }}>Save as default for {exName}</span>
              <span className="meta num">Now {formatClock(defaultSec)} · also in Settings</span>
            </span>
            <button type="button" role="switch" className="switch" aria-checked={save} aria-labelledby="rest-default-label" onClick={() => setSave(!save)}><span /></button>
          </div>
        )}

        <button type="button" className="pill" style={{ marginTop: 18 }} onClick={() => onApply(pick, save)}>
          Apply<span className="pill-sub">{formatClock(pick)} · {save ? 'saved' : 'this rest'}</span>
        </button>
        <button type="button" className="ghost-btn" onClick={onClose}>Cancel</button>
      </section>
    </>
  );
}
