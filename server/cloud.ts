import { parseCloudEnv } from './cloudOptions';
import { startRoomServer } from './roomServer';

/**
 * Entry point of the cloud room server (`npm run start:cloud`, or the Docker image): reads its settings
 * from the environment, starts serving rooms and stops cleanly when the platform sends SIGTERM.
 */
async function main(): Promise<void> {
  const options = parseCloudEnv(process.env);
  const handle = await startRoomServer(options);
  console.log(`Deadbox Outpost room server listening on ${options.host}:${handle.port}${options.region ? ` (${options.region})` : ''}.`);
  console.log(`Up to ${options.maxRooms} rooms. Allowed page origins: ${options.allowedOrigins.join(', ')}`);

  /** Stops the server cleanly (Railway, Fly.io and Docker send SIGTERM before stopping a container). */
  const stop = (): void => {
    void handle.close().then(() => process.exit(0));
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((e: unknown) => {
  console.error('Could not start the room server:', e instanceof Error ? e.message : e);
  process.exit(1);
});
