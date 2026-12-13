import { spawn } from 'node:child_process';

/** A program and arguments that open a URL in the default browser. */
export interface BrowserCommand {
  command: string;
  args: string[];
}

/**
 * The command that opens a URL in the system's default browser.
 * @param platform Operating system (`process.platform`).
 * @param url Address to open. It must be a trusted value (the host builds it itself).
 */
export function browserCommand(platform: string, url: string): BrowserCommand {
  // `rundll32` avoids the quoting pitfalls of `cmd /c start` on Windows.
  if (platform === 'win32') return { command: 'rundll32', args: ['url.dll,FileProtocolHandler', url] };
  if (platform === 'darwin') return { command: 'open', args: [url] };
  return { command: 'xdg-open', args: [url] };
}

/**
 * Opens a URL in the default browser without waiting for it. A failure is reported but never stops
 * the host: the player can always type the address themselves.
 * @param url Address to open.
 */
export function openBrowser(url: string): void {
  const { command, args } = browserCommand(process.platform, url);
  spawn(command, args, { detached: true, stdio: 'ignore' })
    .on('error', (e) => console.warn(`Could not open a browser (${e.message}). Open ${url} yourself.`))
    .unref();
}
