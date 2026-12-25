import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
"""Load the CC0 MakeHuman base mesh, morph it into Sevran, expose joints/weights."""
import json, gzip, numpy as np, os
D=ROOT+'/vendor/mpfb2/src/mpfb/data'
def load_obj():
    V=[];VT=[];F={};g=None
    for l in open(D+'/3dobjs/base.obj'):
        p=l.split()
        if not p: continue
        if p[0]=='v': V.append([float(x) for x in p[1:4]])
        elif p[0]=='vt': VT.append([float(p[1]),float(p[2])])
        elif p[0]=='g': g=p[1]
        elif p[0]=='f':
            c=[t.split('/') for t in p[1:]]
            F.setdefault(g,[]).append(([int(t[0])-1 for t in c],[int(t[1])-1 for t in c]))
    return np.array(V),np.array(VT),F
def target(name):
    with gzip.open(f'{D}/targets/{name}.target.gz','rt') as f:
        a=[l.split() for l in f if l.strip() and l[0]!='#']
    idx=np.array([int(x[0]) for x in a],int); d=np.array([[float(x[1]),float(x[2]),float(x[3])] for x in a]).reshape(-1,3)
    return idx,d

# (target, weight)
MACRO=[('macrodetails/caucasian-male-young',1.0),
 ('macrodetails/universal-male-young-maxmuscle-averageweight',0.62),
 ('macrodetails/universal-male-young-maxmuscle-minweight',0.30),
 ('macrodetails/height/male-young-maxmuscle-averageweight-maxheight',0.30),
 ('macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions',0.8)]
def lr(cat,n,w): return [(f'{cat}/l-{n}',w),(f'{cat}/r-{n}',w)]
FACE=(lr('cheek','cheek-bones-incr',.9)+lr('cheek','cheek-volume-decr',.95)+lr('cheek','cheek-inner-decr',.7)
 +[('chin/chin-bones-incr',.7),('chin/chin-prominent-incr',.35),('chin/chin-width-incr',.2),('chin/chin-height-incr',.25),
 ('nose/nose-hump-incr',.35),('nose/nose-width1-decr',.3),('nose/nose-point-down',.2),('nose/nose-scale-vert-incr',.2),('nose/nose-volume-decr',.15),
 ('eyebrows/eyebrows-angle-down',.75),('eyebrows/eyebrows-trans-down',.45),('eyebrows/eyebrows-trans-forward',.8),
 ('mouth/mouth-angles-down',.35),('mouth/mouth-upperlip-volume-decr',.35),('mouth/mouth-scale-horiz-incr',.15),
 ('forehead/forehead-temple-decr',.4),('head/head-age-incr',.12),('head/head-fat-decr',.8),('head/head-scale-vert-incr',.1)]
 +lr('eyes','eye-push1-in',.25)+lr('eyes','eye-height2-decr',.3)+lr('eyes','eye-corner2-up',.35)+lr('eyes','eye-bag-incr',.25)
 +lr('ears','ear-shape-pointed',.8)+lr('ears','ear-scale-vert-incr',.25))
BODY=[('torso/torso-vshape-incr',.5),('torso/measure-hips-circ-decr',.8),('buttocks/buttocks-volume-decr',.8),('hip/hip-scale-horiz-decr',.45),('hip/hip-scale-depth-decr',.35),('torso/measure-waist-circ-incr',.35),('torso/torso-scale-horiz-incr',.2),('torso/torso-muscle-pectoral-incr',.35),('torso/torso-muscle-dorsi-incr',.5),
 ('stomach/stomach-tone-incr',.8),('torso/measure-shoulder-dist-incr',.45),
 ('neck/neck-scale-horiz-incr',.15),('neck/measure-neck-height-incr',.1)]+lr('hands','hand-scale-incr',.25)+lr('hands','hand-fingers-length-incr',.45)

def morphed(extra=()):
    V,VT,F=load_obj()
    for n,w in MACRO+BODY+FACE+list(extra):
        if not os.path.exists(f'{D}/targets/{n}.target.gz'): print('missing',n); continue
        i,d=target(n); V[i]+=d*w
    return V,VT,F
def to_bl(V):  # obj decimetres Y-up -> Blender metres Z-up, facing -Y
    return np.stack([V[:,0],-V[:,2],V[:,1]],1)*0.1
def vgroups():
    return json.load(open(D+'/mesh_metadata/basemesh_vertex_groups.json'))
def joint(P,name,vg):
    idx=[i for a,b in vg[name] for i in range(a,b+1)]
    return P[idx].mean(0)
def rig():
    r=json.load(open(D+'/rigs/standard/rig.game_engine.json')); r=r.get('bones',r)
    w=json.load(open(D+'/rigs/standard/weights.game_engine.json'))['weights']
    return r,w
