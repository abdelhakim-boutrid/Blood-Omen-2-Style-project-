import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
"""Builds Sevran Vael: body, garments, armour, hair, sword. Saves build/sevran.blend"""
import sys,math,random,json,numpy as np,bpy,bmesh
sys.path.insert(0,f'{ROOT}/src')
import base,studio,kit
from mathutils import Vector,Matrix,noise
random.seed(7)
# kinds (material ids used by the painter)
SKIN,LEATHER,COAT,CRIMSON,IRON,BRASS,WRAP,HAIR,EYE,TOOTH,CLAW,STEEL,BREECH,STRAP=range(14)
studio.reset()
V,VT,F=base.morphed(); P=base.to_bl(V); Z0=P[:13380,2].min(); P[:,2]-=Z0
vg=base.vgroups(); rigdef,W=base.rig()
J={b:(Vector(base.joint(P,d['head']['cube_name'],vg)) if d['head'].get('cube_name') else None,
      Vector(base.joint(P,d['tail']['cube_name'],vg)) if d['tail'].get('cube_name') else None) for b,d in rigdef.items()}
def jp(name): return Vector(base.joint(P,name,vg))
for b,d in rigdef.items():
    h,t=J[b]
    for k,e in (('head',0),('tail',1)):
        if J[b][e] is None:
            dk=d[k]
            if dk.get('vertex_indices'): v=Vector(P[dk['vertex_indices']].mean(0))
            elif 'vertex_index' in dk: v=Vector(P[dk['vertex_index']])
            else: v=Vector(dk['default_position'])
            J[b]=(v if e==0 else J[b][0], v if e==1 else J[b][1])
vw=[{} for _ in range(len(P))]
for b,l in W.items():
    for i,w in l:
        if w>0: vw[i][b]=w

def part(name,faces,kind):
    used=sorted({i for f,_ in faces for i in f}); m={v:k for k,v in enumerate(used)}
    o=kit.mesh_obj(name,P[used],[[m[i] for i in f] for f,_ in faces],uvs=[[VT[j] for j in t] for _,t in faces],mat=kind,weights=[vw[i] for i in used])
    return o
body=part('body',F['body'],SKIN)
tree=kit.bvh([body])
ARM_L=[b for b in rigdef if b.endswith('_l') and b.split('_')[0] in ('upperarm','lowerarm','hand','thumb','index','middle','ring','pinky')]
ARM_R=[b[:-1]+'r' for b in ARM_L]
ARMS=ARM_L+ARM_R
LEGS=['thigh_l','thigh_r','calf_l','calf_r','foot_l','foot_r','ball_l','ball_r']
H=max(v.co.z for v in body.data.vertices)
knee=J['calf_l'][0].z; ankle=J['foot_l'][0].z; hipz=J['thigh_l'][0].z
neck=J['neck_01'][0].copy(); headj=J['head'][0].copy()
eye_l=jp('joint-l-eye'); eye_r=jp('joint-r-eye')
waist=hipz+0.13
print('H',H,'knee',knee,'ankle',ankle,'hip',hipz,'waist',waist,'neck',neck.z,'eye',eye_l.z)

def garment(name,pred,planes,thick,kind,folds=None,rimd=None,sub=1,smooth=0):
    o=kit.dup(body,name); kit.set_kind(o,kind)
    kit.keep(o,pred)
    for pt,n in planes: kit.clip(o,Vector(pt),Vector(n).normalized())
    if smooth: kit.smooth_verts(o,lambda c:True,smooth,.4)
    kit.offset(o,thick,folds)
    kit.rim(o,rimd if rimd is not None else (thick if not callable(thick) else .012)*1.1)
    kit.subsurf(o,sub); return o
def nz(c,s): return noise.noise(Vector(c)*s)
nothand=lambda f,d:kit.bone_weight(body_ref,f,d,ARMS)<0.3

# ---- breeches
def breech_folds(c):
    a=0
    for zc,amp,fr in ((knee+.02,.007,120),(hipz-.04,.006,90),(ankle+.36,.008,140)):
        g=math.exp(-((c.z-zc)/.07)**2)
        a+=g*amp*math.sin((c.z+nz(c,9)*.05)*fr)
    return a+nz(c,22)*.0018
body_ref=body
breeches=garment('breeches',lambda f,d:kit.bone_weight(body,f,d,ARMS)<0.3 and ankle+.2<f.calc_center_median().z<waist+.12,
    [((0,0,waist+.02),(0,0,1)),((0,0,ankle+.30),(0,0,-1))],.007,BREECH,breech_folds)

