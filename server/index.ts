import { startHost } from './host';
import { joinUrlsFor } from './lan';
import { openBrowser } from './open';
import { parseHostArgs } from './options';

/**
 * Entry point of `npm run host`: starts the host, then prints how to open and join the room.
 * It hosts a LAN game, so it listens on the network unless `--local` is given.
 */
async function main(): Promise<void> {
  const { port, host, lan, open } = parseHostArgs(process.argv.slice(2), process.env);
  const handle = await startHost({ port, host, staticDir: 'dist' });
  const urls = lan ? joinUrlsFor(port) : [`http://localhost:${port}`];
  handle.room.setJoinUrls(urls);

  console.log(`Deadbox Outpost host is running (room code ${handle.room.code}).`);
  console.log(lan ? 'Players on your network can join at (best address first):' : 'Open it on this computer at:');
  for (const u of urls) console.log(`  ${u}`);
  if (lan) {
    console.log('Open the first address on every other device, on the same Wi-Fi, and press JOIN ROOM.');
    console.log('Your firewall may ask to allow Node.js on private networks: allow it so others can connect.');
  } else {
    console.log('Running in --local mode: only this computer can connect. Restart without --local to let others join.');
  }
  // `--open` (used by the double-click launcher) opens this computer's browser straight on the Open room screen.
  if (open) openBrowser(`http://localhost:${port}/?room=host`);

  /** Stops the host cleanly on Ctrl+C. */
  const stop = (): void => {
    void handle.close().then(() => process.exit(0));
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((e: unknown) => {
  console.error('Could not start the host:', e instanceof Error ? e.message : e);
  process.exit(1);
});
