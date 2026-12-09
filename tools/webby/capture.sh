#!/bin/bash
# usage: tools/webby/capture.sh URL [budget_ms]
# Headless Chrome screenshot of the top 1440x900 of a page (from a 1300-tall window, so bottom-pinned
# cookie banners fall outside), then the most common screenshot colours, CSS hex counts, @font-face
# families and font weights. Writes tools/webby/.cache/<host>.png and <host>.txt; gives up after 150s.
u="$1"; B="${2:-25000}"
H="$(cd "$(dirname "$0")" && pwd)"; D="$H/.cache"; mkdir -p "$D"
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
n=$(echo "$u" | sed -E 's#https?://(www\.)?##; s#/.*##')
"$C" --headless=new --hide-scrollbars --no-first-run --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist \
  --user-data-dir="$D/p-$n" --user-agent="$UA" --window-size=1440,1300 --virtual-time-budget="$B" \
  --screenshot="$D/$n.tall.png" "$u" >/dev/null 2>&1 &
pid=$!; ( sleep 150; kill $pid 2>/dev/null; pkill -f "p-$n" 2>/dev/null ) & w=$!
wait $pid 2>/dev/null; kill $w 2>/dev/null
{
python3 - "$D" "$n" <<'PY'
import sys
from PIL import Image
from collections import Counter
D,n=sys.argv[1],sys.argv[2]
try:
  im=Image.open(f'{D}/{n}.tall.png').convert('RGB').crop((0,0,1440,900)); im.save(f'{D}/{n}.png')
  q=im.resize((288,180)).quantize(8).convert('RGB'); tot=288*180
  print('==',n,'pixels:',' '.join('#%02x%02x%02x %d%%'%(c+(round(v*100/tot),)) for c,v in Counter(q.getdata()).most_common(7)))
except Exception as e: print('==',n,'CAPTURE FAILED',e)
PY
python3 -I "$H/colors.py" "$u" | tail -1 | cut -c1-200
python3 -I "$H/faces.py" "$u" | grep -E 'face|weights used' | grep -v -i 'placeholder\|fallback\|icon\|katex' | head -8 | cut -c1-140
} > "$D/$n.txt"
cat "$D/$n.txt"
