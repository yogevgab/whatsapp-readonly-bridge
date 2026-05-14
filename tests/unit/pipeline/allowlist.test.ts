import { describe, it, expect } from 'vitest';
import { applyAllowlist } from '../../../src/pipeline/allowlist.js';
import type { NormalizedMessage } from '../../../src/adapters/types.js';
import { ConfigSchema } from '../../../src/config/schema.js';
import type { Config } from '../../../src/config/schema.js';

function makeMsg(overrides: Partial<NormalizedMessage> = {}): NormalizedMessage {
  return {
    id: 'msg-1',
    chatJid: 'chat1@s.whatsapp.net',
    chatName: 'Chat 1',
    senderJid: 'sender@s.whatsapp.net',
    senderName: 'Sender',
    fromMe: false,
    body: 'Hello',
    mediaType: null,
    mediaLocalPath: null,
    timestamp: new Date(),
    isGroup: false,
    isRedacted: false,
    ...overrides,
  };
}

function makeConfig(overrides: Record<string, unknown> = {}): Config {
  return ConfigSchema.parse(overrides);
}

describe('applyAllowlist', () => {
  it('passes message when fromMe=false and includeFromMe=false (default)', () => {
    const msg = makeMsg({ fromMe: false });
    const config = makeConfig();
    expect(applyAllowlist(msg, config)).not.toBeNull();
  });

  it('drops message when fromMe=true and includeFromMe=false', () => {
    const msg = makeMsg({ fromMe: true });
    const config = makeConfig({ privacy: { includeFromMe: false } });
    expect(applyAllowlist(msg, config)).toBeNull();
  });

  it('passes message when fromMe=true and includeFromMe=true', () => {
    const msg = makeMsg({ fromMe: true });
    const config = makeConfig({ privacy: { includeFromMe: true } });
    expect(applyAllowlist(msg, config)).not.toBeNull();
  });

  it('passes all chats when allowlist is disabled', () => {
    const msg = makeMsg({ chatJid: 'anychat@s.whatsapp.net' });
    const config = makeConfig({
      privacy: { allowlist: { enabled: false, jids: [] } },
    });
    expect(applyAllowlist(msg, config)).not.toBeNull();
  });

  it('passes chat JID in allowlist when enabled', () => {
    const msg = makeMsg({ chatJid: 'allowed@s.whatsapp.net' });
    const config = makeConfig({
      privacy: {
        allowlist: { enabled: true, jids: ['allowed@s.whatsapp.net'] },
      },
    });
    expect(applyAllowlist(msg, config)).not.toBeNull();
  });

  it('drops chat JID not in allowlist when enabled', () => {
    const msg = makeMsg({ chatJid: 'notallowed@s.whatsapp.net' });
    const config = makeConfig({
      privacy: {
        allowlist: { enabled: true, jids: ['allowed@s.whatsapp.net'] },
      },
    });
    expect(applyAllowlist(msg, config)).toBeNull();
  });

  it('drops message by fromMe check before allowlist check', () => {
    // fromMe=true, includeFromMe=false — dropped before checking allowlist
    const msg = makeMsg({
      fromMe: true,
      chatJid: 'allowed@s.whatsapp.net',
    });
    const config = makeConfig({
      privacy: {
        includeFromMe: false,
        allowlist: { enabled: true, jids: ['allowed@s.whatsapp.net'] },
      },
    });
    expect(applyAllowlist(msg, config)).toBeNull();
  });
});
