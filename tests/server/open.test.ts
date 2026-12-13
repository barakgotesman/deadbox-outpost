import { describe, expect, it } from 'vitest';
import { browserCommand } from '../../server/open';

describe('browserCommand', () => {
  const url = 'http://localhost:3000/?room=host';

  it('uses the default-browser handler on each platform', () => {
    expect(browserCommand('win32', url)).toEqual({ command: 'rundll32', args: ['url.dll,FileProtocolHandler', url] });
    expect(browserCommand('darwin', url)).toEqual({ command: 'open', args: [url] });
    expect(browserCommand('linux', url)).toEqual({ command: 'xdg-open', args: [url] });
  });

  it('passes the URL as a single argument, never through a shell', () => {
    // A URL with shell metacharacters must stay one argument (no command injection).
    const tricky = 'http://localhost:3000/?a=1&b=2;calc';
    for (const platform of ['win32', 'darwin', 'linux']) {
      const { args } = browserCommand(platform, tricky);
      expect(args.at(-1)).toBe(tricky);
    }
  });
});
