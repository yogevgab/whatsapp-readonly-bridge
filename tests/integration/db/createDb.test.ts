import { describe, it, expect, afterEach } from 'vitest';
import { existsSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { createDb } from '../../../src/db/client.js';

const testDir = join(tmpdir(), 'wa-bridge-createdb-test-' + process.pid);

afterEach(() => {
  if (existsSync(testDir)) {
    rmSync(testDir, { recursive: true, force: true });
  }
});

describe('createDb', () => {
  it('creates parent directory when it does not exist', () => {
    const dbPath = join(testDir, 'nested', 'sub', 'bridge.db');
    expect(existsSync(join(testDir, 'nested'))).toBe(false);
    createDb(dbPath);
    expect(existsSync(dbPath)).toBe(true);
  });

  it('succeeds when parent directory already exists', () => {
    const dbPath = join(testDir, 'bridge.db');
    createDb(dbPath); // first call creates dir
    // second call should not throw
    expect(() => createDb(dbPath)).not.toThrow();
  });

  it('works with :memory: without attempting directory creation', () => {
    expect(() => createDb(':memory:')).not.toThrow();
  });
});
