/** What the command line and environment ask of the host. */
export interface HostArgs {
  port: number;
  /** Interface to bind: `0.0.0.0` (every network interface) or `127.0.0.1` (this computer only). */
  host: string;
  /** True when other devices on the network can connect. */
  lan: boolean;
  /** True to open this computer's browser on the Open room screen once the host is up. */
  open: boolean;
}

/** Default TCP port. */
export const DEFAULT_PORT = 3000;

/**
 * Reads a `--name=value` option.
 * @param argv Command-line arguments.
 * @param name Option name without dashes.
 */
function option(argv: readonly string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  return argv.find((a) => a.startsWith(prefix))?.slice(prefix.length);
}

/**
 * Works out how to run the host. It hosts a LAN game, so it listens on the network by default;
 * `--local` (or `HOST=127.0.0.1`) keeps it private to this computer. `--lan` is still accepted.
 * @param argv Command-line arguments after the script name.
 * @param env Environment variables.
 */
export function parseHostArgs(argv: readonly string[], env: Readonly<Record<string, string | undefined>>): HostArgs {
  const rawPort = Number(option(argv, 'port') ?? env.PORT ?? DEFAULT_PORT);
  const port = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : DEFAULT_PORT;
  const local = argv.includes('--local');
  const host = local ? '127.0.0.1' : (env.HOST?.trim() || '0.0.0.0');
  const lan = host !== '127.0.0.1' && host !== 'localhost' && host !== '::1';
  return { port, host, lan, open: argv.includes('--open') };
}
