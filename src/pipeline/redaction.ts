import type { NormalizedMessage } from '../adapters/types.js';
import type { Config } from '../config/schema.js';

const BUILTIN_RULES: Record<string, RegExp> = {
  creditCard: /\b(?:\d[ -]?){13,16}\d\b/g,
  ssn: /\b\d{3}-\d{2}-\d{4}\b/g,
  phoneNumbers: /\b\+?[\d\s\-().]{7,20}\b/g,
};

export function applyRedaction(
  msg: NormalizedMessage,
  config: Config
): NormalizedMessage {
  if (!config.privacy.redaction.enabled || msg.body === null) {
    return msg;
  }

  let body = msg.body;
  let wasRedacted = false;

  // Apply built-in rules
  const builtinCfg = config.privacy.redaction.builtinRules;
  for (const [ruleName, pattern] of Object.entries(BUILTIN_RULES)) {
    if (!builtinCfg[ruleName as keyof typeof builtinCfg]) continue;

    const replaced = body.replace(pattern, `[REDACTED:${ruleName}]`);
    if (replaced !== body) {
      body = replaced;
      wasRedacted = true;
    }
  }

  // Apply custom rules
  for (const rule of config.privacy.redaction.customRules) {
    try {
      const re = new RegExp(rule.pattern, 'g');
      const replaced = body.replace(re, `[REDACTED:${rule.name}]`);
      if (replaced !== body) {
        body = replaced;
        wasRedacted = true;
      }
    } catch {
      // Invalid regex — skip silently (should be caught at config validation in the future)
    }
  }

  if (!wasRedacted) return msg;

  return { ...msg, body, isRedacted: true };
}
