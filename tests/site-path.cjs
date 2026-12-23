// Shared paths for the verification scripts.
//
// The site is split across several classic <script> files (see site/index.html).
// appSource() concatenates them in page order so a test can evaluate the whole
// app in one vm context, exactly as the browser shares their globals.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const site = path.join(root, 'site');

function scriptFiles() {
  const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
  return [...html.matchAll(/<script\s+src="([^"?]+)(?:\?[^"]*)?"/g)]
    .map((match) => match[1])
    .filter((src) => !/^(?:https?:)?\/\//.test(src));
}

const appSource = () => scriptFiles()
  .map((src) => fs.readFileSync(path.join(site, src), 'utf8'))
  .join('\n;\n');

const sitePath = (key) => path.join(site, 'data', `${key}.json`);

module.exports = { root, site, scriptFiles, appSource, sitePath };
