import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
"""Animation: retargeted CMU motion capture for locomotion, keyed + IK poses for combat and feeding.
Exports out/<who>.glb"""
import sys,json,math,bpy,numpy as np
from mathutils import Vector,Matrix,Quaternion,Euler
sys.path.insert(0,f'{ROOT}/src')
who=sys.argv[1] if len(sys.argv)>1 else 'sevran'
G=ROOT; FPS=30; TAU=math.tau
bpy.ops.wm.open_mainfile(filepath=f'{G}/out/{who}_painted.blend')
M=json.load(open(f'{G}/out/{who}_meta.json')); J={b:(Vector(v[0]),Vector(v[1])) for b,v in M['joints'].items()}
ao=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
bones=list(ao.data.bones)
order=[]
def walk(b):
    order.append(b.name)
    for c in b.children: walk(c)
for b in bones:
    if not b.parent: walk(b)
REST={b.name:b.matrix_local.copy() for b in bones}
PAR={b.name:(b.parent.name if b.parent else None) for b in bones}
def V(*a): return Vector(a)
X,Y,Z=V(1,0,0),V(0,1,0),V(0,0,1)
def R(axis,deg): return Quaternion(axis,math.radians(deg))
def frame(a,b):
    a=a.normalized(); b=(b-a*b.dot(a)).normalized(); c=a.cross(b)
    return Matrix((a,b,c)).transposed()
def rot_between(rest_dir,rest_pole,new_dir,new_pole):
    return (frame(new_dir,new_pole)@frame(rest_dir,rest_pole).inverted()).to_quaternion()

class Pose:
    """World-space delta rotation per bone (relative to rest). Unset bones ride their parent."""
    def __init__(s): s.d={}; s.off=Vector(); s.pos={}
    def delta(s,b):
        while b is not None:
            if b in s.d: return s.d[b]
            b=PAR[b]
        return Quaternion()
    def head(s,b):
        p=PAR[b]
        if p is None: return REST[b].translation.copy()
        base=s.head(p)+s.delta(p)@(REST[b].translation-REST[p].translation)
        if b=='pelvis': base+=s.off
        return base
    def matrices(s):
        out={}
        for b in order:
            q=s.delta(b); h=s.head(b)
            m=(q.to_matrix()@REST[b].to_3x3()).to_4x4(); m.translation=h; out[b]=m
        return out
def two_bone(p,upper,lower,end,target,pole):
    a=p.head(upper)
    L1=(J[lower][0]-J[upper][0]).length; L2=(J[end][0]-J[lower][0]).length
    d=target-a; D=max(abs(L1-L2)+.01,min(d.length,(L1+L2)*.999)); d.normalize()
    pl=(pole-d*pole.dot(d))
    if pl.length<1e-4: pl=d.orthogonal()
    pl.normalize()
    ca=(L1*L1+D*D-L2*L2)/(2*L1*D); ang=math.acos(max(-1,min(1,ca)))
    mid=a+d*(math.cos(ang)*L1)+pl*(math.sin(ang)*L1)
    endp=a+d*D
    return (mid-a),(endp-mid),pl
def limb_rest_pole(upper,lower,end,hint):
    d=(J[end][0]-J[upper][0]).normalized(); m=J[lower][0]-J[upper][0]
    pl=m-d*m.dot(d)
    if pl.length<.01: pl=hint-d*hint.dot(d)
    return pl.normalized()
ARM_HINT=V(0,1,0); LEG_HINT=V(0,-1,0)
def arm_ik(p,s,target,pole):
    u,l,h=f'upperarm_{s}',f'lowerarm_{s}',f'hand_{s}'
    du,dl,pl=two_bone(p,u,l,h,target,pole)
    rp=limb_rest_pole(u,l,h,ARM_HINT)
    p.d[u]=rot_between(J[l][0]-J[u][0],rp,du,pl)
    p.d[l]=rot_between(J[h][0]-J[l][0],rp,dl,pl)
def leg_ik(p,s,target,pole,footq):
    u,l,f=f'thigh_{s}',f'calf_{s}',f'foot_{s}'
    du,dl,pl=two_bone(p,u,l,f,target,pole)
    rp=limb_rest_pole(u,l,f,LEG_HINT)
    p.d[u]=rot_between(J[l][0]-J[u][0],rp,du,pl)
    p.d[l]=rot_between(J[f][0]-J[l][0],rp,dl,pl)
    p.d[f]=footq
# ---- hands
def hand_axes(s):
    hh=J[f'hand_{s}'][0]; mid=J[f'middle_01_{s}'][0]
    across=(J[f'index_01_{s}'][0]-J[f'pinky_01_{s}'][0]).normalized(); fdir=(mid-hh).normalized()
    palm=fdir.cross(across).normalized()
    if palm.z>0: palm=-palm
    return across,fdir,palm,hh.lerp(mid,.74)+palm*.023-hh
AX={s:hand_axes(s) for s in 'lr'}
BL=1.062-.045          # grip centre to blade tip
def curl(p,s,amount,spread=0.0,thumb=None):
    across,fdir,palm,_=AX[s]; hq=p.delta(f'hand_{s}')
    ax=fdir.cross(palm).normalized()          # +angle folds fingers into the palm
    for fi,fg in enumerate(('index','middle','ring','pinky','thumb')):
        q=hq.copy()
        for k in (1,2,3):
            b=f'{fg}_0{k}_{s}'
            if fg=='thumb':
                t=(thumb if thumb is not None else amount)
                axis=(J[b][1]-J[b][0]).cross(palm).normalized()
                q=R(hq@axis,t*(.35,.5,.6)[k-1])@q
            else:
                a=amount*(1+.12*fi)*(.85,1.0,.75)[k-1]
                q=R(hq@ax,a)@q
                if k==1 and spread: q=R(hq@palm,spread*(1.5-fi))@q
            p.d[b]=q.copy()

