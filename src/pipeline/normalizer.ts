import type { RawMessageEvent, NormalizedMessage } from '../adapters/types.js';

export function normalize(raw: RawMessageEvent): NormalizedMessage {
  return {
    id: raw.id,
    chatJid: raw.chatJid,
    chatName: raw.chatName,
    senderJid: raw.senderJid,
    senderName: raw.senderName,
    fromMe: raw.fromMe,
    body: raw.body,
    mediaType: raw.mediaType,
    mediaLocalPath: null,
    timestamp: raw.timestamp,
    isGroup: raw.isGroup,
    isRedacted: false,
  };
}
