/**
 * A text-message pipe between a client and a host. `HostClient` talks to this instead of a raw
 * WebSocket so the same protocol can run over a WebSocket (LAN host) or a WebRTC data channel
 * (browser-hosted room). Handlers are plain properties: the owner sets them right after creation,
 * before any event can fire (events are always delivered asynchronously).
 */
export interface Transport {
  /** Called once the pipe is ready to send. */
  onopen: (() => void) | null;
  /** Called with each text message received. */
  onmessage: ((text: string) => void) | null;
  /** Called once when the pipe ends, by either side or by failing to open. */
  onclose: ((code: number, reason: string) => void) | null;
  /** True while messages can be sent. */
  readonly isOpen: boolean;
  /**
   * Sends one text message; dropped silently if the pipe is not open.
   * @param text The message.
   */
  send(text: string): void;
  /**
   * Closes the pipe.
   * @param code Close code (WebSocket semantics).
   * @param reason Short reason.
   */
  close(code: number, reason: string): void;
}

/** A {@link Transport} over a browser WebSocket (LAN host). */
export class WebSocketTransport implements Transport {
  onopen: (() => void) | null = null;
  onmessage: ((text: string) => void) | null = null;
  onclose: ((code: number, reason: string) => void) | null = null;

  private readonly ws: WebSocket;

  /**
   * Opens the socket.
   * @param url WebSocket URL of the host.
   * @throws If the URL is not a valid WebSocket URL.
   */
  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.addEventListener('open', () => this.onopen?.());
    this.ws.addEventListener('message', (e: MessageEvent) => {
      // The protocol is JSON text only; binary frames are ignored.
      if (typeof e.data === 'string') this.onmessage?.(e.data);
    });
    this.ws.addEventListener('close', (e: CloseEvent) => this.onclose?.(e.code, e.reason));
    // Browsers report failures through `close` as well, so `error` needs no extra handling.
    this.ws.addEventListener('error', () => undefined);
  }

  /** True while the socket is open. */
  get isOpen(): boolean {
    return this.ws.readyState === WebSocket.OPEN;
  }

  /** Sends a text frame if the socket is open. */
  send(text: string): void {
    if (this.isOpen) this.ws.send(text);
  }

  /** Closes the socket. */
  close(code: number, reason: string): void {
    this.ws.close(code, reason);
  }
}

/**
 * A {@link Transport} that connects a client to a `Room` in the same page (the host playing in their
 * own browser-hosted room). Messages hop through a microtask so delivery is always asynchronous,
 * like a real socket.
 */
export class LoopbackTransport implements Transport {
  onopen: (() => void) | null = null;
  onmessage: ((text: string) => void) | null = null;
  onclose: ((code: number, reason: string) => void) | null = null;

  private open = true;

  /**
   * @param toRoom Delivers a client message to the room.
   * @param onDisconnect Tells the room this client is gone.
   * @param attach Receives the function the room uses to send to this client, and the function it
   *   uses to close it.
   */
  constructor(
    private readonly toRoom: (text: string) => void,
    private readonly onDisconnect: () => void,
    attach: (toClient: (text: string) => void, closeClient: (code: number, reason: string) => void) => void,
  ) {
    attach(
      (text) => queueMicrotask(() => this.open && this.onmessage?.(text)),
      (code, reason) => this.end(code, reason),
    );
    queueMicrotask(() => this.open && this.onopen?.());
  }

  /** True until either side closes. */
  get isOpen(): boolean {
    return this.open;
  }

  /** Delivers a message to the room. */
  send(text: string): void {
    if (this.open) queueMicrotask(() => this.open && this.toRoom(text));
  }

  /** Closes from the client side and tells the room. */
  close(code: number, reason: string): void {
    if (!this.open) return;
    this.end(code, reason);
    this.onDisconnect();
  }

  /**
   * Marks the pipe closed and notifies the client once.
   * @param code Close code.
   * @param reason Reason text.
   */
  private end(code: number, reason: string): void {
    if (!this.open) return;
    this.open = false;
    queueMicrotask(() => this.onclose?.(code, reason));
  }
}
