import cv2,numpy as np,math,json
S=1.8
o=cv2.imread('pf0.png'); H,W=o.shape[:2]
u=lambda *p:[int(round(v*S)) for v in p]
def poly(pts,f=0):
    m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[np.int32([[x*S,y*S] for x,y in pts])],255)
    return cv2.GaussianBlur(m,(0,0),f) if f else m
def ell(x,y,rx,ry,a=0,f=0):
    m=np.zeros((H,W),np.uint8); cv2.ellipse(m,tuple(u(x,y)),tuple(u(rx,ry)),a,0,360,255,-1)
    return cv2.GaussianBlur(m,(0,0),f) if f else m
def patch(mask,dx,dy,flip=False,src=None):
    global o
    s=o if src is None else src
    M=np.float32([[1,0,-dx*S],[0,1,-dy*S]])
    sh=cv2.warpAffine(s,M,(W,H),borderMode=cv2.BORDER_REFLECT)
    k=mask[...,None]/255.
    o=(o*(1-k)+sh*k).astype(np.uint8)
# --- balls: horn ball (153,582) and right-ramp ball (570,428)
o=cv2.inpaint(o,ell(154,582,17,18),6,cv2.INPAINT_TELEA)
patch(ell(570,427,19,21,0,3),-34,22)
# --- painted flippers
fl=poly([(208,1052),(224,1050),(300,1112),(302,1128),(290,1130),(214,1084)])
fr=poly([(466,1052),(450,1050),(372,1112),(368,1128),(384,1130),(462,1084)])
m=cv2.dilate(fl|fr,np.ones((9,9),np.uint8))
o=cv2.inpaint(o,m,5,cv2.INPAINT_TELEA)
# wood grain back over the smear
rng=np.random.default_rng(3); grain=cv2.GaussianBlur(rng.normal(0,1,(H,W)).astype(np.float32),(0,0),sigmaX=9,sigmaY=.8); grain/=grain.std()
k=cv2.GaussianBlur(m,(0,0),3)[...,None]/255.
o=np.clip(o*(1+k*grain[...,None]*.10)*(1-.18*k),0,255).astype(np.uint8)
cv2.imwrite('pf1.png',o)
cv2.imwrite('z1.jpg',cv2.resize(o[int(720*S):int(1220*S),int(20*S):int(700*S)],None,fx=1.1,fy=1.1))
cv2.imwrite('z2.jpg',o[int(380*S):int(780*S),int(0*S):int(700*S)])

# ================= stage 2: flipper background, lettering, lamps =================
from PIL import Image,ImageDraw,ImageFont
src0=cv2.imread('pf0.png')
for mk,dx,dy in((fl,16,-46),(fr,-16,-46)):
    mm=cv2.GaussianBlur(cv2.dilate(mk,np.ones((7,7),np.uint8)),(0,0),2.5)
    patch(mm,dx,dy,src=o)
    sh=cv2.GaussianBlur(mk,(0,0),7)[...,None]/255.
    o=(o*(1-.42*sh)).astype(np.uint8)
# half name-plate at the bottom edge: cover with plain apron brass
patch(poly([(225,1202),(445,1202),(445,1222),(225,1222)],2),0,-26)
# muzzle of the horn: dark, clean
h=ell(152,585,15,13,0,5)[...,None]/255.; o=(o*(1-.55*h)).astype(np.uint8)

def text(img,x,y,s,size,ang=0,col=(38,20,8),font='cinzel.ttf',maxw=None):
    f=ImageFont.truetype(font,int(size*S)); b=f.getbbox(s); w,hh=b[2]-b[0],b[3]-b[1]
    t=Image.new('L',(w+20,hh+20),0); ImageDraw.Draw(t).text((10-b[0],10-b[1]),s,255,font=f)
    if maxw and w>maxw*S: t=t.resize((int((w+20)*maxw*S/w),hh+20),3)
    t=t.rotate(ang,expand=True,resample=3); a=np.array(t).astype(np.float32)[...,None]/255.
    X,Y=int(x*S-t.width/2),int(y*S-t.height/2)
    img[Y:Y+t.height,X:X+t.width]=(img[Y:Y+t.height,X:X+t.width]*(1-a)+np.float32(col[::-1])*a).astype(np.uint8)
