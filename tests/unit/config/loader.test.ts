import { describe, it, expect } from 'vitest';
import { ConfigSchema } from '../../../src/config/schema.js';

describe('ConfigSchema validation', () => {
  it('parses minimal config (all defaults)', () => {
    const result = ConfigSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.api.port).toBe(3000);
      expect(result.data.api.host).toBe('127.0.0.1');
      expect(result.data.adapter.syncFullHistory).toBe(true);
      expect(result.data.privacy.includeFromMe).toBe(true);
      expect(result.data.webhook.enabled).toBe(false);
    }
  });

  it('defaults to full read-only history capture', () => {
    const result = ConfigSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.adapter.syncFullHistory).toBe(true);
      expect(result.data.privacy.includeFromMe).toBe(true);
    }
  });

  it('accepts includeFromMe: true explicitly', () => {
    const result = ConfigSchema.safeParse({ privacy: { includeFromMe: true } });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.privacy.includeFromMe).toBe(true);
    }
  });

  it('fails when port is 0', () => {
    const result = ConfigSchema.safeParse({ api: { port: 0 } });
    expect(result.success).toBe(false);
  });

  it('fails when port is 99999', () => {
    const result = ConfigSchema.safeParse({ api: { port: 99999 } });
    expect(result.success).toBe(false);
  });

  it('passes with valid port', () => {
    const result = ConfigSchema.safeParse({ api: { port: 8080 } });
    expect(result.success).toBe(true);
  });

  it('webhook.enabled=false with empty url/secret passes (no error)', () => {
    const result = ConfigSchema.safeParse({
      webhook: { enabled: false, url: '', secret: '' },
    });
    expect(result.success).toBe(true);
  });

  it('webhook.enabled=true with empty url fails validation', () => {
    const result = ConfigSchema.safeParse({
      webhook: { enabled: true, url: '', secret: 'mysecret' },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const msgs = result.error.errors.map((e) => e.message);
      expect(msgs.some((m) => m.includes('webhook.url'))).toBe(true);
    }
  });

  it('webhook.enabled=true with empty secret fails validation', () => {
    const result = ConfigSchema.safeParse({
      webhook: { enabled: true, url: 'https://example.com/hook', secret: '' },
    });
    expect(result.success).toBe(false);
  });

  it('webhook.enabled=true with non-empty url and secret passes', () => {
    const result = ConfigSchema.safeParse({
      webhook: {
        enabled: true,
        url: 'https://example.com/hook',
        secret: 'supersecret',
      },
    });
    expect(result.success).toBe(true);
  });

  it('rejects unknown log level', () => {
    const result = ConfigSchema.safeParse({ log: { level: 'verbose' } });
    expect(result.success).toBe(false);
  });

  it('accepts all valid log levels', () => {
    for (const level of ['trace', 'debug', 'info', 'warn', 'error']) {
      const result = ConfigSchema.safeParse({ log: { level } });
      expect(result.success).toBe(true);
    }
  });
});
