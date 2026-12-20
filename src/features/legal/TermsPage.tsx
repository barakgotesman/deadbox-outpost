import { useEffect } from 'react';
import { LegalLayout } from './LegalLayout';
import { AUTHOR_NAME, PORTFOLIO_URL } from './siteInfo';

/** The Terms of Use page. Plain-language terms for a free hobby game; the text is the whole agreement. */
export function TermsPage() {
  useEffect(() => {
    document.title = 'Terms of Use - Deadbox Outpost';
    return () => {
      document.title = 'Deadbox Outpost - Free Top-Down Zombie Survival Shooter in Your Browser';
    };
  }, []);
  return (
    <LegalLayout title="Terms of use">
      <p>
        These terms apply to Deadbox Outpost, a free browser game made by {AUTHOR_NAME} (&quot;the author&quot;). By playing the game you agree to them. If you do not agree, please do not play.
      </p>

      <h2>The game</h2>
      <ul>
        <li>The game is free and provided &quot;as is&quot;, without any promise that it is bug-free, always available, or fit for a particular purpose.</li>
        <li>It may change, break or be taken offline at any time, and saved runs, settings and online rooms are not guaranteed to survive an update.</li>
        <li>It contains cartoon violence against zombies. Take breaks, and do not play if flashing lights or loud sounds are a problem for you.</li>
      </ul>

      <h2>Playing online with friends</h2>
      <ul>
        <li>Online rooms run in the host&apos;s browser and connect players directly. The author does not run, watch or moderate rooms.</li>
        <li>Your display name is shown to the other players in your room. Do not use names that are offensive, hateful, or impersonate someone else.</li>
        <li>Do not try to disrupt, cheat in, or overload other people&apos;s rooms, or attack the service or the services it relies on.</li>
        <li>Only join rooms with people you trust. Direct connections can reveal your network address to the other players (see the Privacy page).</li>
      </ul>

      <h2>Ownership</h2>
      <ul>
        <li>The game, its code, art and sound are the work of the author unless noted otherwise. You may play it, but you may not copy, resell or republish it as your own without permission.</li>
        <li>Deadbox Outpost is an independent, original game. It is not affiliated with, or endorsed by, any other game or company.</li>
      </ul>

      <h2>Liability</h2>
      <p>
        To the fullest extent the law allows, the author is not liable for any loss or damage arising from playing the game, from a lost save, or from other players in online rooms. Nothing here limits rights you have under law that cannot be limited.
      </p>

      <h2>Changes and contact</h2>
      <p>
        These terms may change; the date at the top shows the latest version, and continuing to play means you accept it. Questions can be sent through the author&apos;s{' '}
        <a href={PORTFOLIO_URL} target="_blank" rel="noopener noreferrer">
          portfolio
        </a>
        .
      </p>
    </LegalLayout>
  );
}
