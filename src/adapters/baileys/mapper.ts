import type { proto } from '@whiskeysockets/baileys';
import type { RawMessageEvent, MediaType } from '../types.js';

function extractBody(message: proto.IMessage | null | undefined): string | null {
  if (!message) return null;
  return (
    message.conversation ??
    message.extendedTextMessage?.text ??
    null
  );
}

function extractMediaType(message: proto.IMessage | null | undefined): MediaType | null {
  if (!message) return null;
  if (message.imageMessage) return 'image';
  if (message.videoMessage) return 'video';
  if (message.audioMessage) return 'audio';
  if (message.documentMessage) return 'document';
  if (message.stickerMessage) return 'sticker';
  return null;
}

export function mapBaileysMessage(
  msg: proto.IWebMessageInfo,
  chatJid: string,
  chatName: string
): RawMessageEvent | null {
  const key = msg.key;
  if (!key?.id) return null;

  const senderJid = key.participant ?? key.remoteJid ?? '';
  const isGroup = chatJid.endsWith('@g.us');
  const fromMe = key.fromMe ?? false;

  const pushName = msg.pushName ?? senderJid;
  const timestamp = msg.messageTimestamp
    ? new Date(Number(msg.messageTimestamp) * 1000)
    : new Date();

  return {
    id: key.id,
    chatJid,
    chatName,
    senderJid,
    senderName: pushName,
    fromMe,
    body: extractBody(msg.message),
    mediaType: extractMediaType(msg.message),
    timestamp,
    isGroup,
    rawJson: msg,
  };
}
