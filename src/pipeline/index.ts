import type { RawMessageEvent, NormalizedMessage } from '../adapters/types.js';
import type { Config } from '../config/schema.js';
import { normalize } from './normalizer.js';
import { applyAllowlist } from './allowlist.js';
import { applyRedaction } from './redaction.js';

/**
 * Pure function pipeline: raw event → normalized + filtered + redacted message.
 * Returns null if the message should be dropped.
 */
export function processMessage(
  raw: RawMessageEvent,
  config: Config
): NormalizedMessage | null {
  const normalized = normalize(raw);
  const allowed = applyAllowlist(normalized, config);
  if (!allowed) return null;
  return applyRedaction(allowed, config);
}