# ---- boots: shin shell + a proper boot last, fused by remeshing so no toes survive
def boot(sx,side):
    o=kit.dup(body,f'boot_{side}'); kit.set_kind(o,LEATHER)
    kit.keep(o,lambda f,d:ankle-.005<f.calc_center_median().z<knee and f.calc_center_median().x*sx>0 and kit.bone_weight(body,f,d,ARMS)<0.3)
    foot=[v.co.copy() for v in body.data.vertices if v.co.x*sx>0 and v.co.z<ankle+.045]
    pts=[v.co.copy() for v in o.data.vertices]
    bm=bmesh.new()
    y0=min(p.y for p in foot); y1=max(p.y for p in foot)
    # cross sections heel -> toe, taken from the real foot then rounded
    N=20; rings=[]
    for j in range(N):
        t=j/(N-1); y=y0+(y1-y0)*t
        sl=[p for p in foot if abs(p.y-y)<.022]
        if not sl: continue
        xa=min(p.x for p in sl); xb=max(p.x for p in sl); zt=max(p.z for p in sl)
        cx=(xa+xb)/2; hw=(xb-xa)/2+.008
        end=min(1,.45+min(t,1-t)*5.5)**.6
        hw*=end; zt=(zt+.012)*(.6+.4*end)
        rings.append([Vector((cx+math.copysign(abs(math.cos(a))**.7,math.cos(a))*hw, y+( -.01 if t==0 else .006 if t==1 else 0),
                              max(0,zt*.45+math.copysign(abs(math.sin(a))**.7,math.sin(a))*zt*.55))) for a in (i/24*2*math.pi for i in range(24))])
    last=kit.loft('last',rings,True,LEATHER,cap=True)
    # open shin top/bottom get capped so the remesh sees a solid
    def capit(bm):
        bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0)
    kit.edit(o,capit)
    kit.offset(o,.012)
    o=kit.join([o,last],f'boot_{side}')
    m=o.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.0055; kit.apply(o)
    kit.smooth_verts(o,lambda c:True,6,.55)
    def shape(bm):
        bm.normal_update(); ns=[v.normal.copy() for v in bm.verts]
        for v,n in zip(bm.verts,ns):
            c=v.co
            t=.004*math.exp(-((c.z-(knee-.11))/.02)**2)*2
            t+=.0035*math.exp(-((c.z-(ankle+.055))/.028)**2)*math.sin(c.z*270+nz(c,14)*3)
            t+=nz(c,28)*.0014
            c+=n*t
            if c.z<.028 and n.z<.6: c+=Vector((n.x,n.y,0)).normalized()*.004   # sole welt
            if c.z<.014: c.z=0.0
        g=bm.verts[:]+bm.edges[:]+bm.faces[:]
        bmesh.ops.bisect_plane(bm,geom=g,plane_co=(0,0,knee-.072),plane_no=Vector((0,-.25,1)).normalized(),clear_outer=True)
    kit.edit(o,shape); kit.rim(o,.012)
    m=o.modifiers.new('d','DECIMATE'); m.ratio=.28; kit.apply(o)
    for p in o.data.polygons: p.use_smooth=True
    if 'kind' not in o.data.attributes: o.data.attributes.new('kind','INT','FACE')
    kit.set_kind(o,LEATHER)
    o.vertex_groups.clear(); kit.transfer_weights(o,body)
    return o
boots=[boot(1,'l'),boot(-1,'r')]

# ---- sleeveless coat torso with open front
chest_z=J['spine_03'][0].z
shx=abs(J['upperarm_l'][0].x)
def torso_pred(f,d):
    c=f.calc_center_median()
    return waist-.08<c.z<neck.z+.08 and kit.bone_weight(body,f,d,['lowerarm_l','lowerarm_r','hand_l','hand_r','head'])<0.1 and abs(c.x)<shx+.06
trims=[]
def boundary_loops(o):
    bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    nb={}
    for e in bm.edges:
        if e.is_boundary:
            a,b=e.verts
            nb.setdefault(a,[]).append(b); nb.setdefault(b,[]).append(a)
    seen=set(); loops=[]
    for v in list(nb):
        if v in seen: continue
        chain=[v]; seen.add(v); cur=v
        while True:
            nxt=[x for x in nb[cur] if x not in seen]
            if not nxt: break
            cur=nxt[0]; seen.add(cur); chain.append(cur)
        pts=[c.co.copy() for c in chain]
        if len(pts)<8: continue
        for _ in range(7): pts=[(pts[i-1]+pts[i]*2+pts[(i+1)%len(pts)])/4 for i in range(len(pts))]
        loops.append(pts)
    bm.free(); return loops
def coat_side(sgn):
    o=kit.dup(body,f'coat{sgn}'); kit.set_kind(o,COAT)
    kit.keep(o,torso_pred)
    kit.clip(o,Vector((0,0,waist-.01)),Vector((0,0,-1)))
    # armhole: cut away the shoulder/arm
    kit.clip(o,Vector((sgn*(shx-.045),0,neck.z-.05)),Vector((sgn*1,0,.18)).normalized())
    kit.clip(o,Vector((-sgn*(shx+.2),0,0)),Vector((-sgn,0,0)))
    kit.clip(o,Vector((0,0,neck.z-.005)),Vector((-sgn*.25,0,1)).normalized())
    # keep only this side, with a V opening that exposes chest and belly
    kit.keep(o,lambda f,d:(f.calc_center_median().x*sgn>-.0) or f.calc_center_median().y>0)
    zt=neck.z-.02; zb=waist
    def opening(bm):
        dels=[]
        for fc in bm.faces:
            pass
    def cutV(bm):
        n=Vector((-sgn*1,0,.30)).normalized()      # plane: x = a + b*z
        co=Vector((sgn*.030,0,zb))
        front=[f for f in bm.faces if f.calc_center_median().y<0.01]
        g=list({v for f in front for v in f.verts})+list({e for f in front for e in f.edges})+front
        bmesh.ops.bisect_plane(bm,geom=g,plane_co=co,plane_no=n)
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_center_median().y<0.01 and (f.calc_center_median()-co).dot(n)>0],context='FACES')
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    kit.edit(o,cutV)
    kit.offset(o,.011,lambda c:nz(c,18)*.0025+ .004*math.exp(-((c.z-waist-.07)/.06)**2)*math.sin(c.z*190+nz(c,8)*4))
    trims.extend(boundary_loops(o))
    kit.rim(o,.013); kit.subsurf(o,1); return o
coatL=coat_side(1); coatR=coat_side(-1)

# ---- belt
belt=garment('belt',lambda f,d:kit.bone_weight(body,f,d,ARMS)<0.3 and waist-.1<f.calc_center_median().z<waist+.1,
    [((0,0,waist+.035),(0,0,1)),((0,0,waist-.035),(0,0,-1))],.022,STRAP,rimd=.02)
# ---- right arm: linen wraps ; left arm: leather under the iron vambrace
def forearm_band(side,a,b,t,kind,name,folds=None):
    h,tl=J[f'lowerarm_{side}']; d=(tl-h).normalized()
    p=lambda s:h.lerp(tl,s)
    return garment(name,lambda f,dl:kit.bone_weight(body,f,dl,[f'lowerarm_{side}',f'hand_{side}',f'upperarm_{side}'])>.6,
        [(p(b),d),(p(a),-d)],t,kind,folds,rimd=t*1.2)
def wrap_folds(side):
    h,tl=J[f'lowerarm_{side}']; d=(tl-h).normalized()
    def f(c):
        s=(c-h).dot(d); u=d.orthogonal(); w=d.cross(u); r=c-h; ang=math.atan2(r.dot(w),r.dot(u))
        return .0022*((s*46+ang/6.283*1.0+nz(c,14)*.6)%1.0)
    return f
