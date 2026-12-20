import { Link } from 'react-router';
import { AUTHOR_NAME, PORTFOLIO_URL } from '../features/legal/siteInfo';

/** Props for {@link SiteFooter}. */
interface SiteFooterProps {
  /** Extra classes for placing the footer (it has no layout of its own). */
  className?: string;
}

/** Shared look of the footer's links: quiet until hovered or focused. */
const LINK = 'underline decoration-ink-700 underline-offset-4 hover:text-hazard hover:decoration-hazard focus-visible:text-hazard';

/**
 * The site footer: the legal pages and the author credit with a link to the portfolio. It sits on the
 * menu and the text pages; the game screens stay clear of it so nothing covers the action.
 * @param props Optional placement classes.
 */
export function SiteFooter({ className = '' }: SiteFooterProps) {
  return (
    <footer className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 font-stat text-sm font-semibold text-bone-dim ${className}`}>
      <span>&copy; {new Date().getFullYear()} {AUTHOR_NAME}</span>
      <nav aria-label="Legal" className="flex gap-4">
        <Link to="/terms" className={LINK}>
          Terms
        </Link>
        <Link to="/privacy" className={LINK}>
          Privacy
        </Link>
      </nav>
      <span>
        Designed and built by{' '}
        <a href={PORTFOLIO_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
          {AUTHOR_NAME} (portfolio)
        </a>
      </span>
    </footer>
  );
}
