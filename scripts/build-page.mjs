// The hosted game page runs in a sandboxed frame with no origin, where the browser
// will not load a separate module script without CORS headers. So the build's
// script goes inside the page: dist/page.html is the one file to publish.
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('dist/index.html', 'utf8');
const tag = html.match(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/);
if (!tag) throw new Error('No module script found in dist/index.html');
const js = readFileSync(`dist/${tag[1]}`, 'utf8');
if (js.includes('</script')) throw new Error('The bundle would close its own script tag');
writeFileSync('dist/page.html', html.replace(tag[0], () => `<script type="module">${js}</script>`));
console.log(`dist/page.html: ${(Buffer.byteLength(readFileSync('dist/page.html')) / 1e6).toFixed(2)} MB`);
