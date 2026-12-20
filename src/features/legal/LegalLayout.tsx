import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { SiteFooter } from '../../components/SiteFooter';
import { LEGAL_UPDATED } from './siteInfo';

/** Props for {@link LegalLayout}. */
interface LegalLayoutProps {
  /** Page title, also shown in the browser tab. */
  title: string;
  children: ReactNode;
}

/**
 * Frame shared by the Terms and Privacy pages: a way back to the menu, the text in a panel, and the
 * footer. Scrolls as one so short landscape screens still reach everything.
 * @param props Title and page content.
 */
export function LegalLayout({ title, children }: LegalLayoutProps) {
  const navigate = useNavigate();
  return (
    <div className="h-full overflow-y-auto bg-ink-950 text-bone">
      <header className="sticky top-0 z-10 border-b-[3px] border-black bg-ink-900">
        <div className="mx-auto flex max-w-3xl items-center gap-6 px-4 py-2 short:py-1">
          <Button variant="quiet" onClick={() => navigate('/')}>
            &larr; Menu
          </Button>
          <h1 className="font-display text-xl uppercase tracking-wide text-hazard short:text-base">{title}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6 short:py-3">
        <Panel>
          <article className="space-y-4 p-5 font-stat text-lg leading-relaxed short:p-3 short:text-base [&_h2]:mt-2 [&_h2]:font-display [&_h2]:text-base [&_h2]:uppercase [&_h2]:tracking-wide [&_h2]:text-hazard [&_a]:text-hazard [&_a]:underline [&_a]:underline-offset-4 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
            <p className="text-base text-bone-dim">Last updated {LEGAL_UPDATED}</p>
            {children}
          </article>
        </Panel>
      </main>
      <SiteFooter className="pb-6" />
    </div>
  );
}
