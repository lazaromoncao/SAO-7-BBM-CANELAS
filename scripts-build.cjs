const fs = require('fs');
const path = require('path');
const root = __dirname;
const dist = path.join(root, 'dist');
const supabaseUrlInput = process.env.SUPABASE_URL || 'https://wnyqpgbtcechpagmmnne.supabase.co/rest/v1/';
const supabaseUrl = supabaseUrlInput.replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || 'sb_publishable_LCMDProo4tmg7R1U2jgSzA_7nN7KgNv';
if (new URL(supabaseUrl).protocol !== 'https:') {
  throw new Error('SUPABASE_URL must use HTTPS.');
}
if (supabaseKey.startsWith('sb_secret_')) {
  throw new Error('Use the Supabase publishable/anon key, never a secret or service_role key.');
}
if (supabaseKey.split('.').length === 3) {
  try {
    const payload = JSON.parse(Buffer.from(supabaseKey.split('.')[1], 'base64url').toString());
    if (payload.role === 'service_role') {
      throw new Error('Use the Supabase publishable/anon key, never a service_role key.');
    }
  } catch (error) {
    if (error.message.includes('service_role')) throw error;
  }
}
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
const files = [
  ['index.html', 'index.html'],
  ['manifest.webmanifest', 'manifest.webmanifest'],
  ['public/sw.js', 'sw.js'],
  ['public/icon.svg', 'icon.svg']
];
for (const [src, dest] of files) {
  let contents = fs.readFileSync(path.join(root, src));
  if (src === 'index.html') {
    const html = contents.toString();
    const marker = 'window.STOCK_SUPABASE_CONFIG = null;';
    if (!html.includes(marker)) throw new Error('Supabase configuration marker is missing from index.html.');
    contents = Buffer.from(html.replace(marker, `window.STOCK_SUPABASE_CONFIG = ${JSON.stringify({ url: supabaseUrl, key: supabaseKey })};`));
  }
  fs.writeFileSync(path.join(dist, dest), contents);
}
