'use strict';

const crypto = require('crypto');
const { createApp, lanUrls } = require('./app');
const { startTunnel } = require('./tunnel');

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || crypto.randomBytes(6).toString('hex');
const WANT_TUNNEL = process.argv.includes('--tunnel') || /^(1|true|yes)$/i.test(process.env.TUNNEL || '');

const { server, state } = createApp({ adminKey: ADMIN_KEY, port: PORT, publicUrl: process.env.PUBLIC_URL });

server.listen(PORT, async () => {
  const urls = lanUrls(PORT);
  console.log('\n🎱 Tombala is running!\n');
  console.log('Players on the same Wi-Fi:');
  (urls.length ? urls : [`http://localhost:${PORT}`]).forEach((u) => console.log(`  ${u}`));
  console.log(`\nAdmin (open on the laptop):\n  http://localhost:${PORT}/admin?key=${ADMIN_KEY}\n`);

  if (state.tunnelUrl) console.log(`Public link (PUBLIC_URL):\n  ${state.tunnelUrl}\n`);
  if (!WANT_TUNNEL) {
    console.log('Wi-Fi not working for everyone? Restart with `npm run start:tunnel` for an internet link.\n');
    return;
  }
  console.log('Starting Cloudflare tunnel...');
  try {
    const { url, stop } = await startTunnel(PORT);
    state.tunnelUrl = url;
    console.log(`\nPlayers from anywhere (internet):\n  ${url}\n`);
    process.on('exit', stop);
  } catch (err) {
    console.error(`\nCould not start the tunnel: ${err.message}\nThe local game still works.\n`);
  }
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
