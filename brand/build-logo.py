import sys, os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from PIL import Image, ImageDraw

font_path, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
INK, STEEL, ENAMEL = '#171b21', '#e7eaee', '#fafbfc'

# J2 mark, 64-unit grid. (x, y, w, h)
R = [(18,8,44,6),(21,14,38,3),(23,16,7,22),(36.5,16,7,22),(50,16,7,22),(21,37,38,3),(18,40,44,6),(7.5,49.5,8.5,8.5),(0.5,58.5,5.5,5.5)]
def rects(dx=0, dy=0, s=1):
    return ''.join(f'<rect x="{(x+dx)*s:g}" y="{(y+dy)*s:g}" width="{w*s:g}" height="{h*s:g}"/>' for x,y,w,h in R)

def write(name, txt):
    open(os.path.join(out, name), 'w', encoding='utf-8').write(txt)

# Mark: square 64 grid, content nudged to centre (bounds x .5-62, y 8-64)
dx, dy = (64-61.5)/2-0.5, (64-56)/2-8
for nm, fill in [('mark.svg', INK), ('mark-dark.svg', STEEL), ('mark-currentcolor.svg', 'currentColor')]:
    write(nm, f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="{fill}"><title>Polititype</title>{rects(dx,dy)}</svg>\n')

write('favicon.svg', f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><style>g{{fill:{INK}}}@media (prefers-color-scheme:dark){{g{{fill:{STEEL}}}}}</style><g>{rects(dx,dy)}</g></svg>\n')

# Wordmark: Mona Sans at wght 620, wdth 115, tracking -0.025em, outlined
vf = TTFont(font_path)
f = instantiateVariableFont(vf, {'wght': 620, 'wdth': 115})
upm = f['head'].unitsPerEm; xh = f['OS/2'].sxHeight
gs = f.getGlyphSet(); cmap = f.getBestCmap(); hmtx = f['hmtx']
S = 19/24*64            # font size in mark units (header: 24px mark, 19px type)
k = S/upm
track = -0.025*upm
base = 27 + xh*k/2      # x-height centred on the column
x0 = 62 + 8/24*64       # gap of 8px at header scale
pen = SVGPathPen(gs)
cx = 0
for ch in 'polititype':
    g = cmap[ord(ch)]
    tp = TransformPen(pen, (k, 0, 0, -k, x0 + cx*k, base))
    gs[g].draw(tp)
    cx += hmtx[g][0] + track
width = x0 + (cx - track)*k
d = pen.getCommands()
# The wordmark's tallest letters (l, t, i's dot) reach y=3.57, above the mark's top at 8.
top, bot = 3.0, 64.5
vb = f'0 {top} {width+0.5:.2f} {bot-top}'
for nm, fill in [('lockup.svg', INK), ('lockup-dark.svg', STEEL), ('lockup-currentcolor.svg', 'currentColor')]:
    write(nm, f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" fill="{fill}"><title>Polititype</title>{rects()}<path d="{d}"/></svg>\n')
write('wordmark.svg', f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0-0.5:.2f} {base-S*0.78:.2f} {width-x0+1:.2f} {S*1.05:.2f}" fill="{INK}"><title>Polititype</title><path d="{d}"/></svg>\n')

# PNG app icons: steel mark on graphite tile, mark at 64% of tile
def icon(px, name, bg=INK, fg=STEEL, frac=0.64):
    sc = 4
    im = Image.new('RGB', (px*sc, px*sc), bg); dr = ImageDraw.Draw(im)
    s = px*sc*frac/61.5
    ox = (px*sc - 61.5*s)/2 - 0.5*s; oy = (px*sc - 56*s)/2 - 8*s
    for x,y,w,h in R:
        dr.rectangle([ox+x*s, oy+y*s, ox+(x+w)*s-1, oy+(y+h)*s-1], fill=fg)
    im.resize((px, px), Image.LANCZOS).save(os.path.join(out, name))
icon(512, 'icon-512.png'); icon(192, 'icon-192.png'); icon(180, 'apple-touch-icon.png')
icon(32, 'favicon-32.png', bg=ENAMEL, fg=INK, frac=0.9)
print('ok', round(width,2))
