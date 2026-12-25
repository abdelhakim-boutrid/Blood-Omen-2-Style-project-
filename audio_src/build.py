import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import numpy as np, soundfile as sf, subprocess, mido, json, os
from scipy import signal
R=44100; rng=np.random.default_rng(1666)
S=os.environ.get('SND','/tmp/snd'); A=S+'/x/audio/'; F='/usr/share/games/flare/mods/fantasycore/soundfx/'
OUT=f'{ROOT}/audio/'; used=set(); man={}

def load(p,mono=True):
    p=(F+p[2:]) if p.startswith('F:') else A+p; used.add(p)
    x,sr=sf.read(p+'.ogg',always_2d=True)
    if sr!=R:
        g=np.gcd(sr,R); x=signal.resample_poly(x,R//g,sr//g,axis=0)
    x=x.mean(1) if mono else (x if x.shape[1]==2 else np.repeat(x,2,1))
    return x/(np.abs(x).max()+1e-9)
def cut(x,a,b=None): return x[int(a*R):None if b is None else int(b*R)].copy()
def pitch(x,st):
    r=2**(st/12); n=int(len(x)/r)
    if r>1: x=sos(x,'low',R/2/r*0.95)
    return np.interp(np.arange(n)*r,np.arange(len(x)),x)
def sos(x,t,f,o=2): return signal.sosfilt(signal.butter(o,f,t,fs=R,output='sos'),x,axis=0)
def hp(x,f,o=2): return sos(x,'high',f,o)
def lp(x,f,o=2): return sos(x,'low',f,o)
def bp(x,a,b,o=2): return sos(x,'band',[a,b],o)
def norm(x,p=1.0): return x*p/(np.abs(x).max()+1e-9)
def fade(x,i=0.002,o=0.03):
    x=x.copy(); ni=min(int(i*R),len(x)); no=min(int(o*R),len(x))
    sh=(-1,)+(1,)*(x.ndim-1)
    if ni: x[:ni]*=(np.sin(np.linspace(0,np.pi/2,ni))**2).reshape(sh)
    if no: x[-no:]*=(np.cos(np.linspace(0,np.pi/2,no))**2).reshape(sh)
    return x
def onset(x,th=0.06,pre=0.003):
    m=np.abs(x) if x.ndim==1 else np.abs(x).max(1)
    i=np.argmax(m>m.max()*th); return x[max(0,i-int(pre*R)):]
def hot(x,dur,pre=0.008,nth=0,gap=0.15):
    """slice starting just before the nth loudest transient"""
    e=np.convolve(x**2,np.ones(441)/441,'same')
    for k in range(nth):
        i=e.argmax(); e[max(0,i-int(gap*R)):i+int(gap*R)]=0
    i=e.argmax()
    j=i
    while j>0 and e[j]>e[i]*0.04: j-=1
    s=max(0,j-int(pre*R)); return fade(x[s:s+int(dur*R)],0.003,dur*0.4)
def env(x,pts):
    t=np.arange(len(x))/R; p=np.array(pts,float)
    return x*np.interp(t,p[:,0],p[:,1])
def mix(*layers,n=None):
    """layers: (signal, gain, offset_s); each peak-normalised first"""
    L=max(int(o*R)+len(s) for s,g,o in layers); y=np.zeros(L)
    for s,g,o in layers:
        a=int(o*R); y[a:a+len(s)]+=norm(s)*g
    return y
def drive(x,d): x=norm(x); return np.tanh(x*d)/np.tanh(d)
def ir(t60,dark=3500,pre=0.012,seed=5):
    g=np.random.default_rng(seed); n=int(t60*R); t=np.arange(n)/R
    h=g.standard_normal(n)*10**(-3*t/t60)
    h=lp(h,dark)*0.7+lp(h,900)*0.6*np.linspace(0.3,1,n)
    h=np.concatenate([np.zeros(int(pre*R)),h])
    for _ in range(9):
        i=int(g.uniform(0.008,0.07)*R); h[i]+=g.uniform(-6,6)
    return h/np.sqrt((h**2).sum())
def verb(x,t60,wet,dark=3500,tail=True,seed=5):
    w=signal.fftconvolve(x,ir(t60,dark,seed=seed))
    y=np.concatenate([x,np.zeros(len(w)-len(x))])*(1-wet*0.4)+w*wet
    return y if tail else y[:len(x)]
def trimtail(x,db=-52):
    m=np.abs(x) if x.ndim==1 else np.abs(x).max(1)
    idx=np.nonzero(m>m.max()*10**(db/20))[0]; return x[:min(len(x),idx[-1]+int(0.02*R))]

def write(name,x,q=5,loop=False,group=None,db=-52):
    x=np.asarray(x,float)
    if not loop:
        x=hp(x,28); x=trimtail(x,db); x=fade(x,0.0015,min(0.06,len(x)/R*0.25))
    else:
        x=x-x.mean(0)
    x=norm(x,10**(-1.1/20)); wav=S+'/work/t.wav'; dst=OUT+name+'.ogg'
    for it in range(4):
        sf.write(wav,x,R,subtype='FLOAT')
        subprocess.run(['ffmpeg','-v','error','-y','-i',wav,'-c:a','libvorbis','-q:a',str(q),'-map_metadata','-1',dst],check=True)
        d,_=sf.read(dst); pk=20*np.log10(np.abs(d).max())
        if -1.4<=pk<=-0.8: break
        x=x*10**((-1.1-pk)/20)
    man.setdefault(group or name.rsplit('_',1)[0],[]).append(name+'.ogg')

# ---------- footsteps: heel on flagstone + leather + grit
clicks=['resource/mining/mine_stone_0%d'%i for i in (3,4,5,6,8,9)]
for i in range(6):
    body=hp(load('actor/singlesteps/fs_rock%d'%(i+1)),110)
    body=onset(body,0.18,0.012)[:int(.3*R)]
    heel=lp(hp(hot(load(clicks[i]),0.07),250),3200)
    lea=load('F:steps/step_leather%d'%(i%4+1))
    thud=lp(hot(load('attack/impact/fleshimp_1%d'%(i%3)),0.1),260)
    y=mix((fade(body,0.004,0.12),0.9,0.006),(heel,0.33,0.0),(lea,0.35,0.012),(thud,0.55,0.0))
    write('footstep_%d'%(i+1),verb(drive(y,1.6),0.55,0.10,3000))

# ---------- whooshes
for i,(n,st) in enumerate([(5,-5),(6,-7),(7,-4),(8,-6)]):
    a=hp(onset(load('attack/weapon/arrowfly_0%d'%n),0.05),160)
    a=fade(pitch(a,st)[:int(.34*R)],0.012,0.14)
    air=bp(cut(load('ambient/weather/windgust_11'),1.2+0.3*i,1.5+0.3*i),600,4500)
    air=env(air,[(0,0),(0.09,1),(0.3,0)])
    write('whoosh_light_%d'%(i+1),mix((a,1.0,0),(air,0.3,0.01)))
for i,(n,st) in enumerate([(4,-13),(6,-15),(7,-12)]):
    a=hp(onset(load('attack/weapon/arrowfly_0%d'%n),0.05),110)
    a=fade(pitch(a,st)[:int(.6*R)],0.03,0.25)
    g=pitch(cut(load('ambient/weather/windgust_11'),1.0+0.45*i,2.0+0.45*i),3)
    g=env(bp(g,120,2200),[(0,0),(0.19,1),(0.3,0.55),(0.58,0)])
    b=fade(pitch(hp(onset(load('attack/weapon/arrowfly_05'),.05),300),-8-i)[:int(.3*R)],0.02,0.15)
    write('whoosh_heavy_%d'%(i+1),drive(mix((a,0.9,0),(g,0.75,0),(b,0.3,0.09)),1.4))

# ---------- wet brutal flesh hits
meat=lambda n: load('resource/gathering/gather_meat_%02d'%n)
thudf=['attack/impact/fleshimp_10','attack/impact/fleshimp_11','attack/impact/fleshimp_12','attack/impact/fleshstab_01','attack/impact/fleshstab_02']
for i,(m,ch,st) in enumerate([(12,1,-4),(14,2,-5),(15,3,-3),(9,4,-2),(16,13,-6)]):
    thud=onset(load(thudf[i]),0.15)[:int(.3*R)]
    chop=hot(load('resource/lumbering/lumber_tree_%02d'%ch),0.22)
    wet=hp(pitch(hot(meat(m),0.34),st),180)
    wet2=pitch(hot(meat(10+i),0.3,nth=1),-7)
    sl=hp(hot(load('attack/weapon/swordhit_%d'%(14+i)),0.09),2500)
    y=mix((thud,0.9,0),(chop,0.85,0.002),(wet,0.75,0.012),(wet2,0.4,0.05),(sl,0.12,0))
    write('hit_flesh_%d'%(i+1),verb(drive(y,2.4),0.45,0.08,4000))

# ---------- bone
for i,(src,nth,st,fr) in enumerate([(2,0,-3,5),(3,1,-2,6),(4,0,-4,9)]):
    w=load('resource/lumbering/lumber_treeexpire_0%d'%src)
    c1=hp(pitch(hot(w,0.13,0.002,nth),st),200)
    c2=hp(pitch(hot(w,0.09,0.002,nth+2),st+2),350)
    cr=pitch(hot(load('resource/gathering/gather_fruit_%02d'%fr),0.3),-8)
    sn=lp(hot(load('resource/mining/mine_stone_0%d'%(4+i)),0.06),4500)
    th=lp(hot(load('attack/impact/fleshimp_1%d'%i),0.2),500)
    y=mix((c1,1.0,0),(sn,0.35,0),(c2,0.8,0.038+0.012*i),(cr,0.55,0.02),(th,0.6,0))
    write('bone_crack_%d'%(i+1),verb(drive(y,2.0),0.4,0.07,5000))

# ---------- gore
for i,(a,b,st) in enumerate([('meatexpire_02','meat_12',-6),('meatexpire_03','meat_15',-7),('meatexpire_04','meat_14',-5)]):
    x=pitch(onset(load('resource/gathering/gather_'+a),0.25),st)[:int(.8*R)]
    y2=pitch(hot(load('resource/gathering/gather_'+b),0.5,nth=1),st-3)
    z=onset(load('F:enemies/zombie_critdie'),0.1)[:int(.6*R)]
    drip=hp(pitch(load('F:powers/potion'),-4-i*2),120)
    th=lp(hot(load('attack/impact/fleshimp_1%d'%i),0.25),700)
    y=mix((fade(x,0.004,0.3),0.9,0),(y2,0.8,0.03),(fade(z,0.003,0.2),0.45,0.0),(th,0.8,0),(drip,0.3,0.2))
    write('gore_splat_%d'%(i+1),verb(drive(y,2.0),0.6,0.1,3500))

# ---------- sword: draw, drag
ring=cut(load('attack/weapon/swordhit_17b'),0.07,0.9)
stone=load('F:environment/stone_open')
def metallic(x,h,amt):
    w=signal.fftconvolve(x,fade(h,0.001,0.2))[:len(x)+int(.3*R)]
    return mix((x,1-amt,0),(w,amt,0))
s=hp(cut(stone,0.5,1.05),1400)
s=pitch(s,4); s=env(s,[(0,0.15),(0.1,0.5),(0.36,1),(0.45,0)])
rv=fade(cut(load('attack/weapon/swordhit_13'),0.06,0.5)[::-1],0.1,0.01)
sh=fade(hp(cut(load('attack/weapon/swordhit_15b'),0.04,0.6),900),0.004,0.2)
write('sword_scrape_1',verb(mix((metallic(s,ring,0.55),1.0,0),(rv,0.18,0.0),(sh,0.3,0.4)),0.7,0.12,6000))
g=pitch(cut(stone,0.35,1.75),-4)
g2=hp(pitch(cut(stone,0.4,2.25),2),1800); g=hp(g,220); m_=min(len(g),len(g2)); g=g[:m_]+0.6*g2[:m_]
g*=1+0.35*np.sin(2*np.pi*np.cumsum(np.interp(np.arange(len(g)),np.linspace(0,len(g),12),rng.uniform(4,11,12)))/R)
g=env(g,[(0,0.2),(0.04,1),(0.35,0.7),(0.6,1),(1.2,0.5),(1.45,0)])
write('sword_scrape_2',verb(drive(metallic(g,ring,0.45),1.5),0.8,0.14,5000))

# ---------- bite
for i in range(2):
    cr=pitch(hot(load('resource/gathering/gather_fruit_%02d'%(5+4*i)),0.22),-6-i)
    wet=pitch(hot(meat(10+i*3),0.45),-5)
    st_=onset(load('attack/impact/fleshstab_0%d'%(1+i)),0.15)[:int(.35*R)]
    hiss=env(bp(cut(load('F:enemies/zombie_hit'),0.0,0.3),500,3000),[(0,0),(0.02,1),(0.25,0)])
    suck=env(pitch(load('F:powers/potion'),-8)[:int(.5*R)],[(0,0),(0.1,1),(0.45,0)])
    y=mix((hiss,0.3,0),(cr,1.0,0.045),(st_,0.8,0.05),(wet,0.6,0.075),(suck,0.5,0.22))
    write('bite_%d'%(i+1),verb(drive(y,1.8),0.4,0.07))

# ---------- heartbeat
hb=load('F:heartbeat')
beat=fade(cut(hb,0.0,0.75),0.002,0.2)
beat=lp(drive(beat,3.0),700)*0.55+beat
for t_,g_ in ((0.0,0.45),(0.295,0.65)):   # recorded body thump so it reads on small speakers
    k_=fade(bp(hot(load('attack/impact/fleshimp_11'),0.16),70,420),0.003,0.1); k_=norm(k_,g_*np.abs(beat).max()); i_=int(t_*R); beat[i_:i_+len(k_)]+=k_
write('heartbeat_1',beat,group='heartbeat')

# ---------- feed loop (3.0 s, events wrap around => seamless)
N=3*R; y=np.zeros(N)
def put(s,g,t):
    s=norm(s)*g; i=(int(t*R)+np.arange(len(s)))%N; np.add.at(y,i,s)
pot=load('F:powers/potion'); ipot=load('F:inventory/inventory_potion')
voc=load('actor/human/death/male_death_07')
for k,(t,st) in enumerate([(0.20,-7),(1.12,-9),(2.17,-6)]):
    gl=lp(pitch(pot[:int(.42*R)],st),2600)
    put(fade(gl,0.006,0.15),0.85,t)
    gl2=lp(pitch(ipot,st-1),1800); put(fade(gl2,0.006,0.15),0.4,t+0.11)
    thr=lp(pitch(hot(voc,0.2),-7),420); put(fade(thr,0.03,0.1),0.28,t+0.05)
    sk=bp(pitch(hot(meat(11+k),0.6,nth=1),-6),250,3500)
    put(env(sk,[(0,0),(0.35,1),(0.48,0.6),(0.62,0)]),0.33,t-0.42)
for k in range(3): put(beat,0.75,0.02+k*1.0)
bed=lp(cut(meat(6),0.3,1.9),1500)
for k in range(3): put(fade(bed,0.4,0.4),0.1,k*1.0+0.5)
for k,(t) in enumerate([0.72,1.75,2.7]):
    br=env(bp(cut(load('F:enemies/zombie_hit'),0.02,0.4),300,1600),[(0,0),(0.15,1),(0.36,0)]); put(br,0.09,t)
y=np.tanh(y*1.3)
y=hp(np.tile(y,3),30)[N:2*N]
write('feed_loop',y,loop=True,group='feed_loop')

# ---------- victims
V='actor/human/death/'
def voice(n,a,b,st,t60=1.1,wet=0.16,f=0.12):
    x=pitch(cut(load(V+n),a,b),st); x=onset(hp(x,110),0.07,0.004)
    return verb(fade(x,0.004,f),t60,wet,4500)
for i,(n,a,b,st) in enumerate([('female_death_02',0,None,0.5),('male_death_51',0.25,1.9,0.5),
                               ('female_death_05',0.08,1.4,1.5),('male_death_58',0.4,1.75,1.0)]):
    write('victim_scream_%d'%(i+1),drive(voice(n,a,b,st),1.3))
for i,(n,a,b,st) in enumerate([('female_death_09',0.02,0.25,1.0),('male_death_07',0.2,0.68,0.5),('female_death_11',0.17,0.5,2.0)]):
    x=pitch(cut(load(V+n),a,b),st); x=onset(hp(x,180),0.1)
    br=env(bp(cut(load('F:enemies/zombie_hit'),0.0,0.3),1200,6000),[(0,0),(0.05,1),(0.22,0)])
    write('victim_gasp_%d'%(i+1),verb(mix((fade(x,0.008,0.1),1.0,0),(br,0.12,0)),0.5,0.1))
for i,(n,a,b,st,fall) in enumerate([('male_death_41',0.25,2.0,-1,1.15),('female_death_04',0.1,1.1,0,0.95),
                                    ('male_death_23',0.3,1.65,-1.5,1.2),('male_death_46',0.4,1.9,-0.5,1.25)]):
    x=onset(hp(pitch(cut(load(V+n),a,b),st),90),0.07)
    x=fade(x,0.004,0.5)
    gur=lp(pitch(load('F:powers/potion'),-9+i),1500)
    th=lp(pitch(onset(load('attack/impact/fleshimp_1%d'%(i%3)),.1),-6),900)
    wd=lp(hot(load('resource/lumbering/lumber_tree_%02d'%(18+i)),0.3),600)
    sc=lp(onset(load('actor/singlesteps/fs_rock%d'%(3+i)),0.15),2500)
    y=mix((x,0.85,0),(fade(gur,0.01,0.3),0.25,0.45),(th,0.7,fall),(wd,0.55,fall+0.01),(th,0.3,fall+0.17),(fade(sc,0.01,.2),0.2,fall+0.05))
    write('death_%d'%(i+1),verb(y,0.9,0.14))

# ---------- blood magic
def rise(x,a,b):
    r=np.linspace(a,b,int(len(x)/((a+b)/2))); pos=np.cumsum(r); pos=pos[pos<len(x)-1]
    return np.interp(pos,np.arange(len(x)),x)
L=1.6
cw=rise(cut(load('F:environment/cave_wind_loop'),5,11),0.8,3.0)[:int(L*R)]
cw=env(hp(cw,90),[(0,0.05),(1.0,0.45),(1.5,1),(1.6,0)])
rvm=fade(pitch(onset(load('resource/gathering/gather_meatexpire_03'),.2),-7)[::-1],0.3,0.01)[-int(L*R):]
rvq=fade(lp(load('F:powers/burn'),2500)[:int(.8*R)][::-1],0.1,0.012)
moan=fade(pitch(load('F:enemies/zombie_ment')[:int(1.6*R)],-6)[::-1],0.5,0.02)[-int(L*R):]
pul=np.zeros(int(L*R))
for t,g in [(0.02,0.4),(0.5,0.55),(0.88,0.7),(1.18,0.85),(1.4,1.0)]:
    s=beat[:int(.18*R)]*g; i=int(t*R); pul[i:i+len(s)]+=fade(s,0.002,0.05)[:len(pul)-i]
y=mix((cw,0.7,0),(rvm,0.7,L-len(rvm)/R),(rvq,0.65,L-len(rvq)/R),(moan,0.35,L-len(moan)/R),(pul,0.7,0))
write('magic_charge_1',verb(drive(y,1.5),0.8,0.15,3000),group='magic_charge')
for i,(st,mt) in enumerate([(-5,'meatexpire_02'),(-7,'meatexpire_03')]):
    q=onset(load('F:powers/quake'),.1)
    boom=pitch(onset(load('F:powers/burn'),.08),-6-i)
    thu=fade(lp(onset(load('F:powers/thunder'),.1),1800)[:int(1.6*R)],0.003,0.8)
    w1=pitch(onset(load('resource/gathering/gather_'+mt),.25),-10-i)[:int(1.1*R)]
    w2=pitch(hot(meat(12+i*3),0.45),-6)
    sub=lp(pitch(hot(load('resource/lumbering/lumber_tree_03'),0.5),-12),300)
    ch=pitch(hot(load('resource/lumbering/lumber_tree_0%d'%(1+i)),0.2),-4)
    y=mix((q,0.8,0),(boom,0.7,0),(thu,0.5,0.01),(fade(w1,0.004,0.5),0.8,0.015),(w2,0.6,0),(sub,0.9,0),(ch,0.5,0))
    write('magic_blast_%d'%(i+1),verb(drive(y,2.6),1.6,0.18,2500)[:int(2.4*R)])

# ---------- shadow step
for i,(st,a) in enumerate([(-4,7),(-6,8)]):
    tp=pitch(onset(load('F:powers/teleport'),.12),st+3)[:int(.55*R)]
    tp=fade(tp,0.01,0.12)
    air=fade(pitch(hp(onset(load('attack/weapon/arrowfly_0%d'%a),.05),150),-11-i)[:int(.45*R)],0.008,0.25)
    cloth=hp(load('F:inventory/inventory_cloth'),250)
    low=env(lp(pitch(cut(load('F:environment/cave_wind_loop'),8+i*3,9.5+i*3),7),900),[(0,0),(0.06,1),(0.55,0)])
    write('dash_%d'%(i+1),verb(mix((air,1.0,0),(fade(cloth,0.003,0.1),0.35,0),(tp,0.45,0.02),(low,0.45,0)),0.7,0.16,2500))

# ---------- ui
t=hp(hot(load('resource/mining/mine_stone_05'),0.05),500)
w=hot(load('attack/impact/arrow_wood_01'),0.06) if os.path.exists(A+'attack/impact/arrow_wood_01.ogg') else t
write('ui_tick_1',fade(mix((lp(t,5000),0.5,0),(w,1.0,0))[:int(.07*R)],0.001,0.035),group='ui_tick')

# ---------- church bell: modal bronze resonator struck by recorded impacts
def bell(f0=138.0,dur=10.0):
    t=np.arange(int(dur*R))/R; h=np.zeros_like(t); g=np.random.default_rng(12)
    P=[(0.5,.45,15,.22),(1.0,.55,9,.45),(1.19,.8,8,.6),(1.506,.3,5.5,.7),(2.0,1.0,6.5,.9),(2.514,.6,3.8,1.3),
       (2.662,.3,3.4,1.1),(3.011,.8,3.0,1.6),(4.166,.6,2.0,2.2),(5.433,.45,1.4,2.8),(6.796,.22,1.0,3.5),(8.215,.16,.7,4),(9.7,.1,.5,5)]
    for r,a,t60,split in P:
        for d,aa in ((-split/2,1.0),(split/2,0.7)):
            h+=a*aa*np.sin(2*np.pi*(f0*r+d)*t+g.uniform(0,6.28))*10**(-3*t/(t60*1.9))
    ex=mix((lp(hot(load('resource/lumbering/lumber_tree_03'),0.05),2500),1.0,0),(hot(load('resource/mining/mine_stone_04'),0.02),0.25,0))
    y=signal.fftconvolve(h,ex)[:len(h)]
    clang=hot(load('attack/weapon/swordhit_17b'),0.5)
    y=mix((y,1.0,0),(lp(hp(clang,500),6000),0.07,0),(lp(hot(load('attack/impact/fleshimp_10'),0.2),300),0.2,0))
    return y
B=bell(dur=11.0)
bv=verb(drive(B,2.0),4.0,0.25,3500)[:int(10*R)]
write('bell_toll_1',fade(bv,0.001,3.0),q=5,group='bell_toll',db=-75)

# ---------- ambience 48 s stereo, circular
N=48*R; amb=np.zeros((N,2))
def declick(x):
    m=np.abs(x).max(1); e=np.sqrt(np.convolve(m**2,np.ones(R)/R,'same'))+1e-6
    bad=np.convolve((m>e*4.5).astype(float),np.ones(2000),'same')>0
    gain=np.convolve(np.where(bad,0.2,1.0),np.ones(1000)/1000,'same'); return x*gain[:,None]
def looped(x,n,xf):
    xf=int(xf*R); y=x[:n+xf].copy(); th=np.linspace(0,np.pi/2,xf)[:,None]
    y[:xf]=y[:xf]*np.sin(th)+y[n:n+xf]*np.cos(th); return y[:n]
wl=declick(load('F:environment/wind_loop',False))
if len(wl)<N+int(1.5*R): wl=np.concatenate([wl,wl])
amb+=norm(looped(hp(wl,45),N,1.5),0.30)
cv=declick(load('F:environment/cave_wind_loop',False)); cv=np.concatenate([cv[R:-R]]*6)
amb+=norm(looped(hp(lp(cv,900),60),N,4),0.07)
def place(s,g,t,pan):
    l,r=np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)
    s=norm(s)*g; i=(int(t*R)+np.arange(len(s)))%N
    np.add.at(amb[:,0],i,s*l); np.add.at(amb[:,1],i,s*r)
