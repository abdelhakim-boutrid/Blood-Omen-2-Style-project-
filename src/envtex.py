import numpy as np
from PIL import Image
from scipy import ndimage
rng=np.random.default_rng(4); S=1024
def fbm(scale,oct=5):
    r=0;a=.5
    for o in range(oct):
        n=scale*2**o; g=rng.random((n,n)).astype(np.float32)
        r=r+a*ndimage.zoom(g,S/n,order=1,mode='grid-wrap',grid_mode=True)[:S,:S]; a*=.55
    return r/r.max()
def save(name,col,h,strength):
    Image.fromarray((np.clip(col,0,1)*255).astype(np.uint8)).save(f'web/{name}_col.webp',quality=86)
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*strength; dy=(np.roll(h,1,0)-np.roll(h,-1,0))*strength
    n=np.stack([-dx,-dy,np.ones_like(h)],2); n/=np.linalg.norm(n,axis=2)[:,:,None]
    Image.fromarray(((n*.5+.5)*255).astype(np.uint8)).save(f'web/{name}_nrm.webp',quality=90)
yy,xx=np.mgrid[0:S,0:S].astype(np.float32)
def cells(pts,warp):
    d1=np.full((S,S),1e9,np.float32);d2=d1.copy();idx=np.zeros((S,S),np.int32)
    wx=xx+(warp[0]-.5)*40; wy=yy+(warp[1]-.5)*40
    for i,(px,py) in enumerate(pts):
        dx=(wx-px+S/2)%S-S/2; dy=(wy-py+S/2)%S-S/2; d=np.sqrt(dx*dx+dy*dy)
        m=d<d1; d2=np.where(m,d1,np.minimum(d2,d)); idx=np.where(m,i,idx); d1=np.where(m,d,d1)
    return d1,d2,idx
# cobbles
N=11; pts=[((i+.5+(j%2)*.5+rng.uniform(-.25,.25))*S/N,(j+.5+rng.uniform(-.25,.25))*S/N) for j in range(N) for i in range(N)]
d1,d2,idx=cells(pts,(fbm(8),fbm(8)))
edge=np.clip((d2-d1-4)/22,0,1); dome=edge**.45
tone=rng.uniform(.55,1.25,len(pts))[idx]; hue=rng.uniform(-1,1,len(pts))[idx]
a=fbm(6);b=fbm(64,3)
col=np.stack([.17+.015*hue,.16*np.ones_like(hue),.17-.012*hue],2)*(tone*(.6+.8*a)*(.7+.6*b))[...,None]
moss=np.clip((fbm(5)-.55)*5,0,1)*(1-edge*.8)
gap=np.array((.045,.035,.03))
col=col*dome[...,None]+gap*(1-dome[...,None])
col=col+moss[...,None]*(np.array((.07,.09,.04))-col)*.8
col*=1+np.clip((edge-.0)*(1-edge)*2,0,1)[...,None]*.25
save('cobble',col,dome*7+b*1.6+a*2,.55)
# ashlar
rows=8; rh=S/rows; h=np.zeros((S,S),np.float32); tone=np.zeros((S,S),np.float32)
w=fbm(10); w2=fbm(10)
X=xx+(w-.5)*14; Y=yy+(w2-.5)*12
r=np.floor(Y/rh).astype(int)%rows
for k in range(rows):
    cuts=[0]
    while cuts[-1]<S-260: cuts.append(cuts[-1]+rng.uniform(150,300))
    cuts.append(S); off=rng.uniform(0,S)
    m=r==k; x=(X+off)%S
    for c0,c1 in zip(cuts,cuts[1:]):
        mm=m&(x>=c0)&(x<c1); tone[mm]=rng.uniform(.6,1.2)
        ex=np.minimum(x-c0,c1-x); ey=np.minimum(Y%rh,rh-Y%rh)
        h[mm]=np.clip((np.minimum(ex,ey)[mm]-3)/12,0,1)
a=fbm(5);b=fbm(48,4)
crack=np.clip(1-np.abs(fbm(12)-.5)/.012,0,1)*(fbm(4)>.55)
col=np.array((.20,.185,.18))*(tone*(.55+.9*a)*(.72+.56*b))[...,None]*(.35+.65*h**.5)[...,None]
col*=(1-crack*.6)[...,None]
streak=ndimage.zoom(rng.random((8,128)),(S/8,S/128),order=1)[:S,:S]
col*=(1-np.clip((streak-.55)*1.6,0,.5))[...,None]
save('stone',col,h*5+b*2.5-crack*2,.6)
