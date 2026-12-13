import type { NetworkInterfaceInfo } from 'node:os';
import { describe, expect, it } from 'vitest';
import { joinUrlsFor, lanAddresses } from '../../server/lan';
import { DEFAULT_PORT, parseHostArgs } from '../../server/options';

/**
 * A fake adapter entry.
 * @param address IPv4 address.
 * @param extra Overrides (for example `internal` or `family`).
 */
function nic(address: string, extra: Partial<NetworkInterfaceInfo> = {}): NetworkInterfaceInfo {
  return { address, netmask: '255.255.255.0', family: 'IPv4', mac: '00:00:00:00:00:00', internal: false, cidr: `${address}/24`, ...extra } as NetworkInterfaceInfo;
}

describe('lanAddresses', () => {
  it('offers the real Wi-Fi address before virtual adapters (WSL, Hyper-V, Docker)', () => {
    // This is the shape of the machine where the wrong address used to be printed first.
    const list = lanAddresses({
      'vEthernet (WSL)': [nic('172.17.224.1')],
      'Wi-Fi': [nic('172.16.1.112')],
      'Loopback Pseudo-Interface 1': [nic('127.0.0.1', { internal: true })],
    });
    expect(list).toEqual(['172.16.1.112', '172.17.224.1']);
  });

  it('puts private ranges before other addresses and skips IPv6 and loopback', () => {
    const list = lanAddresses({
      Ethernet: [nic('203.0.113.9'), nic('192.168.1.20'), nic('fe80::1', { family: 'IPv6' })],
      lo: [nic('127.0.0.1', { internal: true })],
    });
    expect(list).toEqual(['192.168.1.20', '203.0.113.9']);
  });

  it('recognises other virtual adapters and VPNs', () => {
    const list = lanAddresses({
      'VMware Network Adapter VMnet8': [nic('192.168.200.1')],
      'docker0': [nic('172.18.0.1')],
      'Tailscale': [nic('100.64.0.2')],
      'Ethernet 2': [nic('10.0.0.5')],
    });
    expect(list[0]).toBe('10.0.0.5');
    expect(list).toHaveLength(4);
  });

  it('returns nothing when there is no network', () => {
    expect(lanAddresses({})).toEqual([]);
    expect(lanAddresses({ lo: [nic('127.0.0.1', { internal: true })] })).toEqual([]);
  });

  it('builds join URLs with the port', () => {
    expect(joinUrlsFor(3000, { 'Wi-Fi': [nic('192.168.1.7')] })).toEqual(['http://192.168.1.7:3000']);
  });
});

describe('parseHostArgs', () => {
  it('listens on the network by default (it hosts a LAN game)', () => {
    expect(parseHostArgs([], {})).toEqual({ port: DEFAULT_PORT, host: '0.0.0.0', lan: true, open: false });
  });

  it('--local keeps it on this computer, and the old --lan flag is still accepted', () => {
    expect(parseHostArgs(['--local'], {})).toMatchObject({ host: '127.0.0.1', lan: false });
    expect(parseHostArgs(['--lan'], {})).toMatchObject({ host: '0.0.0.0', lan: true });
  });

  it('reads the port from --port or PORT and falls back on nonsense', () => {
    expect(parseHostArgs(['--port=4100'], {}).port).toBe(4100);
    expect(parseHostArgs([], { PORT: '5000' }).port).toBe(5000);
    expect(parseHostArgs(['--port=4100'], { PORT: '5000' }).port).toBe(4100);
    for (const bad of ['abc', '0', '70000', '-5', '12.5', '']) {
      expect(parseHostArgs([`--port=${bad}`], {}).port, bad).toBe(DEFAULT_PORT);
    }
  });

  it('honours HOST and the --open flag', () => {
    expect(parseHostArgs([], { HOST: '127.0.0.1' })).toMatchObject({ host: '127.0.0.1', lan: false });
    expect(parseHostArgs([], { HOST: '192.168.1.5' })).toMatchObject({ host: '192.168.1.5', lan: true });
    expect(parseHostArgs(['--open'], {}).open).toBe(true);
    // --local wins over HOST.
    expect(parseHostArgs(['--local'], { HOST: '0.0.0.0' }).host).toBe('127.0.0.1');
  });
});