def face(img,mask,col=(255,232,180)):
    ys,xs=np.nonzero(mask); cy,cx=ys.mean(),xs.mean(); r=max(np.ptp(ys),np.ptp(xs))/2
    yy,xx=np.mgrid[0:H,0:W]; d=np.clip(np.hypot(yy-cy,xx-cx)/r,0,1)[...,None]
    f=np.float32(col[::-1])*(1-.28*d**2); k=cv2.GaussianBlur(mask,(0,0),1.2)[...,None]/255.
    img[:]=(img*(1-k)+f*k).astype(np.uint8)
def rot(x,y,hw,hh,deg,taper=1):
    a=math.radians(deg); c,s=math.cos(a),math.sin(a)
    return [(x+px*c-py*s,y+px*s+py*c) for px,py in((-hw*taper,-hh),(hw*taper,-hh),(hw,hh),(-hw,hh))]
lamps=[]   # name,x,y,mask
def add(n,x,y,m): lamps.append((n,x,y,m))
for i in range(12):
    a=math.radians(30*(i or 12)); x,y=337.3+93.5*math.sin(a),849.5-99.6*math.cos(a)
    add('h%d'%i,x,y,poly(rot(x,y,13.2,17,30*i,1.12)))
for n,x,s in(('laneT',337,'T'),('laneI',392,'I'),('laneE',447,'ME')):
    m=ell(x,202,14,13); face(o,m); text(o,x,202,s,17 if len(s)==1 else 13); add(n,x,202,m)
for n,x,y,r in(('outL',68,855,17),('inL',121,843,17),('inR',556,840,17),('outR',604,854,17)): add(n,x,y,ell(x,y,r,r))
for n,x,y,s in(('gear',518,669,'GEAR'),('steam',525,701,'STEAM'),('coil',535.5,737.5,'COIL')):
    m=poly(rot(x,y,21,9.5,-9)); face(o,m); text(o,x,y,s,12.5,9,maxw=36); add(n,x,y,m)
for n,x,y,a in(('boiler1',171.7,497,-19),('boiler2',195.5,545,-21),('portal1',239,492,-14),('portal2',255.5,543,-13),('loop1',283,405,-9),
    ('tower1',509.5,547,21),('tower2',485.5,597,23),('orbit1',590.5,515,25),('orbit2',562,569,27),('orbit3',538,618,28)):
    add(n,x,y,poly(rot(x,y,12.5,20.5,a,.36)))
for n,x,y,r,s in(('lock1',290.5,444,11,'1'),('lock2',296,469,11,'2'),('lock3',304,495.5,11,'3'),('lockLit',214,585.5,15,'LOCK'),('super',461.6,511,15,'SUPER')):
    m=ell(x,y,r,r); face(o,m,(200,255,225) if n[:4]=='lock' else (255,214,120)); text(o,x,y,s,13 if len(s)==1 else 8.5,maxw=24); add(n,x,y,m)
# clean "TIME MULTIPLIER" on the clock ring
ring=np.zeros((H,W),np.uint8); cv2.ellipse(ring,tuple(u(337.3,847)),tuple(u(127.5,137)),0,64,116,255,int(11*S)); 
col=cv2.blur(o,(41,41)); k=cv2.GaussianBlur(ring,(0,0),2.5)[...,None]/255.
o=(o*(1-k)+np.float32([62,112,150])*k*(.9+.05*grain[...,None])).clip(0,255).astype(np.uint8)
T='TIME MULTIPLIER'
for i,ch in enumerate(T):
    a=math.radians((i-(len(T)-1)/2)*-3.35)
    if ch!=' ': text(o,337.3+127*math.sin(-a) ,847+136.5*math.cos(a),ch,8.6,-math.degrees(a)*-1*-1)
