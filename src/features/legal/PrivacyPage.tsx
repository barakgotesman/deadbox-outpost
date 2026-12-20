import { useEffect } from 'react';
import { LegalLayout } from './LegalLayout';
import { PORTFOLIO_URL } from './siteInfo';

/** The Privacy page: what the game stores, what leaves the browser, and which services are involved. */
export function PrivacyPage() {
  useEffect(() => {
    document.title = 'Privacy - Deadbox Outpost';
    return () => {
      document.title = 'Deadbox Outpost - Free Top-Down Zombie Survival Shooter in Your Browser';
    };
  }, []);
  return (
    <LegalLayout title="Privacy">
      <p>
        Short version: there are no accounts, no ads and no analytics. The game keeps a few settings on your device, and online rooms need a couple of services that can see your network address.
      </p>

      <h2>What stays on your device</h2>
      <p>The game uses your browser&apos;s local storage (not cookies) for:</p>
      <ul>
        <li>your display name,</li>
        <li>your sound settings,</li>
        <li>your saved single-player run, so you can continue it.</li>
      </ul>
      <p>None of this is sent to the author. Clearing your browser&apos;s site data removes it.</p>

      <h2>Hosting</h2>
      <p>
        The site is hosted on Vercel. Like any web host, Vercel may keep standard server logs (such as IP address, browser type and time of each request) to run and protect the service. The game does not add trackers, analytics or advertising of its own, and its fonts and sounds are served from the same site.
      </p>

      <h2>Online rooms</h2>
      <ul>
        <li>
          <b>Matchmaking:</b> to connect two browsers, the game uses the public PeerJS broker. It sees your network address and the room code while you connect.
        </li>
        <li>
          <b>Connection setup:</b> WebRTC asks public STUN servers (by default Google&apos;s) what your public address is. Those servers see your network address.
        </li>
        <li>
          <b>Other players:</b> after connecting, players are linked directly, so the host and the guests can technically see each other&apos;s network addresses. Your display name and in-game actions are shared with the others in the room. Only join rooms with people you trust.
        </li>
        <li>
          <b>The author</b> does not receive, store or see room traffic. Game data is not saved after a room closes.
        </li>
      </ul>

      <h2>Your network</h2>
      <p>On a local network, a room run with <code>npm run host</code> stays on that network and uses no outside matchmaking.</p>

      <h2>Children</h2>
      <p>The game collects no personal information. Parents who have questions are welcome to ask (see below).</p>

      <h2>Changes and contact</h2>
      <p>
        This page will change if the game starts using new services; the date at the top shows the latest version. Questions about privacy can be sent through the author&apos;s{' '}
        <a href={PORTFOLIO_URL} target="_blank" rel="noopener noreferrer">
          portfolio
        </a>
        .
      </p>
    </LegalLayout>
  );
}
