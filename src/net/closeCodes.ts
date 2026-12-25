import { NET } from '../../shared/config/net';

/** Close code used when no room answers to the code (shared with the cloud room server). */
export const CLOSE_ROOM_NOT_FOUND = NET.roomNotFoundCloseCode;
/** Close code used when the WebRTC link could not be set up in time. */
export const CLOSE_TIMEOUT = 4408;
