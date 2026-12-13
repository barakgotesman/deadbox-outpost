import type { ReactNode } from 'react';
import { Panel } from './Panel';

/** Props for {@link Notice}. */
interface NoticeProps {
  /** First line: what is happening. */
  title: ReactNode;
  /** Second line: what the player can do or expect. */
  children?: ReactNode;
  /** Shows a spinner (waiting states). */
  busy?: boolean;
  /** `alert` for blocking states, `status` for passive ones. */
  role?: 'alert' | 'status';
}

/**
 * A hazard-striped system message: the game talking to the player, not the game world.
 * @param props Title, optional detail, spinner flag and ARIA role.
 */
export function Notice({ title, children, busy = false, role = 'status' }: NoticeProps) {
  return (
    <Panel striped role={role} className="slam-in max-w-md text-center">
      <div className="flex flex-col items-center gap-2 px-8 py-5">
        {busy && <span className="h-6 w-6 animate-spin border-4 border-hazard border-t-transparent motion-reduce:animate-none" aria-hidden="true" />}
        <p className="font-display text-xl uppercase leading-tight text-hazard">{title}</p>
        {children && <p className="font-stat text-lg text-bone-dim">{children}</p>}
      </div>
    </Panel>
  );
}