# ---------- keyed poses ----------
HIP0=J['pelvis'][0]
def solve(k):
    """k: dict of pose parameters in character space (front = -Y, character's left = +X)."""
    p=Pose()
    g=lambda n,d: k.get(n,d)
    hip=V(*g('hip',(0,0,0))); p.off=hip
    hy,hp,hr=g('hrot',(0,0,0))          # yaw (+ turns to his left), pitch (+ leans forward), roll
    qh=R(Z,hy)@R(X,hp)@R(Y,hr); p.d['pelvis']=qh
    cy,cp,cr=g('chest',(0,0,0))
    for b,w in (('spine_01',.28),('spine_02',.62),('spine_03',1.0)):
        p.d[b]=R(Z,cy*w)@R(X,cp*w)@R(Y,cr*w)@qh
    qc=p.d['spine_03']
    ly,lp,lr=g('head',(0,0,0))
    qhead=R(Z,ly)@R(X,lp)@R(Y,lr)
    p.d['neck_01']=qc.slerp(qhead,.5); p.d['head']=qhead
    for s,sx in (('l',1),('r',-1)):
        ft=V(*g(f'foot_{s}',(sx*abs(J[f'foot_{s}'][0].x),J[f'foot_{s}'][0].y,0)))
        fy,fp=g(f'fyaw_{s}',(sx*8,0))
        fq=R(Z,fy)@R(X,fp)
        ft.z+=J[f'foot_{s}'][0].z
        pole=R(Z,fy*1.0)@V(0,-1,0)
        leg_ik(p,s,ft,pole,fq)
    for s,sx in (('r',-1),('l',1)):
        across,fdir,palm,gr=AX[s]
        if f'{s}grip' in k or f'{s}sword' in k:
            sword=V(*k[f'{s}sword']).normalized(); knuck=V(*g(f'{s}knuck',(0,-1,0)))
            q=rot_between(across,fdir,sword,knuck)
            tgt=V(*k[f'{s}grip'])-q@gr
        elif s=='l' and g('two',0)>0 and 'weapon_grip' in k:
            wg,wd=k['weapon_grip'],k['weapon_dir']
            sword=wd; knuck=V(*g('lknuck',(-.3,-1,0)))
            q=rot_between(across,fdir,sword,knuck)
            tgt=wg-wd*.085-q@gr
        else:
            tgt=V(*g(f'{s}hand',(sx*.36,-.05,1.0)))
            fd=V(*g(f'{s}fdir',(sx*.1,-.25,-1))); pn=V(*g(f'{s}palm',(-sx,0,0)))
            q=rot_between(fdir,palm,fd,pn)
        # clavicle lifts when the hand goes high
        lift=max(0,min(1,(tgt.z-1.35)/.5))
        fwd=max(-1,min(1,(-tgt.y)/.5))
        p.d[f'clavicle_{s}']=R(Z,-sx*fwd*12)@R(Y,-sx*lift*22)@qc
        pole=V(*g(f'{s}pole',(sx*.8,.6,-.3)))
        # rext straightens the sword arm along its aim so strikes reach out instead of folding at the chest
        if s=='r' and g('rext',0)>0:
            sh=p.head('upperarm_r'); d=tgt-sh
            L=(J['lowerarm_r'][0]-J['upperarm_r'][0]).length+(J['hand_r'][0]-J['lowerarm_r'][0]).length
            tgt=sh+d.normalized()*(d.length+(L*.97-d.length)*g('rext',0))
        arm_ik(p,s,tgt,pole)
        # spread forearm roll between forearm and hand so the wrist does not candy-wrap
        lq=p.d[f'lowerarm_{s}']; axis=(lq@(J[f'hand_{s}'][0]-J[f'lowerarm_{s}'][0])).normalized()
        rel=q@lq.inverted(); proj=Vector((rel.x,rel.y,rel.z)).dot(axis)
        tw=Quaternion((rel.w,axis.x*proj,axis.y*proj,axis.z*proj))
        if tw.magnitude>1e-4:
            tw.normalize()
            if tw.w<0: tw.negate()
            p.d[f'lowerarm_{s}']=Quaternion().slerp(tw,.6)@lq
        p.d[f'hand_{s}']=q
        if s=='r':
            k=dict(k); k['weapon_dir']=q@across; k['weapon_grip']=p.head('hand_r')+q@gr
        curl(p,s,g(f'{s}curl',86 if s=='r' else 16),g(f'{s}spread',0 if s=='r' else 6),g(f'{s}thumb',58 if s=='r' else None))
    return p

def ease(t,kind):
    if kind=='in': return t*t*t
    if kind=='out': return 1-(1-t)**3
    if kind=='lin': return t
    if kind=='snap': return t**4
    return t*t*(3-2*t)
