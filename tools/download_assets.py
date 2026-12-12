#!/usr/bin/env python3
"""Descarga assets gratis: Kenney (CC0, flujo download-link) + modelos three.js examples."""
import http.cookiejar, json, re, sys, urllib.request, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DL = ROOT / 'downloads'
RAW = ROOT / 'public' / 'models' / 'raw'
DL.mkdir(parents=True, exist_ok=True)
RAW.mkdir(parents=True, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126 Safari/537.36'}

def opener():
    cj = http.cookiejar.CookieJar()
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))

def fetch(op, url, timeout=60):
    req = urllib.request.Request(url, headers=UA)
    return op.open(req, timeout=timeout)

def kenney_download(op, slug):
    dest = DL / f"kenney_{slug}.zip"
    if dest.exists() and dest.stat().st_size > 10000:
        print(f"SKIP {dest.name} ({dest.stat().st_size})"); return dest
    page = fetch(op, f"https://kenney.nl/assets/{slug}").read().decode('utf-8', 'ignore')
    m = re.search(r"data-download-id=['\"]([^'\"]+)['\"]", page)
    if not m:
        print(f"SIN download-id: {slug}"); return None
    dl_id = m.group(1)
    req = urllib.request.Request(f"https://kenney.nl/download-link/{dl_id}", headers={**UA, 'Referer': f"https://kenney.nl/assets/{slug}", 'X-Requested-With': 'XMLHttpRequest', 'Accept': 'application/json'})
    resp = op.open(req, timeout=60).read().decode('utf-8', 'ignore')
    url = json.loads(resp)['url']
    with fetch(op, url, timeout=300) as r, open(dest, 'wb') as f:
        while True:
            chunk = r.read(1 << 20)
            if not chunk: break
            f.write(chunk)
    print(f"OK kenney {slug}: {dest.stat().st_size} bytes")
    return dest

def download_file(url, dest, timeout=300):
    if dest.exists() and dest.stat().st_size > 10000:
        print(f"SKIP {dest.name} ({dest.stat().st_size})"); return
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r, open(dest, 'wb') as f:
        while True:
            chunk = r.read(1 << 20)
            if not chunk: break
            f.write(chunk)
    print(f"OK {dest.name}: {dest.stat().st_size} bytes")

def list_zip(path, limit=25):
    try:
        with zipfile.ZipFile(path) as z:
            names = z.namelist()
            print(f"ZIP {path.name}: {len(names)} ficheros. Muestra:")
            for n in names[:limit]: print('  ', n)
    except Exception as e:
        print(f"ZIP ERR {path.name}: {e}")

if __name__ == '__main__':
    op = opener()
    # --- buscar slug armas Kenney en tag:weapon ---
    try:
        tag = fetch(op, 'https://kenney.nl/assets/tag:weapon').read().decode('utf-8', 'ignore')
        slugs = sorted(set(re.findall(r"/assets/([a-z0-9][a-z0-9-]+)", tag)))
        print('TAG weapon slugs:', [s for s in slugs if 'weapon' in s or 'gun' in s])
    except Exception as e:
        print('TAG ERR', e)
    # --- Kenney packs ---
    for slug in ['city-kit-commercial', 'blaster-kit', 'particle-pack', 'impact-sounds']:
        try:
            p = kenney_download(op, slug)
            if p: list_zip(p, 12)
        except Exception as e:
            print(f'KENNEY ERR {slug}: {e}')
    # --- Modelos three.js examples (humanoides animados) ---
    for name in ['Soldier.glb', 'Michelle.glb', 'Xbot.glb', 'readyplayer.me.glb']:
        try:
            download_file(f'https://threejs.org/examples/models/gltf/{name}', RAW / name)
        except Exception as e:
            print(f'MODEL ERR {name}: {e}')
