import { describe, it, expect } from 'vitest';
import { applyRedaction } from '../../../src/pipeline/redaction.js';
import type { NormalizedMessage } from '../../../src/adapters/types.js';
import type { Config } from '../../../src/config/schema.js';
import { ConfigSchema } from '../../../src/config/schema.js';

function makeMsg(body: string | null): NormalizedMessage {
  return {
    id: 'msg-1',
    chatJid: 'chat@s.whatsapp.net',
    chatName: 'Test Chat',
    senderJid: 'sender@s.whatsapp.net',
    senderName: 'Sender',
    fromMe: false,
    body,
    mediaType: null,
    mediaLocalPath: null,
    timestamp: new Date(),
    isGroup: false,
    isRedacted: false,
  };
}

function makeConfig(overrides: Record<string, unknown> = {}): Config {
  return ConfigSchema.parse(overrides);
}

describe('applyRedaction', () => {
  it('returns body unchanged when redaction is disabled', () => {
    const msg = makeMsg('Call me at 555-123-4567 or 4111-1111-1111-1111');
    const config = makeConfig({ privacy: { redaction: { enabled: false } } });
    const result = applyRedaction(msg, config);
    expect(result.body).toBe(msg.body);
    expect(result.isRedacted).toBe(false);
  });

  it('returns message unchanged when body is null', () => {
    const msg = makeMsg(null);
    const config = makeConfig();
    const result = applyRedaction(msg, config);
    expect(result.body).toBeNull();
    expect(result.isRedacted).toBe(false);
  });

  it('does not redact when no rules are enabled', () => {
    const msg = makeMsg('My SSN is 123-45-6789');
    const config = makeConfig();
    const result = applyRedaction(msg, config);
    expect(result.body).toBe('My SSN is 123-45-6789');
    expect(result.isRedacted).toBe(false);
  });

  it('redacts SSN when ssn rule is enabled', () => {
    const msg = makeMsg('My SSN is 123-45-6789');
    const config = makeConfig({
      privacy: { redaction: { enabled: true, builtinRules: { ssn: true } } },
    });
    const result = applyRedaction(msg, config);
    expect(result.body).toContain('[REDACTED:ssn]');
    expect(result.body).not.toContain('123-45-6789');
    expect(result.isRedacted).toBe(true);
  });

  it('redacts credit card when creditCard rule is enabled', () => {
    const msg = makeMsg('Card: 4111111111111111');
    const config = makeConfig({
      privacy: {
        redaction: { enabled: true, builtinRules: { creditCard: true } },
      },
    });
    const result = applyRedaction(msg, config);
    expect(result.body).toContain('[REDACTED:creditCard]');
    expect(result.isRedacted).toBe(true);
  });

  it('applies custom rule', () => {
    const msg = makeMsg('My token is SECRET-ABC123');
    const config = makeConfig({
      privacy: {
        redaction: {
          enabled: true,
          customRules: [{ name: 'secretToken', pattern: 'SECRET-[A-Z0-9]+' }],
        },
      },
    });
    const result = applyRedaction(msg, config);
    expect(result.body).toContain('[REDACTED:secretToken]');
    expect(result.body).not.toContain('SECRET-ABC123');
    expect(result.isRedacted).toBe(true);
  });

  it('applies multiple patterns in one body', () => {
    const msg = makeMsg('SSN: 123-45-6789 and card: 4111111111111111');
    const config = makeConfig({
      privacy: {
        redaction: {
          enabled: true,
          builtinRules: { ssn: true, creditCard: true },
        },
      },
    });
    const result = applyRedaction(msg, config);
    expect(result.body).toContain('[REDACTED:ssn]');
    expect(result.body).toContain('[REDACTED:creditCard]');
    expect(result.isRedacted).toBe(true);
  });

  it('sets isRedacted=true only when a replacement was made', () => {
    const msg = makeMsg('Hello world');
    const config = makeConfig({
      privacy: { redaction: { enabled: true, builtinRules: { ssn: true } } },
    });
    const result = applyRedaction(msg, config);
    expect(result.body).toBe('Hello world');
    expect(result.isRedacted).toBe(false);
  });
});