def lerp_key(a,b,t):
    out={}
    for n in set(a)|set(b):
        va=a.get(n,DEF.get(n)); vb=b.get(n,DEF.get(n))
        if va is None: va=vb
        if vb is None: vb=va
        if isinstance(va,(int,float)): out[n]=va+(vb-va)*t
        else: out[n]=tuple(x+(y-x)*t for x,y in zip(va,vb))
    return out
def _sample(full,t):
    j=0
    while j<len(full)-2 and full[j+1][0]<=t: j+=1
    t0,a,_=full[j]; t1,b,e=full[j+1]
    u=ease(max(0,min(1,(t-t0)/(t1-t0))),e)
    return a,b,u,lerp_key(a,b,u)
ARC=Vector((-.10,-.04,0))        # the sword hand circles this axis, a little right of the spine
def _arc(a,b,u):
    pa,pb=V(*a)-ARC,V(*b)-ARC
    aa,ab=math.atan2(pa.x,-pa.y),math.atan2(pb.x,-pb.y)
    d=(ab-aa+math.pi)%TAU-math.pi
    r=math.hypot(pa.x,pa.y)*(1-u)+math.hypot(pb.x,pb.y)*u
    g=aa+d*u
    r+=.07*math.sin(math.pi*u)*min(1,abs(d))     # the blade is flung outwards mid-swing
    return (ARC.x+math.sin(g)*r, ARC.y-math.cos(g)*r, pa.z*(1-u)+pb.z*u)
def keyed(keys,arc=False,lag=0.0):
    """keys: list of (time, params, easing-into-this-key). Missing params fall back to DEF.
    arc: swing the sword hand round the body instead of along a straight chord.
    lag: seconds by which arms and head trail the hips and chest (overlapping action)."""
    frames=[]
    full=[(t,{**DEF,**k},e) for t,k,e in keys]
    end=full[-1][0]
    for i in range(int(round(end*FPS))+1):
        t=i/FPS
        a,b,u,k=_sample(full,t)
        if lag:
            a,b,u,late=_sample(full,max(0,t-lag*math.sin(math.pi*min(1,t/end))))
            for n in ('rgrip','rsword','rknuck','rext','lhand','head'):
                if n in late: k[n]=late[n]
        if arc: k['rgrip']=_arc(a['rgrip'],b['rgrip'],u)
        for n in ('rsword','lsword'):     # swing arcs: interpolate blade direction on the sphere
            if n in a and n in b:
                va,vb=V(*a[n]).normalized(),V(*b[n]).normalized()
                q=va.rotation_difference(vb); k[n]=tuple(Quaternion().slerp(q,u)@va)
        frames.append(solve(k))
    return frames

# guard stance: left foot forward, sword low on the right
DEF=dict(rext=0.0,hip=(0,0,-.06),hrot=(-14,4,0),chest=(-4,5,0),head=(2,3,0),
 foot_l=(.19,-.23,0),fyaw_l=(12,0),foot_r=(-.21,.20,0),fyaw_r=(-48,0),
 rgrip=(-.38,-.13,1.02),rsword=(-.22,-.62,-.74),rknuck=(.2,-1,.6),rpole=(-.9,.55,-.2),
 lhand=(.43,-.20,1.02),lfdir=(.1,-.55,-.8),lpalm=(-.8,-.2,-.3),lpole=(1,.7,-.2),lcurl=26,lspread=9,rcurl=86)
def G_(**kw): return kw
def two(**kw): kw['two']=1; kw.pop('lhand',None); return kw

CLIPS={}
# ---------- idle: heavy breathing, slow weight shift ----------
def idle():
    fr=[]; N=int(4.8*FPS)
    for i in range(N+1):
        a=i/N*2*math.pi; br=math.sin(2*a); sw=math.sin(a)
        k=dict(DEF)
        k['hip']=(.014*sw,.006*math.cos(a),-.055+.006*br)
        k['chest']=(-4+1.5*sw,5-2.2*br,0); k['head']=(2+7*math.sin(a+1.2)*.6,3+1.2*br,1.5*sw)
        k['rgrip']=(-.38+.008*sw,-.13,1.02+.010*br); k['rsword']=(-.22+.02*sw,-.62,-.74+.012*br)
        k['lhand']=(.43+.012*sw,-.20+.01*br,1.02+.018*br)
        k['lcurl']=26+9*math.sin(3*a)+5*br
        fr.append(solve(k))
    return fr
CLIPS['idle']=idle()

# ---------- combat ----------
# Stroke 1: a rising-to-level cut from his right to his left. Coil, hang, whip through, overshoot, recover.
CLIPS['attack1']=keyed([(0,G_(),'io'),
 (.20,G_(rext=.45,hip=(-.05,.05,-.11),hrot=(-40,2,0),chest=(-42,-2,-6),head=(14,5,0),rgrip=(-.56,.14,1.62),rsword=(-.45,.82,.34),rknuck=(0,0,1),rpole=(-.7,.6,-.5),lhand=(.10,-.52,1.36),lcurl=10,lspread=14),'out'),
 (.29,G_(rext=.55,hip=(-.05,.06,-.12),hrot=(-44,2,0),chest=(-46,-3,-7),head=(16,5,0),rgrip=(-.58,.17,1.64),rsword=(-.35,.88,.30),rknuck=(0,0,1),rpole=(-.7,.6,-.5),lhand=(.08,-.54,1.36),lcurl=10,lspread=14),'io'),
 (.385,G_(rext=1,hip=(.01,-.17,-.17),hrot=(8,12,0),chest=(10,17,3),head=(-4,2,0),foot_l=(.20,-.46,0),rgrip=(-.30,-.76,1.42),rsword=(-.30,-.95,-.03),rknuck=(1,0,.0),rpole=(-1,.1,-.4),lhand=(.52,-.20,1.22)),'in'),
 (.47,G_(rext=1,hip=(.05,-.18,-.17),hrot=(30,12,0),chest=(44,15,8),head=(-22,4,0),foot_l=(.20,-.46,0),rgrip=(.34,-.54,1.28),rsword=(.96,-.02,-.28),rknuck=(0,1,0),rpole=(-.6,-.4,-.8),lhand=(.66,.30,1.10)),'out'),
 (.64,G_(rext=.8,hip=(.05,-.15,-.14),hrot=(32,9,0),chest=(48,11,7),head=(-24,4,0),foot_l=(.20,-.46,0),rgrip=(.36,-.34,1.16),rsword=(.62,.72,-.30),rknuck=(0,1,0),rpole=(-.6,-.4,-.8),lhand=(.60,.34,1.10)),'out'),
 (1.0,G_(),'io')],arc=True,lag=.03)
