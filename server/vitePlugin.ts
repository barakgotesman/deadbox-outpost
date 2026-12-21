import type { Server } from 'node:http';
import type { Plugin } from 'vite';
import { attachGameSocket, serveRoomInfo } from './host';
import { joinUrlsFor } from './lan';
import { Room } from '../shared/room/room';

/**
 * Vite plugin that makes `npm run dev` a host as well: the dev server also serves `GET /api/room` and
 * the game WebSocket at `/ws`, so Open room and Join room work (and other devices can join through the
 * dev server's network address) without starting anything else. Development only.
 */
export function deadboxHost(): Plugin {
  return {
    name: 'deadbox-host',
    apply: 'serve',
    configureServer(server) {
      const http = server.httpServer;
      // Test runners create a server without a port; there is nothing to host on.
      if (!http) return;
      const room = new Room({ now: () => performance.now(), random: Math.random });
      // Vite owns the other WebSocket upgrades (hot reload), so leave them alone.
      // Vite types its server as HTTP or HTTP/2; this project never enables https/http2 in dev, so it is plain HTTP.
      const attached = attachGameSocket(http as Server, room, { rejectOtherUpgrades: false });
      server.middlewares.use((req, res, next) => {
        if (!serveRoomInfo(room, req, res)) next();
      });
      http.once('listening', () => {
        const address = http.address();
        if (typeof address === 'object' && address) room.setJoinUrls(joinUrlsFor(address.port));
      });
      http.once('close', () => attached.stop());
    },
  };
}
