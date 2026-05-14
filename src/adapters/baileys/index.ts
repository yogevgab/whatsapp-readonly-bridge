import { EventEmitter } from 'events';
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import qrcodeTerminal from 'qrcode-terminal';
import type { WhatsAppAdapter } from '../base.js';
import type { RawMessageEvent, RawChatEvent, ConnectionStatus } from '../types.js';
import { loadAuth } from './auth.js';
import { mapBaileysMessage } from './mapper.js';
import logger from '../../logger.js';

export class BaileysAdapter extends EventEmitter implements WhatsAppAdapter {
  private authDir: string;
  private syncFullHistory: boolean;
  private status: ConnectionStatus = 'connecting';
  private socket: ReturnType<typeof makeWASocket> | null = null;

  constructor(authDir: string, syncFullHistory = false) {
    super();
    this.authDir = authDir;
    this.syncFullHistory = syncFullHistory;
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  async connect(): Promise<void> {
    const { state, saveCreds } = await loadAuth(this.authDir);
    const { version } = await fetchLatestBaileysVersion();

    this.socket = makeWASocket({
      version,
      auth: state,
      printQRInTerminal: false, // we handle QR ourselves
      syncFullHistory: this.syncFullHistory,
      logger: logger.child({ module: 'baileys' }) as Parameters<typeof makeWASocket>[0]['logger'],
    });

    this.socket.ev.on('creds.update', saveCreds);

    this.socket.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        this.status = 'qr';
        logger.info('Scan the QR code below to link your WhatsApp account:');
        qrcodeTerminal.generate(qr, { small: true });
        this.emit('connection', this.status);
      }

      if (connection === 'close') {
        const shouldReconnect =
          (lastDisconnect?.error as Boom)?.output?.statusCode !==
          DisconnectReason.loggedOut;

        this.status = 'closed';
        this.emit('connection', this.status);

        if (shouldReconnect) {
          logger.info('Connection closed, reconnecting...');
          void this.connect();
        } else {
          logger.warn('Logged out — delete auth dir and restart to re-link');
        }
      }

      if (connection === 'open') {
        this.status = 'open';
        logger.info('WhatsApp connection established');
        this.emit('connection', this.status);
      }
    });

    this.socket.ev.on('messages.upsert', ({ messages: msgs, type }) => {
      if (type !== 'notify') return;

      for (const msg of msgs) {
        const chatJid = msg.key.remoteJid ?? '';
        if (!chatJid) continue;

        const chatName = chatJid; // best effort — proper name resolution needs contact store
        const raw = mapBaileysMessage(msg, chatJid, chatName);
        if (raw) {
          this.emit('message', raw);
        }
      }
    });

    // Replay historical chats and messages when syncFullHistory is enabled.
    // Baileys fires this event once (or in batches) after the first connection.
    this.socket.ev.on('messaging-history.set', ({ chats: historyChats, messages: historyMsgs }) => {
      logger.info(
        { chats: historyChats.length, messages: historyMsgs.length },
        'Replaying history from WhatsApp'
      );

      for (const chat of historyChats) {
        const event: RawChatEvent = {
          jid: chat.id,
          name: chat.name ?? chat.id,
          isGroup: chat.id.endsWith('@g.us'),
          lastMessageAt: null,
        };
        this.emit('chat.update', event);
      }

      for (const msg of historyMsgs) {
        const chatJid = msg.key.remoteJid ?? '';
        if (!chatJid) continue;

        const raw = mapBaileysMessage(msg, chatJid, chatJid);
        if (raw) {
          this.emit('message', raw);
        }
      }
    });

    this.socket.ev.on('chats.upsert', (chatList) => {
      for (const chat of chatList) {
        const event: RawChatEvent = {
          jid: chat.id,
          name: chat.name ?? chat.id,
          isGroup: chat.id.endsWith('@g.us'),
          lastMessageAt: null,
        };
        this.emit('chat.update', event);
      }
    });
  }

  async disconnect(): Promise<void> {
    this.socket?.end(undefined);
    this.status = 'closed';
  }

  // Typed overloads for EventEmitter
  on(event: 'message', handler: (e: RawMessageEvent) => void): this;
  on(event: 'chat.update', handler: (e: RawChatEvent) => void): this;
  on(event: 'connection', handler: (s: ConnectionStatus) => void): this;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on(event: string, handler: (...args: any[]) => void): this {
    return super.on(event, handler);
  }
}
