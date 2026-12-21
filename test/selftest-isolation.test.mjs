import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('a successful retry leaves the previous failed run available for inspection', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-learn-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const path of ['package.json', 'README.md', 'lib', 'scripts/selftest.mjs']) {
    cpSync(new URL(`../${path}`, import.meta.url), join(root, path), { recursive: true });
  }

  const run = () => spawnSync(process.execPath, ['scripts/selftest.mjs'], {
    cwd: root,
    env: { ...process.env, TMPDIR: root, TEMP: root, TMP: root },
    encoding: 'utf8',
  });

  // Trigger the documentation check in the copy, then retry with the correct README.
  const readme = join(root, 'README.md');
  const original = readFileSync(readme, 'utf8');
  writeFileSync(readme, `${original}\n0 节 0 条断言\n`);
  const failed = run();
  assert.equal(failed.status, 1, failed.stderr);
  const kept = /^sandbox kept for inspection: (.+)$/m.exec(failed.stdout)?.[1];
  assert.ok(kept && existsSync(kept), failed.stdout);

  writeFileSync(readme, original);
  const retry = run();
  assert.equal(retry.status, 0, retry.stdout + retry.stderr);
  const removed = /^sandbox removed: (.+)$/m.exec(retry.stdout)?.[1];
  assert.ok(removed && !existsSync(removed), retry.stdout);
  assert.ok(existsSync(kept), 'the retry removed the failed run');
});
