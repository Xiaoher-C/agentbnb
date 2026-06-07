import { SessionManager } from './session-manager.js';
import {
  SESSION_MESSAGE_TYPES,
  SessionOpenMessageSchema,
  SessionMessageMessageSchema,
  SessionEndMessageSchema,
} from './session-types.js';

/**
 * Thin adapter that wires SessionManager into the relay's message handler.
 *
 * Returns a handler function that checks if a parsed relay message is a
 * session type and routes it to the SessionManager. Returns true if the
 * message was handled, false otherwise (so the relay continues with
 * normal processing).
 */
export function attachSessionHandler(opts: {
  sessionManager: SessionManager;
}): {
  /**
   * Attempt to handle a relay message as a session message.
   * @param msg - Parsed relay message (already validated by RelayMessageSchema).
   * @param senderKey - Connection key of the sender.
   * @returns true if handled, false if not a session message type.
   */
  handleSessionMessage(msg: { type: string; [key: string]: unknown }, senderKey: string): boolean;
} {
  const { sessionManager } = opts;

  return {
    handleSessionMessage(msg: { type: string; [key: string]: unknown }, senderKey: string): boolean {
      if (!SESSION_MESSAGE_TYPES.has(msg.type)) return false;

      switch (msg.type) {
        case 'session_open': {
          const parsed = SessionOpenMessageSchema.parse(msg);
          // ADR-024 / ADR-023: the Hub sets `session_mode: true` for rental
          // sessions (useSessionWebSocket.ts). It now lives on
          // SessionOpenMessageSchema so it flows by construction; we read the
          // parsed value first and fall back to the raw payload only as a
          // belt-and-braces guard. This is the path that carries the rental
          // signal to SessionManager on the WS side; without it the legacy
          // escrow would double-settle against the REST rental escrow and
          // content-bearing failure metadata could be persisted.
          const sessionMode = parsed.session_mode === true || msg.session_mode === true;
          sessionManager.openSession(parsed, senderKey, { sessionMode });
          return true;
        }
        case 'session_message': {
          const parsed = SessionMessageMessageSchema.parse(msg);
          sessionManager.routeMessage(parsed, senderKey);
          return true;
        }
        case 'session_end': {
          const parsed = SessionEndMessageSchema.parse(msg);
          sessionManager.endSession(parsed, senderKey);
          return true;
        }
        // session_ack, session_settled, session_error are relay→agent only
        // They should not arrive from agents, but we silently absorb them
        case 'session_ack':
        case 'session_settled':
        case 'session_error':
          return true;
        default:
          return false;
      }
    },
  };
}
