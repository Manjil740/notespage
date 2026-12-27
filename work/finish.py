from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from math import sqrt
from html import escape
F=Path('assets')
G='#286345';I='#343c38';P='#99543c';L='#d5ddd1'
def plot(n,domain,yr,curves,labels,caption,area=None,hole=None):
    im=Image.new('RGB',(1100,480),'#fafbf6');d=ImageDraw.Draw(im)
    def font(size):return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',size)
    x0,x1=domain;y0,y1=yr
    def xy(x,y):return (70+(x-x0)/(x1-x0)*680,400-(y-y0)/(y1-y0)*350)
    for k in range(int(x0),int(x1)+1):
        a,b=xy(k,y0);d.line((a,50,a,400),fill=L);d.text((a,414),str(k),font=font(18),fill=I,anchor='mt')
    for k in range(int(y0),int(y1)+1):
        a,b=xy(x0,k);d.line((70,b,750,b),fill=L);d.text((55,b),str(k),font=font(18),fill=I,anchor='rm')
    if area:
        for low,high,fn,col in area:
            pts=[xy(low,0)]+[xy(low+(high-low)*i/180,fn(low+(high-low)*i/180)) for i in range(181)]+[xy(high,0)]
            d.polygon(pts,fill=col)
    if y0<=0<=y1:d.line([xy(x0,0),xy(x1,0)],fill=I,width=2)
    if x0<=0<=x1:d.line([xy(0,y0),xy(0,y1)],fill=I,width=2)
    for label,fn,lo,hi,col in curves:
        vals=[]
        for j in range(501):
            x=lo+(hi-lo)*j/500;y=fn(x)
            if y0<=y<=y1:vals.append(xy(x,y))
            elif vals:
                if len(vals)>1:d.line(vals,fill=col,width=4)
                vals=[]
        if len(vals)>1:d.line(vals,fill=col,width=4)
    if hole:
        x,y=xy(*hole);d.ellipse((x-9,y-9,x+9,y+9),fill='white',outline=G,width=4)
    d.text((805,65),'READ THE GRAPH',font=font(19),fill=G)
    for j,t in enumerate(labels):d.text((805,112+42*j),t,font=font(20),fill=I)
    filename=f'math-plot-{n}.webp';im.save(F/filename,quality=95)
    f=Path(f'bit414-chapter-{n}.html');s=f.read_text();s=s.replace('</figure>',f'</figure><figure class="mathplot"><img loading="lazy" src="assets/{filename}" alt="{escape(caption)}"><figcaption>{escape(caption)}</figcaption></figure>',1);f.write_text(s)
plot(1,(0,4),(0,6),[('',lambda x:x+2,0,4,G)],['y = x + 2','Excluded: x = 2','Open point (2, 4)'],'The height approaches 4 from either side of x = 2. The empty circle records a missing function value.',hole=(2,4))
plot(2,(0,4),(-2,8),[('',lambda x:x*x,0,4,G),('',lambda x:4*x-4,0,4,P)],['Green: y = x²','Rust: y = 4x − 4','Contact at (2, 4)','Tangent slope: 4'],'The tangent at (2,4) matches the parabola’s slope. Farther from 2 the straight-line prediction separates from the curve.')
plot(3,(-2,2),(-3,3),[('',lambda x:x**3-3*x,-2,2,G)],['y = x³ − 3x','Peak: (−1, 2)','Valley: (1, −2)','Inflection: (0, 0)'],'Follow the cubic from the left: increase, decrease, then increase again. The change in concavity occurs at the origin.')
plot(4,(0,3),(-1,2),[('',lambda x:x-1,0,3,G)],['v(t) = t − 1','Below axis: −½','Above axis: +2','Net change: 1½'],'Velocity changes sign at t = 1. Displacement combines signed areas, whereas distance adds their magnitudes.',area=[(0,1,lambda x:x-1,'#e9b9a8'),(1,3,lambda x:x-1,'#afd7bb')])
plot(5,(0,2),(0,4),[('',lambda x:x*x,0,2,P),('',lambda x:2*x,0,2,G)],['Top: y = 2x','Bottom: y = x²','Intersections:','(0, 0) and (2, 4)'],'Between x = 0 and x = 2 the line is above the parabola. Each vertical slice has height 2x − x².')
plot(6,(-3,3),(-3,3),[('',lambda x,r=r,k=k:k*sqrt(max(0,r*r-x*x)),-r,r,G if r==2 else P) for r in [1,2] for k in [-1,1]],['f = x² + y²','Inner: f = 1','Outer: f = 4','At (2, 0), ∇f = (4, 0)'],'Contours for f = x² + y². Moving outward increases f; at (2,0) the gradient points along the positive x-axis.')
def sim(i,j,kind,title,controls):
 f=Path(f'bit{i}-chapter-{j}.html');s=f.read_text();d=f'<section class="demo" data-kind="{kind}"><h3>{title}</h3>{controls}<output aria-live="polite"></output></section>'
 f.write_text(s.replace('<section id="lesson">',d+'<section id="lesson">',1))
def toggles(names,vals):
 return ''.join(f'<button type="button" data-name="{n}" aria-pressed="{str(bool(v)).lower()}">{n} · {v}</button>' for n,v in zip(names,vals))
def slider(label,lo,hi,v,step=1):return f'<label>{label}<br><input type="range" min="{lo}" max="{hi}" value="{v}" step="{step}"></label>'
sim(411,2,'byte','Set the bits to build a byte',toggles([128,64,32,16,8,4,2,1],[0,1,0,0,1,0,1,1]))
sim(412,8,'pointer','Move the pointer along the array','<p>a = {12, 8, 21, 6}</p>'+slider('Index of the selected element',0,3,0))
sim(413,2,'gate','Switch the inputs of an XOR gate',toggles(['A','B'],[0,1]))
sim(414,2,'tangent','Shrink the secant interval',slider('Interval size · hundredths of a unit',1,100,50))
sim(415,4,'cost','Find the first profitable account count','<p>Fixed cost Rs 6,000 · price Rs 120 · variable cost Rs 60</p>'+slider('Number of accounts',0,200,50))
# Replace an awkward wording in the extra working without altering the source guide.
f=Path('bit414-chapter-4.html');f.write_text(f.read_text().replace('FTC gives derivative with respect to u of cos u as the accumulation’s slope: dA/du=cos u.','By the fundamental theorem, the derivative of the accumulation with respect to its upper endpoint is the integrand evaluated there: dA/du=cos u.'))
