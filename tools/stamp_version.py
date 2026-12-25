#!/usr/bin/env python3
"""index.html の CSS・JS の読み込みに版の印（?v=中身のハッシュ）を付ける。

GitHub Pages はファイルを最大10分キャッシュさせるので、更新直後に
「新しい HTML + 古い CSS/JS」が混ざることがある。中身から作った印を付けると、
中身が変わったファイルは必ず新しく読み込まれ、混ざらなくなる。

使い方（リポジトリの一番上で、コミットの前に実行）:
    python3 tools/stamp_version.py
"""
import hashlib
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
CSS = ['css/tokens.css', 'css/controls.css', 'css/style.css', 'css/capture.css', 'css/world.css']
# ページごとの CSS と、最初に読み込む JS
PAGES = {
    'index.html': (['css/tokens.css', 'css/controls.css', 'css/style.css', 'css/capture.css'], 'js/app.js'),
    'world.html': (['css/tokens.css', 'css/controls.css', 'css/style.css', 'css/world.css'], 'js/world-page/main.js'),
}
MODULES = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / 'js').rglob('*.js')) + ['vendor/mp4-muxer.mjs', 'vendor/three.js']
THUMBS = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / 'icons/worlds').glob('*.jpg'))
# 地球の絵。読み込む JS の版の印が ?v= になるので、中身が変わったときに印も変わるようにする
ATLAS = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / 'icons/atlas').rglob('*.*'))


def digest(paths):
    h = hashlib.sha256()
    for path in paths:
        h.update(path.encode())
        h.update((ROOT / path).read_bytes())
    return h.hexdigest()[:10]


def main():
    version = digest(CSS + MODULES + THUMBS + ATLAS)
    # import map：モジュールどうしの import（'./store.js' など）にも同じ印を付ける
    imports = {f'./{p}': f'./{p}?v={version}' for p in MODULES}
    importmap = json.dumps({'imports': imports}, indent=2, ensure_ascii=False).replace('\n', '\n  ')
    pattern = re.compile(r'<!-- version:start.*?<!-- version:end -->', re.S)
    for page, (css, entry) in PAGES.items():
        links = '\n'.join(f'  <link rel="stylesheet" href="{p}?v={version}">' for p in css)
        block = (
            '<!-- version:start（tools/stamp_version.py が書き換える） -->\n'
            f'{links}\n'
            f'  <script type="importmap">\n  {importmap}\n  </script>\n'
            f'  <script type="module" src="{entry}?v={version}"></script>\n'
            '  <!-- version:end -->'
        )
        path = ROOT / page
        html = path.read_text(encoding='utf-8')
        if not pattern.search(html):
            raise SystemExit(f'{page} に version:start / version:end の印がありません')
        path.write_text(pattern.sub(lambda _: block, html), encoding='utf-8')
    print(f'version {version}')


if __name__ == '__main__':
    main()