wraps=forearm_band('r',.30,1.03,.0035,WRAP,'wraps',wrap_folds('r'))
glove=forearm_band('l',.12,1.02,.0045,LEATHER,'sleeve_l')

# ---------- hard surface ----------
HW=[]      # rigid pieces
def add(o,weights):
    if weights: kit.rigid(o,weights)
    HW.append(o); return o
def band(name,ring,axis,width,thick=.0042,kind=STRAP):
    """a leather strap wrapped round a limb: wide along the limb, thin away from it"""
    ax=Vector(axis).normalized(); c=sum(ring,Vector())/len(ring); rows=[]
    for p in ring:
        r=p-c; r=(r-ax*r.dot(ax)).normalized()
        rows.append([p+r*a*thick/2+ax*b*width/2 for a,b in ((-1,-1),(.6,-1),(1,-.6),(1,.6),(.6,1),(-1,1))])
    rows.append(rows[0])
    return kit.loft(name,rows,True,kind,cap=False)
skin_tree=kit.bvh([body]); cloth_tree=kit.bvh([body,coatL,coatR,belt,breeches]+boots)

# vambrace (left): flared iron shell with raised bands
def vambrace():
    h,tl=J['lowerarm_l']; d=(tl-h).normalized()
    rings=[]
    for s,pad in ((.16,.020),(.19,.012),(.30,.010),(.33,.016),(.36,.010),(.55,.009),(.74,.010),(.77,.015),(.80,.010),(.90,.009),(.93,.015)):
        rings.append(kit.ring_around(skin_tree,h.lerp(tl,s),d,40,pad,.09))
    o=kit.loft('vambrace',rings,True,IRON); kit.thicken(o,.006,1,.0012); add(o,{'lowerarm_l':1})
    for s in (.33,.77):
        for i,p in enumerate(kit.ring_around(skin_tree,h.lerp(tl,s),d,8,.021,.09)):
            add(kit.sphere('rv',p,.0055,BRASS),{'lowerarm_l':1})
    # elbow fin
    base_=h.lerp(tl,.2); out=Vector((.3,1,.2)); out=(out-d*out.dot(d)).normalized()
    hit=skin_tree.ray_cast(base_+out*.2,-out)[0]
    add(kit.tube('fin',[hit,hit+out*.03-d*.025,hit+out*.045-d*.085],[.016,.010,.0008],8,IRON,flat=.45),{'lowerarm_l':1})
vambrace()

# pauldron (left): three bell-mouthed lames, rolled rims, rivets, two horns
S=J['upperarm_l'][0]; AE=J['upperarm_l'][1]
ax=(AE-S).normalized()
o_=Vector((ax.x*.55+.45,0,ax.z*.45+.35)).normalized()
ax_p=(ax*.8+Vector((.35,0,0))).normalized()
up=Vector((0,0,1)); up=(up-ax_p*up.dot(ax_p)).normalized(); fr=ax_p.cross(up).normalized()
if fr.y>0: fr=-fr
def pt(s,phi,R,sq=.92):
    return S+ax_p*s+(up*math.cos(phi)*R+fr*math.sin(phi)*R*sq)
def lame(s0,s1,r0,r1,phimax,w,name,bellm=.0):
    n=36; m=9; rings=[]
    for j in range(m):
        t=j/(m-1); s=s0+(s1-s0)*t; R=r0+(r1-r0)*math.sin(t*math.pi/2)+bellm*max(0,t-.7)**2*11*.1
        row=[]
        for i in range(n):
            u=i/(n-1)*2-1; phi=u*phimax
            sh=s+.028*(u*u)*-1*t + .014*math.cos(u*math.pi*1.5)*t*(1-abs(u))   # scalloped lip
            row.append(pt(sh,phi,R*(1+.02*nz((u*3,t*3,s0*30),1))))
        rings.append(row)
    o=kit.loft(name,rings,False,IRON); kit.thicken(o,.008,0,.0016); add(o,w)
    lip=[pt(s1+(-.028*((i/35*2-1)**2))+.014*math.cos((i/35*2-1)*math.pi*1.5)*(1-abs(i/35*2-1)),(i/35*2-1)*phimax,r1+bellm*.099+.004) for i in range(36)]
    add(kit.tube(name+'lip',lip,.0062,8,BRASS),w)
    for i in range(3,36,6):
        u=i/35*2-1
        add(kit.sphere('riv',pt(s1-.022-.028*u*u,u*phimax,r1+bellm*.07+.004),.0062,BRASS),w)
    return rings
lame(-.075,.035,.052,.112,1.75,{'clavicle_l':.5,'upperarm_l':.5},'lame0')
lame(.000,.085,.085,.108,1.55,{'upperarm_l':.85,'clavicle_l':.15},'lame1')
lame(.050,.140,.080,.101,1.40,{'upperarm_l':1},'lame2',.12)
for k,(s,phi,L) in enumerate(((-.035,-.28,.15),(.015,.30,.115))):
    b=pt(s,phi,.096); n=(b-(S+ax_p*s)).normalized()
    pts=[b-n*.02,b+n*.045,b+n*(.085)+Vector((0,.015,.035))*1,b+n*(L*.75)+Vector((0,.05,L*.62))]
    add(kit.tube('horn',pts,[.024,.019,.011,.0008],10,CLAW),{'clavicle_l':.5,'upperarm_l':.5})
    add(kit.tube('hornring',kit.ring_around(kit.bvh([HW[-1]]),b+n*.008,n,20,.003,.05),.006,6,BRASS,closed_path=True),{'clavicle_l':.5,'upperarm_l':.5})

# gorget: thick executioner's collar with a broken chain
neck_axis=(headj-neck).normalized()
def neckring(h,pad): 
    return kit.ring_around(skin_tree,neck+neck_axis*h,neck_axis,48,pad,.105)