def far(x,cutf,t60=3.5,wet=0.9,seed=5): return fade(verb(x,t60,wet,cutf,seed=seed),0.01,0.8)
gust=load('ambient/weather/windgust_11')
for t,p,st in [(4,-0.6,-3),(19,0.5,-5),(33,0.0,-2),(45.5,-0.3,-4)]:
    place(fade(pitch(gust,st),0.5,1.0),0.20,t,p)
place(far(lp(B[:int(7*R)],1100),1500,4,1.0),0.19,8.0,0.35)
dog=load('voice/global/civ_dog_bark')[:int(.6*R)]
dg=np.concatenate([dog,np.zeros(int(.25*R)),pitch(dog,-1)*0.8])
place(far(lp(hp(dg,300),1600),2000),0.13,16.5,-0.7)
rav=cut(load('F:environment/raven_loop'),0.45,2.1)
place(far(hp(fade(pitch(rav,-2),0.05,0.2),350),3500,2.0,0.5),0.11,26.0,0.65)
place(far(hp(fade(pitch(cut(load('F:environment/raven_loop'),2.6,3.3),-3),0.03,0.15),350),2500,2.5,0.7),0.075,29.2,0.4)
gate=load('actor/gate/stonegate_close_21')
place(far(lp(fade(gate,0.3,0.5),900),900,3,0.8),0.16,35.0,-0.45)
thd=load('ambient/weather/thunder_11')
place(fade(lp(thd[:int(9*R)],380),1.0,3.0),0.12,40.0,0.2)
sc=lp(hp(pitch(load(V+'female_death_04')[:int(1.1*R)],-1),350),1800)
place(far(sc,1500,4.5,1.6),0.065,22.5,0.8)
owl=cut(load('F:environment/forest_owl_loop'),3.7,4.9)
place(far(hp(fade(owl,0.05,0.2),200),1500,3,0.6),0.08,44.0,-0.8)
amb=hp(np.tile(amb,(3,1)),35)[N:2*N]
write('ambience_loop',amb,q=4,loop=True,group='ambience_loop')