# Stroke 2: the return cut, left to right, driven by a step of the rear foot.
CLIPS['attack2']=keyed([(0,G_(rext=.8,hip=(.04,-.07,-.12),hrot=(28,8,0),chest=(42,10,6),head=(-20,4,0),rgrip=(.34,-.36,1.18),rsword=(.62,.72,-.30),rknuck=(0,1,0),rpole=(-.6,-.4,-.8),lhand=(.56,.24,1.12)),'io'),
 (.17,G_(rext=.4,hip=(.05,-.04,-.16),hrot=(38,6,0),chest=(52,6,9),head=(-26,3,0),rgrip=(.30,-.30,1.56),rsword=(.55,.72,.42),rknuck=(0,0,1),rpole=(-.7,-.3,-.7),lhand=(.40,-.16,1.16),lcurl=12),'out'),
 (.285,G_(rext=1,hip=(-.01,-.22,-.17),hrot=(-6,13,0),chest=(-6,18,-2),head=(2,2,0),foot_r=(-.22,-.16,0),fyaw_r=(-22,0),rgrip=(-.26,-.78,1.46),rsword=(.16,-.99,.0),rknuck=(-1,0,0),rpole=(-.8,.2,-.6),lhand=(.40,-.26,1.14)),'in'),
 (.38,G_(rext=1,hip=(-.07,-.22,-.16),hrot=(-42,10,0),chest=(-46,13,-9),head=(26,3,0),foot_r=(-.22,-.18,0),fyaw_r=(-22,0),rgrip=(-.74,-.14,1.40),rsword=(-.90,.42,.06),rknuck=(0,1,0),rpole=(-.3,.6,-.8),lhand=(.30,-.46,1.14)),'out'),
 (.58,G_(rext=.75,hip=(-.07,-.18,-.13),hrot=(-44,8,0),chest=(-48,10,-8),head=(26,3,0),foot_r=(-.22,-.18,0),fyaw_r=(-22,0),rgrip=(-.56,.16,1.30),rsword=(-.45,.89,.04),rknuck=(0,1,0),rpole=(-.3,.6,-.8),lhand=(.30,-.44,1.12)),'out'),
 (.95,G_(),'io')],arc=True,lag=.03)
# the execution: two hands, all the way up, and down through the neck
CLIPS['attack3']=keyed([(0,G_(),'io'),
 # gather low before rising: the body winds down so that the lift reads
 (.14,two(hip=(0,.02,-.20),hrot=(-10,8,0),chest=(-14,16,0),head=(4,-4,0),rgrip=(-.30,-.34,1.04),rsword=(-.35,-.60,-.70),rknuck=(0,-.4,.9),rpole=(-1,.1,-.4),lpole=(1,.1,-.4),lcurl=66),'io'),
 # all the way up, spine arched, weight on the rear foot, blade hanging down the back
 (.38,two(hip=(0,.09,-.03),hrot=(-6,-10,0),chest=(-6,-30,0),head=(3,22,0),foot_l=(.19,-.18,0),rgrip=(-.09,.10,1.98),rsword=(-.04,.90,-.05),rknuck=(0,.1,1),rpole=(-1,-.3,.1),lpole=(1,-.3,.1),rcurl=88,lcurl=66),'out'),
 (.47,two(hip=(0,.10,-.02),hrot=(-6,-12,0),chest=(-6,-33,0),head=(3,24,0),foot_l=(.19,-.20,.07),rgrip=(-.09,.12,1.99),rsword=(-.03,.86,-.20),rknuck=(0,.3,.95),rpole=(-1,-.3,.1),lpole=(1,-.3,.1),lcurl=66),'io'),
 # down in five frames, lunging
 (.55,two(hip=(0,-.14,-.12),hrot=(0,10,0),chest=(0,12,0),head=(0,0,0),foot_l=(.19,-.56,.05),rgrip=(-.06,-.56,1.72),rsword=(0,-.86,.50),rknuck=(0,.4,.9),rpole=(-1,0,-.3),lpole=(1,0,-.3),lcurl=66),'in'),
 (.62,two(hip=(0,-.26,-.33),hrot=(0,26,0),chest=(0,38,0),head=(0,-22,0),foot_l=(.19,-.58,0),rgrip=(-.05,-.74,.80),rsword=(0,-.82,-.57),rknuck=(0,-.6,.8),rpole=(-1,.2,-.4),lpole=(1,.2,-.4),lcurl=66),'lin'),
 # the blade bites, the body follows it down, then a small rebound and a long hold
 (.72,two(hip=(0,-.27,-.37),hrot=(0,28,0),chest=(0,42,0),head=(0,-28,0),foot_l=(.19,-.58,0),rgrip=(-.05,-.70,.72),rsword=(0,-.80,-.60),rknuck=(0,-.6,.8),rpole=(-1,.2,-.4),lpole=(1,.2,-.4),lcurl=66),'out'),
 (.95,two(hip=(0,-.24,-.31),hrot=(0,23,0),chest=(0,33,0),head=(0,-16,0),foot_l=(.19,-.58,0),rgrip=(-.05,-.68,.80),rsword=(0,-.84,-.54),rknuck=(0,-.6,.8),rpole=(-1,.2,-.4),lpole=(1,.2,-.4),lcurl=66),'io'),
 (1.45,G_(),'io')],lag=.025)
