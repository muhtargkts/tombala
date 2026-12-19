'use strict';

const { spawn } = require('child_process');

const URL_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;

/** Extracts the quick-tunnel URL from a chunk of cloudflared output, or null. */
function parseTunnelUrl(text) {
  const m = URL_RE.exec(text);
  return m ? m[0] : null;
}

/**
 * Starts a Cloudflare quick tunnel to the local port.
 * Resolves { url, stop } or rejects with a helpful error (e.g. cloudflared not installed).
 */
function startTunnel(port, { bin = 'cloudflared', timeoutMs = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let done = false;
    const finish = (fn, val) => { if (!done) { done = true; clearTimeout(timer); fn(val); } };
    const timer = setTimeout(() => {
      child.kill();
      finish(reject, new Error('Timed out waiting for the Cloudflare tunnel URL.'));
    }, timeoutMs);

    const onData = (buf) => {
      const url = parseTunnelUrl(buf.toString());
      if (url) finish(resolve, { url, stop: () => child.kill() });
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData); // cloudflared logs to stderr
    child.on('error', (err) => {
      finish(reject, err.code === 'ENOENT'
        ? new Error('cloudflared is not installed. See README ("Internet access via Cloudflare").')
        : err);
    });
    child.on('exit', (code) => finish(reject, new Error(`cloudflared exited early (code ${code}).`)));
  });
}

module.exports = { parseTunnelUrl, startTunnel };
