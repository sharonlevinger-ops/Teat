// Inlines every local file into one self-contained page: node build.cjs -> dist/index.html
const fs = require('fs'), p = require('path'), rd = f => fs.readFileSync(p.join(__dirname, f), 'utf8');
let h = rd('index.html').replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>/g, '').replace(/<link rel="stylesheet" href="(src\/[^"]+)">/, (_, f) => `<style>\n${rd(f)}</style>`).replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>\n${rd(f).replace(/<\/script/g, '<\\/script')}\n</script>\n`);
fs.mkdirSync(p.join(__dirname, 'dist'), { recursive: true }); fs.writeFileSync(p.join(__dirname, 'dist/index.html'), h); console.log((h.length / 1024 | 0) + ' KB');