# shadow step
CLIPS['dash']=keyed([(0,G_(),'io'),
 (.10,G_(hip=(0,-.05,-.28),hrot=(-8,24,0),chest=(-6,22,0),head=(4,-24,0),foot_l=(.2,-.42,0),foot_r=(-.22,.42,.04),fyaw_r=(-20,35),rgrip=(-.44,.28,.92),rsword=(-.25,.94,-.22),rknuck=(0,0,-1),lhand=(.20,-.52,1.02),lfdir=(0,-1,0),lpalm=(0,0,-1)),'out'),
 (.34,G_(hip=(0,-.06,-.26),hrot=(-8,22,0),chest=(-6,20,0),head=(4,-22,0),foot_l=(.2,-.40,0),foot_r=(-.22,.44,.04),fyaw_r=(-20,35),rgrip=(-.44,.30,.94),rsword=(-.25,.94,-.20),rknuck=(0,0,-1),lhand=(.20,-.52,1.02),lfdir=(0,-1,0),lpalm=(0,0,-1)),'io'),
 (.62,G_(),'io')])
# blood magic: draw it up out of the air, then throw it
CLIPS['cast']=keyed([(0,G_(),'io'),
 (.38,G_(hip=(-.03,.05,-.12),hrot=(-36,2,0),chest=(-28,-6,0),head=(30,2,0),lhand=(.06,.0,1.34),lfdir=(-.3,-.4,.8),lpalm=(0,-.3,1),lpole=(1,.4,-.6),lcurl=48,lspread=14,rgrip=(-.45,.12,1.0),rsword=(-.3,.2,-.93)),'io'),
 (.55,G_(hip=(.02,-.16,-.16),hrot=(8,10,0),chest=(14,10,0),head=(-8,3,0),foot_l=(.19,-.44,0),lhand=(.13,-.72,1.48),lfdir=(0,-.55,.83),lpalm=(0,-.95,-.3),lpole=(1,.1,-.7),lcurl=8,lspread=16,rgrip=(-.50,.20,1.02),rsword=(-.3,.4,-.86)),'snap'),
 (.95,G_(hip=(.02,-.15,-.15),hrot=(8,9,0),chest=(14,9,0),head=(-8,3,0),foot_l=(.19,-.44,0),lhand=(.13,-.69,1.48),lfdir=(0,-.55,.83),lpalm=(0,-.95,-.3),lpole=(1,.1,-.7),lcurl=20,lspread=14,rgrip=(-.50,.20,1.02),rsword=(-.3,.4,-.86)),'io'),
 (1.35,G_(),'io')])
# feeding: seize, wrench the head aside, sink in, drink, cast off
F0=dict(hrot=(0,0,0),chest=(0,0,0),foot_l=(.17,-.20,0),foot_r=(-.19,.16,0),fyaw_r=(-28,0),rgrip=(-.42,.06,.96),rsword=(-.28,.18,-.94))
def F(**kw): return {**F0,**kw}
drink=dict(hip=(.0,-.10,-.10),hrot=(-4,9,0),chest=(-6,17,-4),head=(-24,24,-22),
  lhand=(-.13,-.56,1.60),lfdir=(-.8,-.35,.45),lpalm=(0,.2,-1),lpole=(1,.1,-.6),lcurl=34,lspread=4)
keys=[(0,G_(),'io'),
 (.22,F(hip=(0,.03,-.08),chest=(12,-4,0),head=(-4,4,0),lhand=(.42,-.20,1.50),lfdir=(0,-.9,.4),lpalm=(-1,0,0),lcurl=4,lspread=16),'io'),
 (.42,F(hip=(0,-.11,-.09),chest=(-10,8,0),head=(4,8,0),lhand=(.00,-.66,1.66),lfdir=(-.85,-.5,.1),lpalm=(0,.3,-1),lcurl=52,lpole=(1,0,-.5)),'in'),
 (.78,F(hip=(0,-.06,-.06),chest=(-4,-7,0),head=(10,-16,14),lhand=(-.05,-.52,1.64),lfdir=(-.9,-.3,.2),lpalm=(0,.2,-1),lcurl=44,lpole=(1,0,-.5)),'io'),
 (1.02,F(**drink),'in')]
