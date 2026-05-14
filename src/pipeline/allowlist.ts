import type { NormalizedMessage } from '../adapters/types.js';
import type { Config } from '../config/schema.js';

export function applyAllowlist(
  msg: NormalizedMessage,
  config: Config
): NormalizedMessage | null {
  // Drop fromMe messages when includeFromMe is false
  if (!config.privacy.includeFromMe && msg.fromMe) return null;

  // Drop if allowlist enabled and chat JID not in list
  if (
    config.privacy.allowlist.enabled &&
    !config.privacy.allowlist.jids.includes(msg.chatJid)
  ) {
    return null;
  }

  return msg;
}
