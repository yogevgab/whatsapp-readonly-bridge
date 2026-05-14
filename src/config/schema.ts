import { z } from 'zod';

const AdapterConfigSchema = z
  .object({
    type: z.enum(['baileys']).default('baileys'),
    authDir: z.string().default('./data/auth'),
    syncFullHistory: z.boolean().default(true),
  })
  .default({});

const DatabaseConfigSchema = z
  .object({
    path: z.string().default('./data/bridge.db'),
    storeRaw: z.boolean().default(false),
  })
  .default({});

const ApiConfigSchema = z
  .object({
    host: z.string().default('127.0.0.1'),
    port: z.number().int().min(1).max(65535).default(3000),
    bearerToken: z.string().default(''),
  })
  .default({});

const AllowlistConfigSchema = z
  .object({
    enabled: z.boolean().default(false),
    jids: z.array(z.string()).default([]),
  })
  .default({});

const RedactionConfigSchema = z
  .object({
    enabled: z.boolean().default(true),
    builtinRules: z
      .object({
        creditCard: z.boolean().default(false),
        ssn: z.boolean().default(false),
        phoneNumbers: z.boolean().default(false),
      })
      .default({}),
    customRules: z
      .array(z.object({ name: z.string(), pattern: z.string() }))
      .default([]),
  })
  .default({});

const PrivacyConfigSchema = z
  .object({
    includeFromMe: z.boolean().default(true),
    allowlist: AllowlistConfigSchema,
    redaction: RedactionConfigSchema,
  })
  .default({});

const MediaConfigSchema = z
  .object({
    download: z.boolean().default(false),
    storagePath: z.string().default('./data/media'),
    maxSizeMb: z.number().int().positive().default(50),
  })
  .default({});

const WebhookConfigSchema = z
  .object({
    enabled: z.boolean().default(false),
    url: z.string().default(''),
    secret: z.string().default(''),
    events: z.array(z.string()).default(['message.new']),
    retryAttempts: z.number().int().min(0).max(10).default(3),
    timeoutMs: z.number().int().min(100).max(30000).default(5000),
  })
  .default({})
  .refine((w) => !w.enabled || (w.url.length > 0 && w.secret.length > 0), {
    message: 'webhook.url and webhook.secret are required when webhook.enabled is true',
  });

const LogConfigSchema = z
  .object({
    level: z.enum(['trace', 'debug', 'info', 'warn', 'error']).default('info'),
    pretty: z.boolean().default(false),
  })
  .default({});

export const ConfigSchema = z.object({
  adapter: AdapterConfigSchema,
  database: DatabaseConfigSchema,
  api: ApiConfigSchema,
  privacy: PrivacyConfigSchema,
  media: MediaConfigSchema,
  webhook: WebhookConfigSchema,
  log: LogConfigSchema,
});

export type Config = z.infer<typeof ConfigSchema>;
