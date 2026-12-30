# One-off: crop the Commons panorama, cut out the sky, downscale to scene pixels.
# Usage: python3 tools/scene/make_landscape.py Panorama_von_Pfarrkirchen.JPG tools/scene/landscape.png 500 576
import sys, statistics
from PIL import Image
src, out, X0, TW = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
im=Image.open(src).convert('RGB'); W,H=im.size; P=im.load()
lum=lambda c:0.3*c[0]+0.59*c[1]+0.11*c[2]
hz=[]
for x in range(W):
  ref=None; y=0
  while y<H:
    c=P[x,y]; L=lum(c)
    if ref is None: ref=L
    if L<ref-10 or c[2]-c[0]<10: break
    ref=0.8*ref+0.2*L; y+=1
  hz.append(y)
hz=[int(statistics.median(hz[max(0,i-9):i+10])) for i in range(W)]
rgba=im.convert('RGBA'); A=rgba.load()
for x in range(W):
  for y in range(hz[x]): A[x,y]=(0,0,0,0)
crop=rgba.crop((X0,0,W,H)); s=TW/crop.width
small=crop.resize((TW,round(H*s)),Image.BOX)
small.save(out); print(small.size)
