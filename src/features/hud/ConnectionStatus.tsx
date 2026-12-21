import { Notice } from '../../components/Notice';
import type { HudSnapshot, LinkQuality, NetHud, PresenceNote, WaitingFor } from '../../game/session/types';

/** How many of the three signal bars are lit for each quality. */
const LIT_BARS: Record<LinkQuality, number> = { unknown: 0, poor: 1, fair: 2, good: 3 };
/** Bar colour for each quality (the label text carries the meaning too, never colour alone). */
const QUALITY_COLOR: Record<LinkQuality, string> = { unknown: 'bg-bone-dim', poor: 'bg-blood', fair: 'bg-hazard', good: 'bg-lime' };

/**
 * Short words for the badge when the link is not fine.
 * @param net The link state.
 * @returns Label text, or null when the ping should be shown instead.
 */
function problemLabel(net: NetHud): string | null {
  if (net.state === 'offline') return 'Offline';
  if (net.state === 'reconnecting') return 'Reconnecting';
  if (net.state === 'stalled') return 'No signal';
  return null;
}

/**
 * A signal-strength icon with the round-trip time next to it. It shows the player's own link to the
 * host at all times in an online match; when the link breaks it pulses and says why in words.
 * @param props Link state and optional extra classes.
 */
export function ConnectionBadge({ net, className = '' }: { net: NetHud; className?: string }) {
  const lit = LIT_BARS[net.quality];
  const problem = problemLabel(net);
  const label = problem ?? (net.pingMs > 0 ? `${Math.round(net.pingMs)} ms` : '...');
  const spoken = problem ?? (net.quality === 'unknown' ? 'Measuring connection' : `Connection ${net.quality}, ${Math.round(net.pingMs)} milliseconds`);
  return (
    <div
      role="status"
      aria-label={spoken}
      title={spoken}
      className={`pointer-events-auto flex items-center gap-1.5 border-[3px] border-black bg-ink-900/85 px-2 py-0.5 font-stat text-sm font-extrabold uppercase tracking-wide shadow-crate ${
        problem ? 'text-blood' : 'text-bone'
      } ${className}`}
    >
      <span className={`flex h-4 items-end gap-[2px] ${problem ? 'animate-pulse motion-reduce:animate-none' : ''}`} aria-hidden="true">
        {[6, 10, 14].map((h, i) => (
          <span key={h} style={{ height: h }} className={`w-[4px] ${i < lit ? QUALITY_COLOR[net.quality] : 'bg-ink-700'}`} />
        ))}
      </span>
      <span className="tabular-nums short:hidden">{label}</span>
      {/* On a short phone screen only a problem is worth the space. */}
      {problem && <span className="hidden short:inline">{problem}</span>}
    </div>
  );
}

/**
 * Whole seconds as a short phrase.
 * @param n Seconds.
 */
function secs(n: number): string {
  return `${n} s`;
}

/**
 * Title and detail for the player's own link problem.
 * @param net The link state (not `ok`).
 */
function ownProblem(net: NetHud): { title: string; detail: string } {
  const giveUp = net.giveUpSeconds > 0 ? ` Giving up in ${secs(net.giveUpSeconds)}.` : '';
  if (net.state === 'offline') return { title: 'You are offline', detail: `Check your Wi-Fi or cable. The game rejoins by itself when the network is back.${giveUp}` };
  if (net.state === 'reconnecting') return { title: 'Connection lost', detail: `Trying to get your seat back. Your character is safe for now.${giveUp}` };
  return {
    title: 'Waiting for the host',
    detail: `Nothing heard for ${secs(net.silentSeconds)}. The host may have switched tabs, or the network is slow.`,
  };
}

/**
 * Detail line for a teammate who is not here.
 * @param w The teammate.
 */
function awayDetail(w: WaitingFor): string {
  if (w.dropped) return `Connection lost ${secs(w.seconds)} ago. Their seat is held for ${secs(w.graceSeconds)} more.`;
  return `Away for ${secs(w.seconds)}. The game keeps running and their character stands still.`;
}

/**
 * Popup for situations where the game cannot be trusted to be live. It blocks the view only when it
 * matters: this player's own link is broken, or the host is away (nobody can do without them). A
 * teammate who steps away gets a slim banner instead, so the others can carry on.
 * @param props The player's link state and the away teammate, if any.
 */
export function ConnectionNotice({ net, waitingFor }: { net: NetHud; waitingFor: HudSnapshot['waitingFor'] }) {
  // Our own link problem comes first: if it is broken, what we know about others is stale anyway.
  if (net.state !== 'ok') {
    const { title, detail } = ownProblem(net);
    return (
      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
        <Notice role="alert" busy title={title}>
          {detail}
        </Notice>
      </div>
    );
  }
  if (!waitingFor) return null;
  if (waitingFor.isHost) {
    return (
      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
        <Notice role="alert" busy title={`Waiting for the host (${secs(waitingFor.seconds)})`}>
          {awayDetail(waitingFor)}
        </Notice>
      </div>
    );
  }
  return (
    <div role="status" className="pointer-events-none absolute left-1/2 top-14 z-20 max-w-[92vw] -translate-x-1/2 short:top-10">
      <p className="slam-in border-[3px] border-black bg-ink-900/90 px-3 py-1.5 text-center font-stat text-base font-extrabold text-hazard shadow-crate">
        Waiting for {waitingFor.name} ({secs(waitingFor.seconds)})
        {waitingFor.dropped && <span className="block text-sm font-semibold text-bone-dim">Connection lost, seat held for {secs(waitingFor.graceSeconds)}</span>}
      </p>
    </div>
  );
}

/** Border and text colour of each note tone. */
const NOTE_TONE: Record<PresenceNote['tone'], string> = {
  good: 'text-lime',
  bad: 'text-blood',
  info: 'text-bone',
};

/**
 * A short stack of "Ana joined", "Ben lost connection", "Ben is back" lines at the top centre. The
 * container is a polite live region so screen readers announce each line once.
 * @param props The current notes, oldest first.
 */
export function PresenceFeed({ notes }: { notes: readonly PresenceNote[] }) {
  return (
    <div aria-live="polite" className="pointer-events-none absolute left-1/2 top-3 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5">
      {notes.map((n) => (
        <p
          key={n.id}
          className={`slam-in border-[3px] border-black bg-ink-900/90 px-3 py-1 font-stat text-base font-extrabold uppercase tracking-wide shadow-crate ${NOTE_TONE[n.tone]}`}
        >
          {n.text}
        </p>
      ))}
    </div>
  );
}