# ---------- score
BPM=60*64/76.8; BAR=4*60/BPM; NB=16; N=int(round(NB*BAR*R)); TPB=480
def render(prog,notes,name,cc=True):
    """notes: (start_beat,len_beats,midi,vel)"""
    ev=[]; hr=np.random.default_rng(abs(sum(map(ord,name))))
    sec=60/BPM
    for b,l,n,v in notes:
        t=max(0,b*sec+hr.normal(0,0.022)); e=(b+l)*sec+hr.normal(0,0.04)
        vv=int(np.clip(v+hr.integers(-7,8),1,127))
        ev.append((t,1,mido.Message('note_on',note=n,velocity=vv)))
        ev.append((max(t+0.05,e),0,mido.Message('note_off',note=n,velocity=0)))
        if cc:
            d=max(t+0.05,e)-t
            for k in range(13):
                u=k/12; ev.append((t+u*d*0.97,0.5,mido.Message('control_change',control=11,value=int(72+50*np.sin(np.pi*u)**0.8+hr.integers(-3,4)))))
    ev.sort(key=lambda a:(a[0],a[1]))
    mf=mido.MidiFile(ticks_per_beat=TPB); tr=mido.MidiTrack(); mf.tracks.append(tr)
    tr.append(mido.MetaMessage('set_tempo',tempo=mido.bpm2tempo(60)))
    tr.append(mido.Message('program_change',program=prog,time=0)); last=0
    for t,_,m in ev:
        tk=int(t*TPB); tr.append(m.copy(time=tk-last)); last=tk
    tr.append(mido.MetaMessage('end_of_track',time=TPB*5))
    mp=S+'/work/%s.mid'%name; wp=S+'/work/%s.wav'%name; mf.save(mp)
    subprocess.run(['fluidsynth','-ni','-q','-R','0','-C','0','-g','0.5','-r',str(R),'-F',wp,'/usr/share/sounds/sf2/FluidR3_GM.sf2',mp],check=True)
    x,_=sf.read(wp,always_2d=True); return x