for n,tt in enumerate((1.5,1.9,2.35,2.8,3.2)):
    gulp=1 if n%2==0 else 0
    d=dict(drink); d['head']=(-24,24+4*gulp,-22); d['chest']=(-6,17-3*gulp,-4); d['hip']=(0,-.10,-.10+.018*gulp); d['lcurl']=34+8*gulp
    keys.append((tt,F(**d),'io'))
keys+=[(3.55,F(hip=(0,.02,-.04),chest=(0,-13,0),head=(0,22,6),lhand=(.12,-.52,1.50),lfdir=(-.6,-.7,.2),lpalm=(0,.2,-1),lcurl=40),'out'),
 (3.82,F(hip=(0,-.02,-.08),chest=(36,6,0),head=(-12,4,0),lhand=(.66,-.24,1.26),lfdir=(.8,-.5,-.1),lpalm=(0,0,-1),lcurl=2,lspread=14),'in'),
 (4.35,G_(),'io')]
CLIPS['feed']=keyed(keys)
CLIPS['hit']=keyed([(0,G_(),'io'),
 (.09,G_(hip=(0,.10,-.10),hrot=(-24,-8,0),chest=(-20,-18,6),head=(18,-16,10),lhand=(.55,-.12,1.25),rgrip=(-.55,.05,1.10)),'out'),
 (.45,G_(),'io')])

# ---------- the other side of the blade ----------
L0=dict(hrot=(0,0,0),chest=(0,0,0),foot_l=(.14,-.04,0),foot_r=(-.14,.08,0),fyaw_r=(-10,0),
    rgrip=(-.34,-.12,.92),rsword=(-.15,-.7,-.7),lhand=(.34,-.12,.98),lfdir=(.1,-.3,-1),lpalm=(-1,0,0),lcurl=20)
def L(**kw): return {**L0,**kw}
keys=[(0,L(),'io')]
held=dict(hip=(0,0,.02),hrot=(0,-8,0),chest=(0,-14,8),head=(-18,-26,34),foot_l=(.14,.06,.02),foot_r=(-.14,.14,.03),fyaw_l=(8,30),fyaw_r=(-10,30))
for i,t in enumerate((.3,.7,1.1,1.5,1.9,2.3)):
    w=max(0,1-i*.2); j=(-1)**i
    keys.append((t,L(**held,lhand=(.20+.05*j*w,-.34*w-.10,1.30*w+.90*(1-w)),lcurl=40*w+12,rgrip=(-.36,-.10+.05*j*w,.90)),'io'))
keys.append((3.2,L(**held,lhand=(.36,-.02,.90),rgrip=(-.36,.0,.86),rsword=(-.1,-.2,-1)),'io'))
CLIPS['held']=keyed(keys)
CLIPS['die']=keyed([(0,L(),'io'),
 (.22,L(hip=(0,.10,-.16),chest=(8,-20,6),head=(20,-30,20),lhand=(.55,-.2,1.3),rgrip=(-.55,-.2,1.2)),'out'),
 (.62,L(hip=(0,.34,-.55),hrot=(0,-42,6),chest=(10,-18,8),head=(20,-10,20),foot_l=(.2,-.12,0),foot_r=(-.22,.0,0),lhand=(.6,.2,1.0),rgrip=(-.6,.2,.9)),'in'),
 (.95,L(hip=(0,.55,-.93),hrot=(4,-88,4),chest=(6,-2,4),head=(30,-4,10),foot_l=(.24,-.26,0),foot_r=(-.20,-.12,0),fyaw_l=(24,-30),fyaw_r=(-30,-30),
     lhand=(.62,.75,.10),lfdir=(1,.3,0),lpalm=(0,0,1),rgrip=(-.62,.62,.10),rsword=(-1,.1,0),rknuck=(0,0,1),lpole=(1,0,.4),rpole=(-1,0,.4)),'in'),
 (1.25,L(hip=(0,.56,-.95),hrot=(5,-90,5),chest=(6,0,4),head=(48,6,12),foot_l=(.26,-.24,0),foot_r=(-.19,-.14,0),fyaw_l=(34,-35),fyaw_r=(-40,-35),
     lhand=(.66,.72,.07),lfdir=(1,.2,0),lpalm=(0,0,1),rgrip=(-.66,.60,.08),rsword=(-1,.1,0),rknuck=(0,0,1),lpole=(1,0,.4),rpole=(-1,0,.4)),'out')])
CLIPS['cower']=keyed([(0,L(),'io')]+[(t,L(hip=(0,.04,-.14+.012*(i%2)),chest=(4,14,0),head=(6*(-1)**i,-4,4),foot_l=(.16,-.10,0),foot_r=(-.18,.16,0),
     lhand=(.14,-.40,1.34+.02*(i%2)),lfdir=(0,-.3,1),lpalm=(0,-1,0),lcurl=14,rgrip=(-.20,-.36,1.14),rsword=(.3,-.4,.8)),'io') for i,t in enumerate((.35,.55,.75,.95,1.15,1.35))]+[(1.7,L(),'io')])

