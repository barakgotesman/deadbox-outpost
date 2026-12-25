/// <reference types="vite/client" />

/** Build-time settings read from `VITE_*` environment variables. */
interface ImportMetaEnv {
  /** Address of the cloud room server (for example `https://rooms.example.app`); unset for peer-to-peer rooms only. */
  readonly VITE_ROOM_SERVER_URL?: string;
}

/** Vite's `import.meta`, with this project's environment variables. */
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
