'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseTunnelUrl, startTunnel } = require('../src/tunnel');

test('parseTunnelUrl finds the quick-tunnel URL in cloudflared logs', () => {
  const log = '2026-01-01T00:00:00Z INF |  https://quiet-river-fox-1234.trycloudflare.com  |';
  assert.strictEqual(parseTunnelUrl(log), 'https://quiet-river-fox-1234.trycloudflare.com');
});

test('parseTunnelUrl ignores unrelated output', () => {
  assert.strictEqual(parseTunnelUrl('Requesting new quick Tunnel on trycloudflare.com...'), null);
  assert.strictEqual(parseTunnelUrl('https://api.trycloudflare.com/tunnel'), 'https://api.trycloudflare.com');
});

test('startTunnel explains when cloudflared is missing', async () => {
  await assert.rejects(startTunnel(3000, { bin: 'definitely-not-installed-xyz' }), /not installed/);
});

test('startTunnel resolves with the URL printed by the process', async () => {
  const fake = `${process.execPath}`;
  // Use node itself as a fake "cloudflared" that prints a URL to stderr and stays alive.
  const script = "console.error('https://fake-one-2.trycloudflare.com'); setInterval(()=>{},1000)";
  const bin = require('path').join(require('os').tmpdir(), `fake-cf-${process.pid}.sh`);
  require('fs').writeFileSync(bin, `#!/bin/sh\nexec "${fake}" -e "${script}"\n`, { mode: 0o755 });
  const t = await startTunnel(3000, { bin });
  assert.strictEqual(t.url, 'https://fake-one-2.trycloudflare.com');
  t.stop();
  require('fs').unlinkSync(bin);
});
