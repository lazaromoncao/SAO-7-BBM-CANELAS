const fs = require('fs');
const path = require('path');
const root = __dirname;
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
const files = [
  ['index.html', 'index.html'],
  ['offline.js', 'offline.js'],
  ['manifest.webmanifest', 'manifest.webmanifest'],
  ['public/icon.svg', 'icon.svg']
];
for (const [src, dest] of files) {
  fs.copyFileSync(path.join(root, src), path.join(dist, dest));
}