col=[neckring(.012,.030),neckring(.026,.021),neckring(.052,.015),neckring(.070,.021)]
o=kit.loft('gorget',col,True,IRON); kit.thicken(o,.007,1,.0016); add(o,{'neck_01':.55,'spine_03':.45})
for r in (col[0],col[-1]): add(kit.tube('colrim',r,.0065,8,IRON,closed_path=True),{'neck_01':.55,'spine_03':.45})
front=min(col[1],key=lambda p:p.y+abs(p.x)*2)
for p in col[2][::4]: 
    d=(p-(neck+neck_axis*.05)).normalized(); add(kit.sphere('stud',p+d*.008,.007,BRASS),{'neck_01':.55,'spine_03':.45})
def link_(c,dirv,plane,r=.017,th=.0048,w=None,stretch=1.5):
    dirv=dirv.normalized(); side=(plane-dirv*plane.dot(dirv)).normalized()
    pts=[c+dirv*math.cos(a)*r*stretch+side*math.sin(a)*r*.82 for a in (i/18*2*math.pi for i in range(18))]
    add(kit.tube('chain',pts,th,7,IRON,closed_path=True),w)
def chain(start,n,wts):
    p=Vector(start)
    for i in range(n):
        want=p+Vector((0,0,-.033))
        h=cloth_tree.find_nearest(want)
        nrm=h[1]; d=(want-h[0]).dot(nrm)
        if d<.012: want=h[0]+nrm*.012
        dirv=want-p
        plane=Vector((1,0,0)) if i%2 else Vector((0,1,0))
        t=i/max(1,n-1)
        link_((p+want)/2,dirv,plane,w={'spine_03':1-t,'spine_02':t})
        p=want
ringp=front+Vector((-.012,-.012,-.008))
link_(ringp,Vector((0,0,-1)),Vector((1,0,0)),.02,.006,{'spine_03':1},1.0)
chain(ringp+Vector((0,-.004,-.016)),6,None)

# bell sigil buckle + belt studs + pouch
belt_tree=kit.bvh([belt])
def radial(tree,z,ang,pad=0,cy=None):
    c=Vector((0,(J['spine_01'][0].y if cy is None else cy),z)); d=Vector((math.sin(ang),-math.cos(ang),0))
    h=tree.ray_cast(c+d*.6,-d)[0]
    return (h if h is not None else c+d*.17)+d*pad, d
bp,bd=radial(belt_tree,waist,0,.004)
def bell(c,s,kind,wts):
    prof=[(.0,1.02),(.16,.98),(.34,.75),(.40,.45),(.50,.10),(.66,-.20),(.92,-.42),(1.05,-.56)]
    rings=[[c+Vector((math.cos(a)*max(r,.02)*s,math.sin(a)*max(r,.02)*s*.5,z*s)) for a in (i/24*2*math.pi for i in range(24))] for r,z in prof]
    o=kit.loft('bell',rings,True,kind,cap=False); kit.thicken(o,.005,0); add(o,wts)
disk=[bp+Vector((math.cos(a)*.062,0,math.sin(a)*.056)) for a in (i/28*2*math.pi for i in range(28))]
add(kit.tube('buckle_rim',disk,.0085,8,BRASS,closed_path=True),{'pelvis':.5,'spine_01':.5})
o=kit.loft('buckle_face',[disk,[bp.lerp(p,.05)+Vector((0,-.006,0)) for p in disk]],True,IRON); add(o,{'pelvis':.5,'spine_01':.5})
bell(bp+Vector((0,-.022,-.004)),.034,BRASS,{'pelvis':.5,'spine_01':.5})
add(kit.sphere('clapper',bp+Vector((0,-.024,-.028)),.008,IRON),{'pelvis':.5,'spine_01':.5})
for k in range(1,16):
    a=k/16*2*math.pi
    if abs(math.atan2(math.sin(a),math.cos(a)))<.5: continue
    p,d=radial(belt_tree,waist,a,.003); add(kit.sphere('bstud',p,.0085,BRASS,(1,1,1),8),{'pelvis':.5,'spine_01':.5})

# cross straps over chest and back
def strap(name,pts2,width,wts_from,lift=.019):
    """pts2: list of (x,z,front) ; projected on the cloth along Y, then ribbon with thickness"""
    path=[]
    for (x0,z0,f0),(x1,z1,f1) in zip(pts2,pts2[1:]):
        for i in range(14):
            t=i/14; x=x0+(x1-x0)*t; z=z0+(z1-z0)*t
            d=Vector((0,1 if f0 else -1,0))
            h=cloth_tree.ray_cast(Vector((x,0,z))-d*.6,d)
            if h[0] is None: continue
            path.append(h[0]-d*lift)
    for _ in range(6): path=[path[0]]+[(a+b*2+c)/4 for a,b,c in zip(path,path[1:],path[2:])]+[path[-1]]
    L=[];R=[]
    for i,p in enumerate(path):
        t=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
        n=cloth_tree.find_nearest(p)[1]; s=t.cross(n).normalized()*width/2
        for side,arr in ((s,L),(-s,R)):
            q=p+side; h=cloth_tree.find_nearest(q)
            if (q-h[0]).dot(h[1])<lift*.75: q=h[0]+h[1]*lift*.75
            arr.append(q)
    o=kit.loft(name,[L,R],False,STRAP); kit.thicken(o,.0075,0,.0012)
    kit.transfer_weights(o,wts_from); HW.append(o); return path
p1=strap('strapA',[(shx-.085,neck.z-.02,False),(.06,chest_z+.0,False),(-.13,waist+.04,False)],.05,body)
p3=strap('strapC',[(shx-.075,neck.z-.02,True),(.0,chest_z+.02,True),(-.14,waist+.04,True)],.045,body)

for pts in trims:
    out=[]
    for p in pts:
        h=skin_tree.find_nearest(p); out.append(p+h[1]*.001)
    o=kit.tube('trim',out,.0058,6,STRAP,closed_path=True); kit.transfer_weights(o,body); HW.append(o)
