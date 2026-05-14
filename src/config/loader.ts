import { readFileSync, existsSync } from 'fs';
import { parse } from 'yaml';
import { ConfigSchema } from './schema.js';
import type { Config } from './schema.js';
import logger from '../logger.js';

export function loadConfig(): Config {
  const configPath = process.env['CONFIG_PATH'] ?? './config.yml';

  let raw: unknown = {};
  if (existsSync(configPath)) {
    try {
      const content = readFileSync(configPath, 'utf8');
      raw = parse(content) ?? {};
    } catch (err) {
      logger.error({ err, configPath }, 'Failed to read or parse config file');
      process.exit(1);
    }
  } else {
    logger.warn({ configPath }, 'Config file not found; using all defaults');
  }

  // Apply env overrides before validation
  const merged = raw as Record<string, unknown>;

  if (process.env['BRIDGE_API_PORT']) {
    const portNum = parseInt(process.env['BRIDGE_API_PORT'], 10);
    if (!isNaN(portNum)) {
      merged['api'] = { ...(merged['api'] as object | undefined ?? {}), port: portNum };
    }
  }

  if (process.env['BRIDGE_API_HOST']) {
    merged['api'] = { ...(merged['api'] as object | undefined ?? {}), host: process.env['BRIDGE_API_HOST'] };
  }

  if (process.env['BRIDGE_API_BEARER_TOKEN']) {
    merged['api'] = {
      ...(merged['api'] as object | undefined ?? {}),
      bearerToken: process.env['BRIDGE_API_BEARER_TOKEN'],
    };
  }

  if (process.env['BRIDGE_WEBHOOK_SECRET']) {
    merged['webhook'] = {
      ...(merged['webhook'] as object | undefined ?? {}),
      secret: process.env['BRIDGE_WEBHOOK_SECRET'],
    };
  }

  const result = ConfigSchema.safeParse(merged);
  if (!result.success) {
    logger.error({ errors: result.error.format() }, 'Invalid configuration');
    process.exit(1);
  }

  if (result.data.api.host !== '127.0.0.1' && result.data.api.host !== 'localhost') {
    logger.warn(
      { host: result.data.api.host, port: result.data.api.port },
      'API is not bound to localhost. This can expose read access to WhatsApp data on your network; use a strong bearer token and firewall.'
    );
  }

  return result.data;
}
