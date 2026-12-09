# usage: python3 tools/webby/logos.py webby/index.html
# For each site with a capture in tools/webby/.cache, find saturated colours in the logo/nav strip (top 90px, left 360px, and the right-hand nav buttons)
# that aren't already close to a colour in its palette.
import re, sys, colorsys, os
from PIL import Image
from collections import Counter
import pathlib
D=str(pathlib.Path(__file__).resolve().parent/'.cache')+'/'
src=open(sys.argv[1]).read()
items=re.findall(r"\{url: '([^']+)', name: '((?:[^'\\]|\\.)*)'.*?colors: \[([^\]]*)\]", src)
def hx(c): return '#%02x%02x%02x'%c
def dist(a,b): return sum((x-y)**2 for x,y in zip(a,b))**.5
for url,name,cols in items:
    host=re.sub(r'^https?://(www\.)?','',url).split('/')[0]
    f=next((D+n for n in [host+'.png', host+'.png.jpg'] if os.path.exists(D+n)), None)
    if not f: print(name,'(no local capture)'); continue
    im=Image.open(f).convert('RGB'); W,H=im.size; k=W/1440
    pal=[tuple(int(h[i:i+2],16) for i in (1,3,5)) for h in re.findall(r"#[0-9a-f]{6}", cols)]
    found=[]
    for box in [(0,0,360,90),(1080,0,1440,90)]:
        c=Counter()
        for p in im.crop(tuple(int(v*k) for v in box)).getdata():
            h,l,s=colorsys.rgb_to_hls(*(v/255 for v in p))
            if s>0.45 and 0.2<l<0.85: c[p]+=1
        for p,n in c.most_common(40):
            if n<10: break
            if all(dist(p,q)>60 for q in pal) and all(dist(p,q)>40 for q,_ in found): found.append((p,n))
    if found: print(f'{name:14s}', ', '.join(f'{hx(p)} ({n}px)' for p,n in found[:3]))
