import type { RawMessageEvent, RawChatEvent, ConnectionStatus } from './types.js';

export interface WhatsAppAdapter {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  getStatus(): ConnectionStatus;
  on(event: 'message', handler: (e: RawMessageEvent) => void): this;
  on(event: 'chat.update', handler: (e: RawChatEvent) => void): this;
  on(event: 'connection', handler: (s: ConnectionStatus) => void): this;
  // Intentionally no: send(), sendReaction(), deleteMessage(), etc.
}