# knee cops and greaves
for side,sx in (('l',1),('r',-1)):
    K=J[f'calf_{side}'][0]; A=J[f'foot_{side}'][0]; d=(A-K).normalized()
    f_=Vector((0,-1,0)); f_=(f_-d*f_.dot(d)).normalized(); s_=d.cross(f_).normalized()
    def shell(name,t0,t1,half,pad,ridge,w,nv=14,nu=17,point=0.0):
        rings=[]
        for j in range(nv):
            t=t0+(t1-t0)*j/(nv-1); c=K+d*t
            row=[]
            for i in range(nu):
                u=i/(nu-1)*2-1; a=u*half; dr=f_*math.cos(a)+s_*math.sin(a)
                h=cloth_tree.ray_cast(c+dr*.14,-dr)
                r=(h[0]-c).length if h[0] is not None and (h[0]-c).dot(dr)>0 else .065
                r=min(r,.1)
                edge=(j/(nv-1))
                extra=ridge*math.exp(-(u*6)**2)+point*math.exp(-(u*3.5)**2)*math.sin(edge*math.pi)**4
                row.append(c+dr*(r+pad+extra)-d*.022*(1-u*u)*(1 if j==0 else 0))
            rings.append(row)
        for _ in range(2):
            rings=[rings[0]]+[[(a+b*2+c)/4 for a,b,c in zip(x,y,z)] for x,y,z in zip(rings,rings[1:],rings[2:])]+[rings[-1]]
        o=kit.loft(name,rings,False,IRON); kit.thicken(o,.006,0,.0014); add(o,w)
        for r in (rings[0],rings[-1]): add(kit.tube(name+'rim',r,.0048,6,BRASS),w)
        return rings
    shell(f'greave_{side}',.115,A.z and (K-A).length-.075,1.35,.010,.011,{f'calf_{side}':1})
    r=shell(f'poleyn_{side}',-.065,.085,1.5,.018,.004,{f'calf_{side}':.6,f'thigh_{side}':.4},11,17,.032)
    mid=r[5][8]; add(kit.tube('kspike',[mid-f_*.008,mid+f_*.028-d*.006,mid+f_*.05-d*.035],[.017,.009,.0008],8,IRON),{f'calf_{side}':.6,f'thigh_{side}':.4})
    for t in (.16,.27):
        ring=kit.ring_around(kit.bvh([breeches]+[o for o in HW if o.name.startswith(f'greave_{side}')]),K+d*t,d,32,.004,.11)
        add(band(f'legstrap_{side}',ring,d,.012),{f'calf_{side}':1})

# buckled straps on the boots
for side in 'lr':
    K=J[f'calf_{side}'][0]; A=J[f'foot_{side}'][0]; d=(A-K).normalized(); bt=kit.bvh([boots[0 if side=='l' else 1]])
    for t in (.78,.93):
        ring=kit.ring_around(bt,K.lerp(A,t),d,32,.006,.13)
        add(band('bootstrap',ring,d,.016),{f'calf_{side}':1})
        c=min(ring,key=lambda p:p.x*(-1 if side=='l' else 1)+p.y*.6)
        out_=(c-K.lerp(A,t)); out_=(out_-d*out_.dot(d)).normalized(); u=d.cross(out_).normalized()
        sq=[c+out_*.006+u*a*.017+d*b*.014 for a,b in ((1,1),(-1,1),(-1,-1),(1,-1))]
        add(kit.tube('buckle',sq,.0042,6,BRASS,closed_path=True),{f'calf_{side}':1})

# ---- leatherwork and armour detail (hero only) ----
def buckle(c,n,along,w,h,wts,kind=BRASS):
    """square frame, keeper bar and tongue pin lying on a surface with normal n; 'along' runs down the strap"""
    n=n.normalized(); a=(along-n*along.dot(n)).normalized(); s=a.cross(n).normalized()
    c=c+n*.004
    fr=[c+s*x*w/2+a*y*h/2 for x,y in ((1,.75),(.75,1),(-.75,1),(-1,.75),(-1,-.75),(-.75,-1),(.75,-1),(1,-.75))]
    add(kit.tube('bk',fr,.0036,6,kind,closed_path=True),wts)
    add(kit.tube('bkbar',[c-s*w/2+n*.001,c+s*w/2+n*.001],[.0028,.0028],6,IRON),wts)
    add(kit.tube('bkpin',[c+n*.003,c+a*h*.55+n*.005,c+a*h*.82+n*.001],[.0028,.0022,.0006],6,kind),wts)
def strap_detail(path,width,wts_from):
    tree=cloth_tree
    def put(o): kit.transfer_weights(o,wts_from); HW.append(o)
    n_=len(path)
    for i in range(3,n_-3):
        t=(path[i+1]-path[i-1]).normalized(); nr=tree.find_nearest(path[i])[1]; sd=t.cross(nr).normalized()
        for sg in (1,-1):
            put(kit.sphere('stitch',path[i]+sd*sg*width*.34+nr*.0046,.0019,BRASS,(1,1,1),6))
    for f in (.30,):
        i=int(n_*f); t=(path[i+1]-path[i-1]).normalized(); nr=tree.find_nearest(path[i])[1]
        k=len(HW); buckle(path[i]+nr*.002,nr,t,width*1.25,width*1.05,None)
        for o in HW[k:]: kit.transfer_weights(o,wts_from)
strap_detail(p1,.05,body); strap_detail(p3,.045,body)

# pauldron: keel on each lame, a bell medallion, and the arm strap that holds it on
W_UP={'upperarm_l':.85,'clavicle_l':.15}
for s0,s1,r0,r1,w_ in ((-.070,.030,.052,.112,{'clavicle_l':.5,'upperarm_l':.5}),(.005,.080,.085,.108,W_UP),(.055,.135,.080,.101,{'upperarm_l':1})):
    keel=[pt(s0+(s1-s0)*t,0,r0+(r1-r0)*math.sin(t*math.pi/2)+.010) for t in (i/8 for i in range(9))]
    add(kit.tube('keel',keel,[.002]+[.0052]*7+[.0025],6,BRASS),w_)
    for u in (-1,1):   # rolled side edges
        side=[pt(s0+(s1-s0)*t-.028*t,u*(1.75 if s0<0 else 1.55 if s0<.05 else 1.40),r0+(r1-r0)*math.sin(t*math.pi/2)+.006) for t in (i/8 for i in range(9))]
        add(kit.tube('sideroll',side,.0046,6,IRON),w_)
