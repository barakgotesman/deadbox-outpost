import { NavLink, Outlet, useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { SiteFooter } from '../../components/SiteFooter';

/** The guide's pages, in tab order. */
const TABS = [
  { to: '/guide/how-to-play', label: 'How to play' },
  { to: '/guide/modes', label: 'Game modes' },
  { to: '/guide/weapons', label: 'Weapons' },
  { to: '/guide/structures', label: 'Structures' },
  { to: '/guide/enemies', label: 'Enemies' },
] as const;

/**
 * Shared frame of the guide pages: a title bar with a way back to the menu, tabs for each page, and the
 * page itself underneath. Scrolls as one so short landscape screens still reach everything.
 */
export function GuideLayout() {
  const navigate = useNavigate();
  return (
    <div className="h-full overflow-y-auto bg-ink-950 text-bone">
      <header className="sticky top-0 z-10 border-b-[3px] border-black bg-ink-900">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 short:py-1">
          <Button variant="quiet" onClick={() => navigate('/')}>
            &larr; Menu
          </Button>
          <h1 className="font-display text-xl uppercase tracking-wide text-hazard short:text-base">Field guide</h1>
          <nav aria-label="Guide pages" className="flex flex-wrap gap-2">
            {TABS.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                className={({ isActive }) =>
                  `border-[3px] px-3 py-1 font-display text-sm uppercase tracking-wide ${
                    isActive ? 'border-black bg-hazard text-ink-950' : 'border-ink-700 bg-ink-800 text-bone hover:border-hazard hover:text-hazard'
                  }`
                }
              >
                {t.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 short:py-3">
        <Outlet />
      </main>
      <SiteFooter className="pb-6" />
    </div>
  );
}
