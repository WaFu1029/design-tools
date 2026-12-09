import re, sys, subprocess, collections, urllib.parse
site = sys.argv[1]
def get(u):
    return subprocess.run(['curl','-sL','--max-time','15','-A','Mozilla/5.0',u],capture_output=True,text=True,errors='ignore').stdout
html = get(site)
css = [html]
for href in re.findall(r'href="([^"]+\.css[^"]*)"', html)[:8]:
    css.append(get(urllib.parse.urljoin(site, href.replace('&amp;','&'))))
text = '\n'.join(css)
cnt = collections.Counter()
for h in re.findall(r'#([0-9a-fA-F]{6})\b', text): cnt[h.lower()] += 1
for h in re.findall(r'#([0-9a-fA-F]{3})\b(?![0-9a-fA-F])', text): cnt[''.join(c*2 for c in h.lower())] += 1
print(site, len(text)//1024, 'KB')
print(' '.join(f'#{h}:{n}' for h, n in cnt.most_common(18)))