mc=pt(.038,-.78,.118); mn=(mc-(S+ax_p*.038)).normalized()
ms=ax_p.cross(mn).normalized(); mu=mn.cross(ms).normalized()
ringm=[mc+(ms*math.cos(a)+mu*math.sin(a))*.024+mn*.002 for a in (i/20*2*math.pi for i in range(20))]
add(kit.tube('medrim',ringm,.0042,6,BRASS,closed_path=True),W_UP)
add(kit.sphere('medboss',mc+mn*.001,.012,BRASS,(1,1,1),10),W_UP)
arm_d=(AE-S).normalized()
for t_,wd in ((.17,.0105),):
    c_=S.lerp(AE,t_+.25)
    ring=kit.ring_around(skin_tree,c_,arm_d,36,.006,.12)
    add(band('armstrap',ring,arm_d,wd*2),{'upperarm_l':1})
    f=min(ring,key=lambda q:q.y-q.x*.6); buckle(f+(f-c_).normalized()*.004,f-c_,(f-c_).cross(arm_d),.026,.030,{'upperarm_l':1})
    for sg in (-1,1):   # two thongs running up under the lower lame
        q=min(ring,key=lambda q:abs((q-c_).normalized().y-sg*.7)-(q-c_).normalized().z)
        top=pt(.115,sg*.9,.092)
        add(kit.tube('thong',[q,q.lerp(top,.5)+(q-c_).normalized()*.012,top],[.0048,.0042,.0048],6,STRAP,flat=.5),{'upperarm_l':1})

# boots: welted sole and heel block, iron toe cap, turned cuff, instep strap
from mathutils.geometry import convex_hull_2d
for bi,side in enumerate('lr'):
    bo=boots[bi]; co=[v.co.copy() for v in bo.data.vertices]
    low=[c for c in co if c.z<.035]
    hull=[low[i] for i in convex_hull_2d([(c.x,c.y) for c in low])]
    cen=sum((Vector((c.x,c.y,0)) for c in hull),Vector())/len(hull)
    path=[]
    for a_,b_ in zip(hull,hull[1:]+hull[:1]):
        k=max(1,int((b_-a_).length/.012))
        for i in range(k):
            q=a_.lerp(b_,i/k); path.append(Vector((q.x,q.y,0)))
    def ringz(z,grow): return [p+(p-cen).normalized()*grow+Vector((0,0,z)) for p in path]
    y_min=min(p.y for p in path); y_max=max(p.y for p in path); heel_y=y_max-(y_max-y_min)*.30
    def put(o): kit.transfer_weights(o,body); HW.append(o)
    so=kit.loft('sole',[ringz(0,.004),ringz(.006,.008),ringz(.017,.008),ringz(.022,.002)],True,STRAP,cap=True); put(so)
    put(kit.tube('welt',ringz(.0225,.0055),.0032,6,LEATHER,closed_path=True))
    for i in range(0,len(path),3): put(kit.sphere('nail',ringz(.010,.0085)[i],.0026,IRON,(1,1,1),6))
    # toe cap follows the boot surface
    cap_o=kit.dup(bo,f'toecap_{side}'); limit=y_min+(y_max-y_min)*.27
    kit.clip(cap_o,(0,limit,.03),(0,1,.35)); kit.clip(cap_o,(0,limit,.021),(0,0,-1))
    if len(cap_o.data.polygons):
        kit.offset(cap_o,.0045); kit.set_kind(cap_o,IRON); HW.append(cap_o)
        arc=kit.ring_around(kit.bvh([bo]),Vector((cen.x,limit,.04)),Vector((0,1,.35)).normalized(),32,.0062,.1)
        arc=[Vector((q.x,q.y,max(q.z,.022))) for q in arc]
        put(kit.tube('toeband',arc,.0042,6,BRASS,closed_path=True))
    K=J[f'calf_{side}'][0]; A=J[f'foot_{side}'][0]; d=(A-K).normalized(); bt=kit.bvh([bo])
    cuff=[kit.ring_around(bt,K.lerp(A,t),d,40,pad,.13) for t,pad in ((.19,.005),(.215,.016),(.27,.013),(.285,.005))]
    o=kit.loft('cuff',cuff,True,LEATHER); kit.thicken(o,.004,0,.001); add(o,{f'calf_{side}':1})
    add(kit.tube('cuffroll',cuff[1],.0042,6,STRAP,closed_path=True),{f'calf_{side}':1})
    # instep strap over the arch
    fc=Vector((cen.x,y_min+(y_max-y_min)*.52,.045))
    ring=kit.ring_around(bt,fc,Vector((0,1,-.25)).normalized(),32,.0045,.11)
    ring=[Vector((q.x,q.y,max(q.z,.022))) for q in ring]
    put(band('instep',ring,Vector((0,1,-.25)),.015))
    top=max(ring,key=lambda q:q.z+(q.x-cen.x)*(1 if side=='l' else -1)*.8)
    k=len(HW); nr=(top-fc).normalized(); buckle(top+nr*.002,nr,nr.cross(Vector((0,1,0))),.024,.026,None)
    for o in HW[k:]: kit.transfer_weights(o,body)
# claws on fingertips
for side in 'lr':
    palm_n=None
    for fg in ('thumb','index','middle','ring','pinky'):
        h,t=J[f'{fg}_03_{side}']; d=(t-h).normalized()
        down=Vector((0,0,-1)); down=(down-d*down.dot(d)).normalized()
        hit=skin_tree.ray_cast(t+d*.05,-d)[0] or t
        if (hit-t).length>.03: hit=t
        base_=hit-d*.012-down*.003
        o=kit.tube('claw',[base_,base_+d*.014-down*.001,base_+d*.027+down*.004,base_+d*.035+down*.012],[.0058,.0048,.0026,.0003],7,CLAW)
        add(o,{f'{fg}_03_{side}':1})

