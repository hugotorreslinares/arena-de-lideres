
import urllib.request, re
UA={'User-Agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126 Safari/537.36'}
def status(url):
    try:
        req=urllib.request.Request(url, headers=UA, method='HEAD')
        return urllib.request.urlopen(req, timeout=20).status
    except Exception as e:
        return getattr(e,'code','ERR')
cands=['weapon-pack','weapons','3d-weapons','weapon-packs','gun-pack','weapon-kit','military-kit','shooter-pack','blaster-pack','arms-pack','combat-kit','fps-weapons','weapon-package']
for c in cands:
    print(c, status(f'https://kenney.nl/assets/{c}'))
# tag page snippet
try:
    req=urllib.request.Request('https://kenney.nl/assets/tag:weapon', headers=UA)
    t=urllib.request.urlopen(req, timeout=30).read().decode('utf-8','ignore')
    print('TAG len', len(t))
    i=t.lower().find('weapon')
    print('TAG ctx:', t[max(0,i-200):i+400].replace('\n',' ')[:600] if i>=0 else 'sin weapon')
    print('TAG hrefs assets:', sorted(set(re.findall(r"assets/([a-z0-9-]+)", t)))[:40])
except Exception as e:
    print('TAG ERR', e)
