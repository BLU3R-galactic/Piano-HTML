import urllib.request
import re
try:
    req = urllib.request.Request('https://github.com/search?q=path%3A%2Fbad_apple%5C.mid%2F+type%3Acode', headers={'User-Agent': 'Mozilla/5.0'})
    resp = urllib.request.urlopen(req).read().decode('utf-8')
    print("Found links:")
    matches = re.findall(r'href="([^"]+bad_apple.mid)"', resp)
    for m in matches: print(m)
except Exception as e:
    print("Error:", e)