# ---- coat tails (split skirt) driven by six cloth chains, plus front tabard
top_z=waist-.015; NT=6
def tail_panel(a0,a1,name,hem,nu,kind=COAT):
    tt=kit.bvh([body,breeches,belt]+boots+[o for o in HW if o.name.startswith(('greave','poleyn','legstrap'))])
    m=22; rings=[]
    for j in range(m):
        t=j/(m-1); row=[]
        for i in range(nu):
            u=i/(nu-1); a=a0+(a1-a0)*u
            p0,d=radial(belt_tree,top_z,a,-.004)
            hz=hem+.075*abs(noise.noise(Vector((a*4.1,hem*3,.3))))+(.07 if (i%3==0 and j==m-1) else 0)-(.05 if i%5==2 and j==m-1 else 0)
            z=top_z+(hz-top_z)*t
            flare=.15*t**1.2+.028*math.sin(a*11+nz((a,t,2),2)*2)*t+.012*math.sin(a*23)*t*t
            flare+=.012*math.sin(min(t*2,1)*math.pi/2)
            # keep clear of legs
            q=p0+d*flare; q.z=z
            for rr in range(8):
                h=tt.find_nearest(q)
                if h[0] is not None and .02<t<.99 and (q-h[0]).length<.05 and (q-p0).dot(d)>-1: q=q+d*.012
                else: break
            row.append(q)
        rings.append(row)
    for _ in range(5):   # relax the cloth so it hangs instead of hugging
        rings=[rings[0]]+[[b.lerp((a+c)/2,.6) if ((a+c)/2-Vector((0,0,0))).xy.length+.001>0 else b for a,b,c in zip(x,y,z)] for x,y,z in zip(rings,rings[1:],rings[2:])]+[rings[-1]]
    for i in range(nu):   # hem follows the row above, no stray spikes
        a_,b_=rings[-3][i],rings[-2][i]; z=rings[-1][i].z
        rings[-1][i]=Vector((b_.x+(b_.x-a_.x)*.5,b_.y+(b_.y-a_.y)*.5,z))
    o=kit.loft(name,rings,False,kind); kit.thicken(o,.0055,0); HW.append(o); return o
tailL=tail_panel(.62,3.11,'tailL',.33,30)
tailR=tail_panel(3.17,2*math.pi-.62,'tailR',.36,30)
# tabard
def tabard():
    m=16; nu=11; rings=[]
    for j in range(m):
        t=j/(m-1); row=[]
        for i in range(nu):
            u=i/(nu-1)*2-1
            z=top_z+(.66-top_z)*t - (.085*(1-abs(u)) if j==m-1 else 0)
            x=u*(.082-.018*t)
            h=cloth_tree.ray_cast(Vector((x,-.6,max(z,knee+.05))),Vector((0,1,0)))[0]
            y=(h.y if h is not None else -.12)
            base_y=radial(belt_tree,top_z,0)[0].y
            y=min(y-.02, base_y-.012-.055*t)
            row.append(Vector((x,y+.008*math.sin(u*7)*t,z)))
        rings.append(row)
    o=kit.loft('tabard',rings,False,CRIMSON); kit.thicken(o,.006,0); HW.append(o)
    for col_ in (0,nu-1): add_edge=kit.tube('tabedge',[r[col_] for r in rings],.0045,6,BRASS); HW.append(add_edge)
    return o,HW[-2],HW[-1]
tab,te1,te2=tabard()

# cloth chain bones
def chain_bones():
    out=[]
    angs=[1.05,2.0,2.85,2*math.pi-2.85,2*math.pi-2.0,2*math.pi-1.05]
    for k,a in enumerate(angs):
        p0,d=radial(belt_tree,top_z,a,0)
        zs=[top_z-.02,top_z-.25,top_z-.47,top_z-.68]
        pts=[]
        for i,z in enumerate(zs):
            t=(top_z-z)/(top_z-.34); q=p0+d*(.165*t**1.15+.03*min(1,t*3)); q.z=z; pts.append(q)
        out.append((a,pts))
    fy=radial(belt_tree,top_z,0)[0].y-.02
    out.append((0,[Vector((0,fy,top_z-.02)),Vector((0,fy-.025,top_z-.2)),Vector((0,fy-.045,top_z-.38)),Vector((0,fy-.06,top_z-.55))]))
    return out
CH=chain_bones()
def cloth_weights(o,chains):
    o.vertex_groups.clear()
    cy=J['spine_01'][0].y
    for v in o.data.vertices:
        c=v.co
        a=math.atan2(c.x,-(c.y-cy))%(2*math.pi)
        cand=sorted(((abs(CH[k][0]-a),k) for k in chains))[:2]
        ws=[(1/(d+.08)**2,k) for d,k in cand]; s=sum(w for w,_ in ws)
        drop=top_z-c.z
        acc={}
        hipw=max(0,1-drop/.14)
        if hipw>0: acc['pelvis']=hipw
        seg=max(0,min(2.999,drop/.225-.3)); j=int(seg); f=seg-j
        for w,k in ws:
            w=w/s*(1-hipw)
            if j==0 and drop/.225<.3+1e-6: f=0
            for jj,ww in ((j,1-max(0,f-.5)),(min(2,j+1),max(0,f-.5))):
                n=f'cloth_{k}_{jj}'; acc[n]=acc.get(n,0)+w*ww
        for n,w in acc.items():
            g=o.vertex_groups.get(n) or o.vertex_groups.new(name=n); g.add([v.index],w,'REPLACE')
cloth_weights(tailL,[0,1,2]); cloth_weights(tailR,[3,4,5])
for o in (tab,te1,te2): cloth_weights(o,[6])

# ---------- head: eyes, teeth, fangs ----------
eyes=[part('eye_'+s,F[f'helper-{s}-eye'],EYE) for s in 'lr']
for e in eyes: kit.subsurf(e,1); kit.rigid(e,{'head':1})
teeth=[part(n,F[f'helper-{n}-teeth'],TOOTH) for n in ('upper','lower')]
for t in teeth: kit.rigid(t,{'head':1})
ut=teeth[0].data.vertices
zmin=min(v.co.z for v in ut); fy_=min(v.co.y for v in ut)
for sx in (-1,1):
    cands=[v.co for v in ut if abs(v.co.x-sx*.0125)<.004 and v.co.y<fy_+.014]
    if cands:
        c=min(cands,key=lambda p:p.z)
        o=kit.tube('fang',[c+Vector((0,.001,.004)),c+Vector((0,-.0008,-.004)),c+Vector((0,0,-.0115))],[.0028,.0017,.0001],6,TOOTH); kit.rigid(o,{'head':1}); teeth.append(o)

