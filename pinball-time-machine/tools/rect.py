import cv2,numpy as np
c=cv2.imread('clean.png')
S=1.8; W,Hh=1296,2196
# image rows ytop..ybot ; left/right wall lines
yt,yb=66,1612
def wl(y): return 178+(75-178)*(y-66)/(1612-66)
def wr(y): return 1108+(1212-1108)*(y-66)/(1612-66)
src=np.float32([[wl(yt),yt],[wr(yt),yt],[wr(yb),yb],[wl(yb),yb]])
# linear-row warp (no extra homography foreshortening)
ys=yt+(yb-yt)*(np.arange(Hh)+.5)/Hh
xs=(np.arange(W)+.5)/W
mx=np.float32(wl(ys)[:,None]+(wr(ys)-wl(ys))[:,None]*xs[None]); my=np.float32(np.repeat(ys[:,None],W,1))
o=cv2.remap(c,mx,my,cv2.INTER_LANCZOS4)
cv2.imwrite('pf0.png',o)
def grid(im,f):
    g=im.copy()
    for x in range(0,720,20):
        cv2.line(g,(int(x*S),0),(int(x*S),Hh),(255,255,255) if x%100==0 else (120,255,120),2 if x%100==0 else 1)
    for y in range(0,1220,20):
        cv2.line(g,(0,int(y*S)),(W,int(y*S)),(255,255,255) if y%100==0 else (120,255,120),2 if y%100==0 else 1)
    g=cv2.addWeighted(g,.4,im,.6,0)
    for x in range(0,720,100):
        for y in range(0,1220,100): cv2.putText(g,f'{x},{y}',(int(x*S)+3,int(y*S)+16),0,.5,(0,255,255),2)
    cv2.imwrite(f,g)
    for i in range(3): cv2.imwrite(f.replace('.','%d.'%i),g[i*720:i*720+760])
if __name__=='__main__': grid(o,'grid.jpg')
