import { networkInterfaces } from 'node:os';
import { startHost } from './host';

/**
 * Reads a `--name=value` command-line option.
 * @param name Option name without dashes.
 * @returns The value, or undefined.
 */
function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length);
}

/**
 * Non-internal IPv4 addresses of this machine: what other devices on the network can reach.
 * @returns Address strings such as `192.168.1.20`.
 */
function lanAddresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const info of list ?? []) {
      if (info.family === 'IPv4' && !info.internal) out.push(info.address);
    }
  }
  return out;
}

/** Entry point of `npm run host`: starts the host, then prints how to open and join the room. */
async function main(): Promise<void> {
  // Binding to every interface exposes the port to the local network, so it is opt-in.
  const lan = process.argv.includes('--lan') || process.env.HOST === '0.0.0.0';
  const host = lan ? '0.0.0.0' : '127.0.0.1';
  const port = Number(option('port') ?? process.env.PORT ?? 3000);
  const urls = lan ? lanAddresses().map((ip) => `http://${ip}:${port}`) : [`http://localhost:${port}`];

  const handle = await startHost({ port, host, staticDir: 'dist', joinUrls: urls });
  console.log(`Deadbox Outpost host is running (room code ${handle.room.code}).`);
  console.log(lan ? 'Players on your network can join at:' : 'Open it on this computer at:');
  for (const u of urls) console.log(`  ${u}`);
  if (!lan) console.log('To let other devices on your network join, restart with: npm run host:lan');
  else console.log('Your firewall may ask to allow Node.js on private networks: allow it so others can connect.');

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
