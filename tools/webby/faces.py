import re, sys, subprocess, collections, urllib.parse
site = sys.argv[1]
get = lambda u: subprocess.run(['curl','-sL','--max-time','20','-A','Mozilla/5.0',u],capture_output=True,text=True,errors='ignore').stdout
html = get(site); parts=[html]
for href in re.findall(r'href="([^"]+\.css[^"]*)"', html)[:10]: parts.append(get(urllib.parse.urljoin(site, href.replace('&amp;','&'))))
t='\n'.join(parts)
faces=collections.defaultdict(set)
for blk in re.findall(r'@font-face\s*\{([^}]*)\}', t):
    f=re.search(r'font-family:\s*["\']?([^;"\'}]+)', blk); w=re.search(r'font-weight:\s*([^;}]+)', blk)
    if f: faces[f.group(1).strip()].add((w.group(1).strip() if w else '400'))
print(site)
for f,ws in faces.items():
    if 'Fallback' in f: continue
    print('  face', f, sorted(ws))
wc=collections.Counter(re.findall(r'font-weight:\s*(\d{3}|bold|normal)', t))
print('  weights used', wc.most_common(8))
for v in sorted(set(re.findall(r'--font-[a-z-]+:\s*[^;}]{0,90}', t)))[:8]: print('  var', v)