# ---------- motion capture locomotion ----------
def read_bvh(path):
    toks=open(path).read().split()
    joints=[]; stack=[]; i=0
    while toks[i]!='MOTION':
        t=toks[i]
        if t in ('ROOT','JOINT'):
            joints.append(dict(name=toks[i+1],parent=stack[-1] if stack else None,off=None,ch=[])); cur=len(joints)-1; i+=2
        elif t=='End': 
            depth=0; 
            while toks[i]!='}': i+=1
            i+=1
        elif t=='{': stack.append(cur); i+=1
        elif t=='}': stack.pop(); i+=1
        elif t=='OFFSET': joints[stack[-1]]['off']=V(*map(float,toks[i+1:i+4])); i+=4
        elif t=='CHANNELS':
            n=int(toks[i+1]); joints[stack[-1]]['ch']=toks[i+2:i+2+n]; i+=2+n
        else: i+=1
    n=int(toks[i+2]); dt=float(toks[i+5]); data=np.array(toks[i+6:],float).reshape(n,-1)
    C=Matrix(((1,0,0),(0,0,-1),(0,1,0)))
    frames=[]
    for row in data:
        k=0; wp={}; wr={}
        for idx,j in enumerate(joints):
            pos=j['off'].copy(); rot=Matrix.Identity(3)
            for c in j['ch']:
                v=row[k]; k+=1
                if c.endswith('position'): 
                    if c[0]=='X': pos.x=v
                    elif c[0]=='Y': pos.y=v
                    else: pos.z=v
                else: rot=rot@Matrix.Rotation(math.radians(v),3,c[0])
            if j['parent'] is None: wp[idx]=pos; wr[idx]=rot
            else:
                pa=j['parent']; wp[idx]=wp[pa]+wr[pa]@pos; wr[idx]=wr[pa]@rot
        frames.append(({joints[i]['name']:C@wp[i] for i in wp},{joints[i]['name']:(C@wr[i]@C.inverted()).to_quaternion() for i in wr}))
    return frames,dt
def locomotion(path,period_range,style):
    fr,dt=read_bvh(path)
    n=len(fr)
    def feat(f):
        P,Rq=f; h=P['Hips']
        return np.array([c for j in ('LeftFoot','RightFoot','LeftHand','RightHand','LeftLeg','RightLeg') for c in (P[j]-h)])
    F_=np.array([feat(f) for f in fr])
    lo,hi=int(period_range[0]/dt),int(period_range[1]/dt)
    best=(1e18,0,0)
    for s in range(1,n-lo-1,2):
        for per in range(lo,min(hi,n-s-1)):
            d=((F_[s]-F_[s+per])**2).sum()+((F_[s+1]-F_[s+per+1])**2).sum()*1.0
            if d<best[0]: best=(d,s,per)
    _,s,per=best
    cyc=fr[s:s+per+1]
    travel=cyc[-1][0]['Hips']-cyc[0][0]['Hips']
    head=math.atan2(travel.x,-travel.y)           # 0 when travelling to -Y
    H=Quaternion(Z,-head)
    srcleg=(cyc[0][0]['LeftLeg']-cyc[0][0]['LeftUpLeg']).length+(cyc[0][0]['LeftFoot']-cyc[0][0]['LeftLeg']).length
    tleg=(J['calf_l'][0]-J['thigh_l'][0]).length+(J['foot_l'][0]-J['calf_l'][0]).length
    sc=tleg/srcleg
    speed=travel.xy.length*sc/(per*dt)
    floor=min(min(f[0]['LeftFoot'].z,f[0]['RightFoot'].z) for f in cyc)
    hipmean=sum((f[0]['Hips'] for f in cyc),Vector())/len(cyc)
    N=max(2,int(round(per*dt*FPS*style.get('slow',1.0))))
    out=[]
    def sample(u):
        x=u*per; i=min(int(x),per-1); t=x-i
        A,B=cyc[i],cyc[i+1]
        P={k:A[0][k].lerp(B[0][k],t) for k in A[0]}; Q={k:A[1][k].slerp(B[1][k],t) for k in A[1]}
        return P,Q
    P0,Q0=sample(0); P1,Q1=sample(1)
    for f in range(N+1):
        u=f/N; P,Q=sample(u)
        # close the loop: spread the seam error across the cycle
        for k in P:
            d0=P0[k]-P0['Hips']; d1=P1[k]-P1['Hips']
            if k!='Hips': P[k]=P[k]+(d0-d1)*u
            fix=Q0[k]@Q1[k].inverted(); 
            if fix.w<0: fix.negate()
            Q[k]=Quaternion().slerp(fix,u)@Q[k]
        line=cyc[0][0]['Hips'].lerp(cyc[-1][0]['Hips'],u)
        base=V(line.x,line.y,0)
        def rel(j): 
            q=H@((P[j]-base))
            return V(q.x*sc,q.y*sc,(P[j].z-floor)*sc)
        def rq(j): return H@Q[j]@H.inverted()@H
        p=Pose()
        hips=rel('Hips'); lf=rel('LeftFoot'); rf=rel('RightFoot')
        srch=(hipmean.z-floor)*sc
        lean=style.get('lean',0)
        k=dict(DEF)
        off=V(hips.x*.8,0,(hips.z-srch)+style.get('hip',0))
        p.off=off
        def wq(j,w=1.0):
            q=H@Q[j]
            # remove heading from the rest frame as well
            return Quaternion().slerp(q,w)
        qp=R(X,lean*.4)@wq('Hips'); p.d['pelvis']=qp
        p.d['spine_01']=R(X,lean*.6)@wq('LowerBack'); p.d['spine_02']=R(X,lean*.8)@wq('Spine'); p.d['spine_03']=R(X,lean)@wq('Spine1')
        p.d['neck_01']=R(X,lean*.4)@wq('Neck1',.7); p.d['head']=wq('Head',.5)
        for s,S,sx in (('l','Left',1),('r','Right',-1)):
            ft=rel(S+'Foot'); knee=rel(S+'Leg'); up=rel(S+'UpLeg')
            foot_q=wq(S+'Foot')
            stance=style.get('width',0)
            tgt=V(ft.x*(1-stance)+sx*.13*stance,ft.y,ft.z+J[f'foot_{s}'][0].z)
            d=(ft-up).normalized(); pole=(knee-up)-d*(knee-up).dot(d)
            if pole.length<.02: pole=V(0,-1,0)
            leg_ik(p,s,tgt,pole.normalized()+V(0,-.35,0),foot_q)
        # arms: predator carriage, swinging from the captured motion
        swing_l=(H@(P['LeftHand']-P['LeftArm']))*sc; swing_r=(H@(P['RightHand']-P['RightArm']))*sc
        sh_l=p.head('upperarm_l'); sh_r=p.head('upperarm_r')
        amp=style['arm']
        across,fdir,palm,gr=AX['r']
        sword=V(*style['sword']).normalized()
        q=rot_between(across,fdir,sword,V(*style['knuck']))
        gpos=V(style['grip'][0],style['grip'][1]+swing_r.y*amp*.5,style['grip'][2]+off.z+swing_r.z*.05)
        p.d['clavicle_r']=p.d['spine_03'].copy(); p.d['clavicle_l']=p.d['spine_03'].copy()
        arm_ik(p,'r',gpos-q@gr,V(-.9,.6,-.2)); p.d['hand_r']=q; curl(p,'r',86,0,58)
        hl=V(sh_l.x+.14+swing_l.x*.15,sh_l.y+swing_l.y*amp+style['lh'][1],style['lh'][2]+off.z+swing_l.z*.2)
        fd=V(.15,style['lf'],-1).normalized()
        ql=rot_between(AX['l'][1],AX['l'][2],fd,V(-1,0,0))
        arm_ik(p,'l',hl,V(.9,.7,-.1)); p.d['hand_l']=ql; curl(p,'l',28,8)
        out.append(p)
    print(path,'cycle',per*dt,'s speed',speed*1.0/style.get('slow',1.0))
    return out,speed/style.get('slow',1.0)
