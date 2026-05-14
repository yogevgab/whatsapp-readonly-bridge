export type MediaType =
  | 'image'
  | 'video'
  | 'audio'
  | 'document'
  | 'sticker'
  | 'other';

export interface RawMessageEvent {
  id: string;
  chatJid: string;
  chatName: string;
  senderJid: string;
  senderName: string;
  fromMe: boolean;
  body: string | null;
  mediaType: MediaType | null;
  timestamp: Date;
  isGroup: boolean;
  rawJson: unknown;
}

export interface RawChatEvent {
  jid: string;
  name: string;
  isGroup: boolean;
  lastMessageAt: Date | null;
}

export type ConnectionStatus = 'connecting' | 'open' | 'closed' | 'qr';

export interface NormalizedMessage {
  id: string;
  chatJid: string;
  chatName: string;
  senderJid: string;
  senderName: string;
  fromMe: boolean;
  body: string | null;
  mediaType: MediaType | null;
  mediaLocalPath: string | null;
  timestamp: Date;
  isGroup: boolean;
  isRedacted: boolean;
  rawJson?: string;
}
