// ワールド図鑑の一覧に出す画像（icons/worlds/*.jpg）を作り直す。
// その場で3Dから作ると画面が数秒止まるので、前もって作っておく。
// 島の見た目を変えたら、stamp_version.py の前に実行する（Playwright が必要）:
//     node tools/make_thumbs.js
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'icons', 'worlds');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    fs.readFile(file, (err, data) => {
      res.writeHead(err ? 404 : 200, { 'content-type': err ? 'text/html' : (TYPES[path.extname(file)] ?? 'application/octet-stream') });
      res.end(data);
    });
  });
  await new Promise((done) => server.listen(0, done));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}/blank`); // 何も動いていないページで作る
  const urls = await page.evaluate(async () => {
    const { WorldPreview } = await import('/js/world-page/preview.js');
    const { WORLDS, baseMinutes, finishMinutes } = await import('/js/world/worlds.js');
    const preview = new WorldPreview();
    const out = {};
    for (const w of WORLDS) out[w.id] = await preview.snapshot(w.id, baseMinutes(w, finishMinutes(w)));
    return out;
  });
  fs.mkdirSync(OUT, { recursive: true });
  for (const [id, url] of Object.entries(urls)) fs.writeFileSync(path.join(OUT, `${id}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  await browser.close();
  server.close();
  console.log(`${Object.keys(urls).length} 枚を ${path.relative(ROOT, OUT)} に書き出しました`);
})();