# 8 chords x 2 bars: Dm  Bb/D  Gm/D  A/C#  Dm  Eb  Gm6  A
chords=[(38,[50,57,62,65]),(38,[50,58,62,65]),(38,[50,55,62,67]),(37,[49,57,61,64]),
        (38,[50,57,65,69]),(39,[51,58,63,67]),(31,[50,55,58,64]),(33,[49,57,61,64])]
bass=[];pad=[];choir=[]
for i,(r,c) in enumerate(chords):
    b=i*8
    bass+=[(b,8.3,r,66),(b+0.02,8.3,r-12 if r-12>=28 else r+12,42)]
    for n in c[:3]: pad.append((b+0.05,8.4,n,48 if i<4 else 56))
    if i>=2: choir+=[(b+0.3,7.9,c[1],40+4*(i>=4)),(b+0.6,7.6,c[3],36+4*(i>=4))]
mel=[(8,3,57,60),(11,1,58,54),(12,4,57,56),(16,3,55,60),(19,1,57,52),(20,3,58,62),(23,1,57,52),(24,6,52,58),
     (32,2,62,66),(34,2,65,66),(36,4,64,62),(40,3,63,70),(43,1,62,58),(44,4,58,60),(48,3,62,66),(51,1,58,55),(52,4,55,58),(56,4,57,64),(60,3.6,49,52)]
