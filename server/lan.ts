import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';

/**
 * Adapter names of virtual networks (WSL, Hyper-V, Docker, VMs, VPNs). They have private addresses
 * too, but a friend on the Wi-Fi cannot reach them, so they must never be offered first.
 */
const VIRTUAL_NIC = /vethernet|wsl|hyper-v|virtualbox|vmware|vbox|docker|loopback|tailscale|zerotier|vpn/i;

/**
 * Whether an IPv4 address is in a private range (what a home or office LAN uses).
 * @param ip Dotted address.
 */
function isPrivate(ip: string): boolean {
  return ip.startsWith('192.168.') || ip.startsWith('10.') || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
}

/**
 * This machine's IPv4 addresses that other devices may use to reach it. Real adapters (Wi-Fi,
 * Ethernet) come first, private ranges before others; virtual adapters come last.
 * @param interfaces Network interfaces (injected so tests can describe any machine).
 * @returns Addresses such as `192.168.1.20`, best first.
 */
export function lanAddresses(interfaces: NodeJS.Dict<NetworkInterfaceInfo[]> = networkInterfaces()): string[] {
  const real: string[] = [];
  const virtual: string[] = [];
  for (const [name, list] of Object.entries(interfaces)) {
    for (const info of list ?? []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      (VIRTUAL_NIC.test(name) ? virtual : real).push(info.address);
    }
  }
  /**
   * Sort key: private addresses first.
   * @param a First address.
   * @param b Second address.
   */
  const privateFirst = (a: string, b: string): number => Number(isPrivate(b)) - Number(isPrivate(a));
  return [...real.sort(privateFirst), ...virtual.sort(privateFirst)];
}

/**
 * Join URLs for a port, best address first.
 * @param port TCP port the host listens on.
 * @param interfaces Network interfaces (injected for tests).
 */
export function joinUrlsFor(port: number, interfaces?: NodeJS.Dict<NetworkInterfaceInfo[]>): string[] {
  return lanAddresses(interfaces).map((ip) => `http://${ip}:${port}`);
}