lit=o.copy()
TILE=116; COLS=10; rows=-(-len(lamps)//COLS); atlas=np.zeros((rows*TILE,COLS*TILE,4),np.uint8); meta=[]
for i,(nme,x,y,m) in enumerate(lamps):
    ys,xs=np.nonzero(m); mean=lit[ys,xs].mean(); g=max(1.,178/mean)
    L=np.clip(lit.astype(np.float32)*g+np.float32([0,8,18]),0,255)
    soft=cv2.GaussianBlur(m,(0,0),1.3)
    cx,cy=int(x*S),int(y*S); h2=TILE//2
    p=np.zeros((TILE,TILE,4),np.uint8); Y0,X0=cy-h2,cx-h2
    p[...,:3]=L[Y0:Y0+TILE,X0:X0+TILE]; p[...,3]=soft[Y0:Y0+TILE,X0:X0+TILE]
    atlas[i//COLS*TILE:(i//COLS+1)*TILE,i%COLS*TILE:(i%COLS+1)*TILE]=p
    kk=soft[...,None]/255.; dk=o.astype(np.float32); gray=dk.mean(2,keepdims=True); t=(95/mean if mean>95 else .8)
    o=(o*(1-kk)+(dk*.7+gray*.3)*t*kk*.9).clip(0,255).astype(np.uint8)
    meta.append([nme,round(cx/S,1),round(cy/S,1)])
Image.fromarray(cv2.cvtColor(atlas,cv2.COLOR_BGRA2RGBA)).save('lamps.webp',quality=86,method=6)
json.dump({'tile':TILE/S,'cols':COLS,'lamps':meta},open('lamps.json','w'))
o=cv2.convertScaleAbs(o,alpha=1.0); o=cv2.addWeighted(o,1.25,cv2.GaussianBlur(o,(0,0),1.6),-.25,0)
cv2.imwrite('playfield.png',o); Image.fromarray(o[...,::-1]).save('playfield.jpg',quality=86,progressive=True,optimize=True)
cv2.imwrite('z1.jpg',cv2.resize(o[int(620*S):int(1220*S),int(20*S):int(700*S)],None,fx=1.1,fy=1.1))
bg=np.full_like(atlas[...,:3],40); a=atlas[...,3:]/255.; cv2.imwrite('z3.jpg',(bg*(1-a)+atlas[...,:3]*a))
# ================= HUD frame 704x180 =================
c=cv2.imread('clean.png'); b=cv2.resize(c[1535:1590,130:420],(704,180),interpolation=3)
nn=cv2.GaussianBlur(rng.normal(0,1,(180,704)).astype(np.float32),(0,0),sigmaX=14,sigmaY=.7); nn/=nn.std()
gr=np.linspace(1.25,.62,180)[:,None]; base=np.float32([48,96,132])[None,None]*(gr[...,None]+.05*nn[...,None])
im=Image.fromarray(base.clip(0,255).astype(np.uint8)[...,::-1]); d=ImageDraw.Draw(im)
d.rounded_rectangle((1,1,702,178),10,outline=(230,196,120),width=2); d.rounded_rectangle((4,4,699,175),9,outline=(60,36,14),width=2)
d.rounded_rectangle((26,20,678,170),9,fill=(58,36,16),outline=(214,176,98),width=4); d.rounded_rectangle((33,27,671,163),4,fill=(3,3,2),outline=(20,12,6),width=3)
def rivet(x,y,r=4):
    d.ellipse((x-r,y-r+1,x+r,y+r+1),fill=(50,30,12)); d.ellipse((x-r,y-r,x+r,y+r),fill=(168,128,66)); d.ellipse((x-r*.6,y-r*.7,x+r*.1,y),fill=(248,222,160))
for y in(14,55,125,166):
    for x in(14,690): rivet(x,y)
for x in(90,170,250,454,534,614): rivet(x,12,3)
def gear(x,y,r,t,col):
    pts=[]
    for i in range(t*4):
        a=2*math.pi*i/(t*4); rr=r if i%4 in(0,1) else r*.8; pts.append((x+rr*math.cos(a),y+rr*math.sin(a)))
    d.polygon(pts,fill=col,outline=(48,28,10)); d.ellipse((x-r*.35,y-r*.35,x+r*.35,y+r*.35),fill=(54,32,12))
gear(338,11,12,11,(188,146,76)); gear(360,13,9,9,(150,98,52)); gear(379,10,11,10,(204,164,92)); gear(14,90,15,12,(180,138,72)); gear(690,90,15,12,(180,138,72))
im.save('hud-frame.jpg',quality=90)