# ---------- hair ----------
exec(open(f'{ROOT}/src/hair.py').read())

# ---------- sword "Mercy": headsman's blade, no point ----------
def sword():
    parts=[]
    def blade_ring(z,w,t,full):
        return [Vector((x*w,y*t,z)) for x,y in ((1,0),(.72,.75),(.34,1),(.16,1-full),(0,1-full*1.3),(-.16,1-full),(-.34,1),(-.72,.75),(-1,0),(-.72,-.75),(-.34,-1),(-.16,-(1-full)),(0,-(1-full*1.3)),(.16,-(1-full)),(.34,-1),(.72,-.75))]
    prof=[(.135,.036,.0075,0),(.17,.047,.0075,0),(.21,.048,.0072,.55),(.55,.052,.0067,.55),(.82,.056,.0062,.55),(.86,.058,.0061,0),(1.02,.062,.0056,0),(1.055,.058,.0048,0),(1.062,.030,.0036,0)]
    rings=[blade_ring(z,w*1.16,t*1.25,f) for z,w,t,f in prof]
    b=kit.loft('blade',rings,True,STEEL,cap=True)
    for p in b.data.polygons: p.use_smooth=False
    parts.append(b)
    parts.append(kit.tube('guard',[(-.165,0,.092),(-.11,0,.122),(-.05,0,.132),(.05,0,.132),(.11,0,.122),(.165,0,.092)],[.008,.012,.017,.017,.012,.008],10,IRON,flat=.62,up=Vector((0,1,0))))
    for sx in (-1,1): parts.append(kit.sphere('gk',(sx*.168,0,.089),.015,BRASS))
    parts.append(kit.sphere('collar',(0,0,.133),.026,BRASS,(1.1,.8,.8),12))
    zz=[.125-i*.0125 for i in range(24)]
    parts.append(kit.tube('grip',[(0,0,z) for z in zz],[.0165+(.0022 if i%2 else 0)+.002*math.sin(i/23*math.pi) for i in range(24)],14,STRAP,flat=.82))
    parts.append(kit.tube('pring',[(math.cos(a)*.034,0,-.195+math.sin(a)*.034) for a in (i/20*2*math.pi for i in range(20))],.0115,8,IRON,closed_path=True))
    parts.append(kit.tube('pneck',[(0,0,-.155),(0,0,-.175)],[.019,.015],10,BRASS))
    parts.append(kit.sphere('pgem',(0,0,-.195),.020,CRIMSON,(1,.55,1),10))
    o=kit.join(parts,'sword'); return o
sw=sword()
# rest placement: in the right hand
hh,ht=J['hand_r']; mid=J['middle_01_r'][0]; idx=J['index_01_r'][0]; pk=J['pinky_01_r'][0]
across=(idx-pk).normalized()           # grip axis runs across the palm
fdir=(mid-hh).normalized()
palm=fdir.cross(across).normalized()
if palm.z>0: palm=-palm
grip=hh.lerp(mid,.74)+palm*.023
zax=across; xax=fdir; yax=zax.cross(xax).normalized(); xax=yax.cross(zax)
M=Matrix((xax,yax,zax)).transposed().to_4x4(); M.translation=grip-zax*.045
sw.data.transform(M); kit.rigid(sw,{'weapon':1})

# ---------- assemble ----------
# drop body faces that are always covered
def covered(fc,dl):
    c=fc.calc_center_median()
    if kit.bone_weight(body,fc,dl,ARMS)>.3: return False
    return c.z<waist-.015 and c.z>-1
kit.keep(body,lambda f,d:not covered(f,d))
kit.subsurf(body,1)
skin=[body]
outfit=[breeches,coatL,coatR,belt,wraps,glove]+boots+HW
outfit=kit.join(outfit,'outfit')
hair=kit.join(hairobjs,'hair')
eyes=kit.join(eyes,'eyes'); teeth=kit.join(teeth,'teeth')

# ---------- armature ----------
arm=bpy.data.armatures.new('rig'); ao=kit.link(bpy.data.objects.new('Sevran',arm))
bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
E_={}
for b,d in rigdef.items():
    e=arm.edit_bones.new(b); e.head,e.tail=J[b]; e.roll=d['roll']; E_[b]=e
for b,d in rigdef.items():
    if d['parent']: E_[b].parent=E_[d['parent']]
e=arm.edit_bones.new('weapon'); e.head=grip; e.tail=grip+zax*.2; e.parent=E_['hand_r']
for k,(a,pts) in enumerate(CH):
    par=E_['pelvis']
    for j in range(3):
        e=arm.edit_bones.new(f'cloth_{k}_{j}'); e.head=pts[j]; e.tail=pts[j+1]; e.parent=par; par=e
bpy.ops.object.mode_set(mode='OBJECT')
for o in (body,outfit,hair,eyes,teeth,sw):
    o.parent=ao; m=o.modifiers.new('arm','ARMATURE'); m.object=ao
# normalise weights
for o in (body,outfit,hair,eyes,teeth,sw):
    for v in o.data.vertices:
        gs=sorted(v.groups,key=lambda g:-g.weight)
        keep_=[(g.group,g.weight) for g in gs[:4]]; drop=[g.group for g in gs[4:]]
        s=sum(w for _,w in keep_)
        for gi in drop: o.vertex_groups[gi].remove([v.index])
        if s>0:
            for gi,w in keep_: o.vertex_groups[gi].add([v.index],w/s,'REPLACE')
        else: o.vertex_groups.get('head' if o is hair else 'pelvis') or o.vertex_groups.new(name='pelvis'); 
json.dump({'eye_l':list(eye_l),'eye_r':list(eye_r),'H':H,'waist':waist,'neck':neck.z,'chest':chest_z,
    'heart':[.036,-.14,chest_z+.105],'joints':{b:[list(J[b][0]),list(J[b][1])] for b in J}},open(f'{ROOT}/out/sevran_meta.json','w'))
bpy.ops.wm.save_as_mainfile(filepath=f'{ROOT}/out/sevran_build.blend')
for o in (body,outfit,hair,eyes,teeth,sw): print(o.name,len(o.data.vertices),sum(len(p.vertices)-2 for p in o.data.polygons))