SPEED={}
CLIPS['walk'],SPEED['walk']=locomotion(ROOT+'/vendor/cmu-mocap/data/008/08_01.bvh',(.9,1.45),
    dict(arm=.55,sword=(-.20,-.35,-.92),knuck=(.1,-1,.3),grip=(-.40,-.06,1.0),lh=(0,-.05,.96),lf=-.3,lean=4,hip=-.02,slow=1.05))
CLIPS['run'],SPEED['run']=locomotion(ROOT+'/vendor/cmu-mocap/data/009/09_01.bvh',(.55,.95),
    dict(arm=.85,sword=(-.30,.88,-.36),knuck=(0,-.2,-1),grip=(-.45,.20,1.0),lh=(0,-.10,1.08),lf=-.8,lean=16,hip=-.04))

# ---------- bake ----------
ao.animation_data_create()
for pb in ao.pose.bones: pb.rotation_mode='QUATERNION'
def bake(name,frames):
    act=bpy.data.actions.new(name); ao.animation_data.action=act
    prev={}
    cloth=[b for b in order if b.startswith('cloth_')]
    for i,p in enumerate(frames):
        mats=p.matrices()
        for b in order:
            if b.startswith('cloth_') or b=='Root': continue
            par=PAR[b]
            rel_rest=(REST[par].inverted()@REST[b]) if par else REST[b]
            rel=(mats[par].inverted()@mats[b]) if par else mats[b]
            basis=rel_rest.inverted()@rel
            q=basis.to_quaternion()
            if b in prev and prev[b].dot(q)<0: q.negate()
            prev[b]=q
            pb=ao.pose.bones[b]; pb.rotation_quaternion=q; pb.keyframe_insert('rotation_quaternion',frame=i+1)
            if b=='pelvis': pb.location=basis.translation; pb.keyframe_insert('location',frame=i+1)
    act.use_fake_user=True
    return act
acts={n:bake(n,f) for n,f in CLIPS.items()}
mouthp=CLIPS['feed'][int(2.0*FPS)]
mouth=mouthp.head('head')+mouthp.delta('head')@V(0,-.105,.045)
json.dump({'mouth':list(mouth),'speed':SPEED,'dur':{n:(len(f)-1)/FPS for n,f in CLIPS.items()}},open(f'{G}/out/{who}_anim.json','w'))
ao.animation_data.action=acts["idle"]
for o_ in bpy.context.scene.objects:
    if o_.type=="MESH": o_.data.name=o_.name
bpy.context.scene.render.fps=FPS
bpy.ops.wm.save_as_mainfile(filepath=f'{G}/out/{who}_anim.blend')
for im in bpy.data.images: 
    if im.size[0]>1024 and ('_orm' in im.filepath): im.scale(1024,1024)
bpy.ops.export_scene.gltf(filepath=f'{G}/out/{who}.glb',export_format='GLB',export_animations=True,export_animation_mode='ACTIONS',
    export_image_format='WEBP',export_image_quality=88,export_yup=True,export_apply=False,export_force_sampling=True,
    export_optimize_animation_size=True,export_materials='EXPORT',export_tangents=False)
import os; print('glb MB',os.path.getsize(f'{G}/out/{who}.glb')/1e6)