timp=[]
for b in (0,16,32,40,48): timp+=[(b,3,38 if b!=40 else 39,58)]
timp+=[(b,0.6,45,34) for b in (32.75,48.75)]
timp+=[(62+k*0.125,0.2,45,int(18+k*2.6)) for k in range(16)]
bells=[(0,6,50,52),(24,6,57,30),(32,6,50,60),(46,4,62,26)]
stems=[(render(43,bass,'bass'),0.85,0.15,1800),(render(49,pad,'pad'),0.55,-0.25,2600),(render(48,[(b+0.04,l,n,v-12) for b,l,n,v in pad],'pad2'),0.25,0.35,2200),
       (render(42,mel,'cello'),0.75,-0.1,4200),(render(52,choir,'choir'),0.5,0.2,3000),(render(47,timp,'timp',False),0.8,0.05,1500),(render(14,bells,'bells',False),0.2,0.45,2200)]
L=N+8*R; dry=np.zeros((L,2))
for x,g,p,f in stems:
    x=lp(x,f)
    rms=np.sqrt((x[np.abs(x).max(1)>np.abs(x).max()*0.02]**2).mean())
    x=x*(0.08*g/rms)
    x=x*np.array([min(1,1-p),min(1,1+p)]); n=min(L,len(x)); dry[:n]+=x[:n]
wet=np.zeros_like(dry)
for c in range(2): wet[:,c]=signal.fftconvolve(dry[:,c],ir(4.2,2800,0.03,seed=21+c))[:L]
full=dry*0.75+wet*0.55
mus=full[:N].copy(); mus[:L-N]+=full[N:]      # fold release/reverb tail onto the start
air=looped(lp(cv,600),N,4); mus+=air*(0.012/np.sqrt((air**2).mean()))
mus=hp(np.tile(mus,(3,1)),30)[N:2*N]
mus=np.tanh(norm(mus)*1.2)
write('music_loop',mus,q=4,loop=True,group='music_loop')

json.dump(man,open(OUT+'manifest.json','w'),indent=1)
open(S+'/work/used.txt','w').write('\n'.join(sorted(used)))
