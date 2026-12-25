import { describe, expect, it } from 'vitest';
import { DEFAULT_CLOUD_PORT, DEV_ORIGINS, parseCloudEnv } from '../../server/cloudOptions';
import { NET } from '../../shared/config/net';

describe('parseCloudEnv', () => {
  it('uses safe defaults for an empty environment', () => {
    expect(parseCloudEnv({})).toEqual({
      port: DEFAULT_CLOUD_PORT,
      host: '0.0.0.0',
      allowedOrigins: DEV_ORIGINS,
      maxRooms: NET.cloudMaxRooms,
      trustProxy: false,
      allowLanOrigins: true,
      region: undefined,
    });
  });

  it('reads the platform port, origins, limits and region', () => {
    const o = parseCloudEnv({
      PORT: '8080',
      ALLOWED_ORIGINS: ' https://deadbox-outpost.vercel.app/ , http://localhost:5173 ',
      MAX_ROOMS: '4',
      TRUST_PROXY: '1',
      REGION_LABEL: 'Europe',
    });
    expect(o.port).toBe(8080);
    expect(o.allowedOrigins).toEqual(['https://deadbox-outpost.vercel.app', 'http://localhost:5173']);
    expect(o.maxRooms).toBe(4);
    expect(o.trustProxy).toBe(true);
    expect(o.region).toBe('Europe');
  });

  it('can turn off local network origins', () => {
    expect(parseCloudEnv({ ALLOW_LAN_ORIGINS: '0' }).allowLanOrigins).toBe(false);
  });

  it('ignores invalid numbers', () => {
    const o = parseCloudEnv({ PORT: 'abc', MAX_ROOMS: '0' });
    expect(o.port).toBe(DEFAULT_CLOUD_PORT);
    expect(o.maxRooms).toBe(NET.cloudMaxRooms);
  });
});
