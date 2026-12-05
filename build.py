"""Builds index.html from page.html: expands {{img ...}} tags into responsive <img> elements.

Photos come from Pexels (Pexels licence, credited on the page and in PHOTOS below) and are served
by the Pexels image CDN at the widths each slot needs. To self-host later, download the originals,
encode AVIF/WebP and point SRC() at the local files.
Run: python3 build.py
"""
import html, re, pathlib

ROOT = pathlib.Path(__file__).parent

# id: (photographer, title on Pexels, place stated on Pexels)
PHOTOS = {
    '14701162': ('brazil topno', 'Calm Sea under Blue Sky', 'Sambalpur, Odisha'),
    '35646356': ('Rishu Bhosale', 'Tranquil Beach Scene with Canoe in Malvan, India', 'Malvan, Maharashtra'),
    '19753349': ('William Chen', 'Close-up of Rock Formation on the Coast of Sea', 'New Taipei City, Taiwan'),
    '9644710': ('rajeev shinde', 'Aerial Shot of a Beach', 'Kunkeshwar, Maharashtra'),
    '32279205': ('Charlie .', 'Traditional House Surrounded by Lush Greenery', 'India'),
    '8681467': ('Ksu&Eli Studio', 'Hanging Woven Hammock In A Veranda', ''),
    '28903096': ('pedro furtado', 'Lush Mango Orchard Under Blue Sky', ''),
    '39004064': ('Prasad Anvekar', 'Traditional Indian Thali with Fish and Curry', ''),
    '4514145': ('ArtHouse Studio', 'Man with a fire on a beach at night', ''),
    '10673221': ('Ron Lach', 'Woman Holding Journal', ''),
}
WIDTHS = (480, 800, 1200, 1600, 2400)

def SRC(pid, w):
    return f'https://images.pexels.com/photos/{pid}/pexels-photo-{pid}.jpeg?auto=compress&cs=tinysrgb&w={w}'

def img(pid, alt, sizes, cls='', eager=False, pos=''):
    srcset = ', '.join(f'{SRC(pid, w)} {w}w' for w in WIDTHS)
    attrs = [f'src="{SRC(pid, 1200)}"', f'srcset="{srcset}"', f'sizes="{sizes}"', f'alt="{html.escape(alt, quote=True)}"',
             'decoding="async"', 'fetchpriority="high"' if eager else 'loading="lazy"']
    if cls: attrs.append(f'class="{cls}"')
    if pos: attrs.append(f'style="object-position:{pos}"')
    return '<img ' + ' '.join(attrs) + '>'

def credits():
    rows = []
    for pid, (by, title, place) in PHOTOS.items():
        where = f', {place}' if place else ''
        rows.append(f'<li><a href="https://www.pexels.com/photo/{pid}/">{html.escape(title)}</a>{html.escape(where)}, by {html.escape(by)}</li>')
    return '\n'.join(rows)

import hashlib
def ver(*names):
    h = hashlib.sha1()
    for n in names: h.update((ROOT / n).read_bytes())
    return h.hexdigest()[:8]
# cache-busting: every asset URL carries a hash of the files, so an update never mixes old and new files
js = (ROOT / 'script.js').read_text()
v_mods = ver('sea.js', 'motion.js')
js2 = re.sub(r"from '\./(sea|motion)\.js(\?v=\w+)?'", lambda m: f"from './{m.group(1)}.js?v={v_mods}'", js)
if js2 != js: (ROOT / 'script.js').write_text(js2)
src = (ROOT / 'page.html').read_text()
src = src.replace('href="styles.css"', f'href="styles.css?v={ver("styles.css")}"').replace('src="script.js"', f'src="script.js?v={ver("script.js")}"')
def expand(m):
    kv = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
    return img(kv['id'], kv.get('alt', ''), kv.get('sizes', '100vw'), kv.get('class', ''), kv.get('eager') == '1', kv.get('pos', ''))
out = re.sub(r'\{\{img ([^}]*)\}\}', expand, src).replace('{{credits}}', credits())
assert '{{' not in out, 'unexpanded tag'
(ROOT / 'index.html').write_text(out)
print('index.html', len(out), 'bytes,', out.count('<img '), 'images')
