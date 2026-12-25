# executed inside sevran.py : ribbon-lock hair, long, swept back, with a widow's peak
rng=random.Random(11)
hbody=kit.bvh([body]); collide=kit.bvh([body,coatL,coatR]+[o for o in HW if o.name.startswith(('gorget','colrim'))])
ez=eye_l.z
head_c=Vector((0,(eye_l.y+headj.y)/2+.035,ez+.015))
def hairline(c):
    # z above which the scalp grows hair, as a function of azimuth (0=front)
    a=abs(math.atan2(c.x,-(c.y-head_c.y)))
    peak=-.007*math.exp(-(a/.16)**2)
    keys=[(0,ez+.085),(.45,ez+.092),(.8,ez+.072),(1.15,ez+.035),(1.45,ez+.028),(1.9,ez+.02),(2.3,ez-.055),(3.15,ez-.075)]
    for (a0,z0),(a1,z1) in zip(keys,keys[1:]):
        if a0<=a<=a1: return z0+(z1-z0)*(a-a0)/(a1-a0)+peak
    return ez
bm=bmesh.new(); bm.from_mesh(body.data)
scalp=[f for f in bm.faces if f.calc_center_median().z>hairline(f.calc_center_median()) and f.calc_center_median().z>ez-.09 and abs(f.calc_center_median().x)<.12]
tris=[]
for f in scalp:
    vs=[v.co.copy() for v in f.verts]
    for i in range(1,len(vs)-1):
        ar=(vs[i]-vs[0]).cross(vs[i+1]-vs[0]).length/2
        tris.append((ar,vs[0],vs[i],vs[i+1],f.normal.copy()))
tot=sum(t[0] for t in tris)
def sample():
    r=rng.random()*tot
    for t in tris:
        r-=t[0]
        if r<=0: break
    a,b=rng.random(),rng.random()
    if a+b>1: a,b=1-a,1-b
    return t[1]+(t[2]-t[1])*a+(t[3]-t[1])*b, t[4]
# skull cap under the locks so there is never a bald gap
capV=[];capF=[];idx={}
for f in scalp:
    if f.calc_center_median().z<hairline(f.calc_center_median())+.030: continue
    q=[]
    for v in f.verts:
        if v.index not in idx: idx[v.index]=len(capV); capV.append(v.co+v.normal*(.0030 if v.co.z>hairline(v.co)+.010 else .0009))
        q.append(idx[v.index])
    capF.append(q)
# relax the cap's outline so no polygon staircase can show at the temples
edges={}
for q in capF:
    for a_,b_ in zip(q,q[1:]+q[:1]): edges[frozenset((a_,b_))]=edges.get(frozenset((a_,b_)),0)+1
ring={}
for e,c in edges.items():
    if c==1:
        a_,b_=tuple(e); ring.setdefault(a_,[]).append(b_); ring.setdefault(b_,[]).append(a_)
for it in range(14):
    moved={v:capV[v]*.4+sum((capV[n] for n in nb),Vector())/len(nb)*.6 for v,nb in ring.items()}
    for v,c in moved.items():
        h=hbody.find_nearest(c); capV[v]=h[0]+h[1]*.0008
cap=kit.mesh_obj('haircap',capV,capF,uvs=[[(.10+v.x*.5,.66+(v.z-ez)*.4) for v in (capV[i] for i in f)] for f in capF],mat=HAIR)
kit.subsurf(cap,1); kit.rigid(cap,{'head':1})
bm.free()
hairobjs=[cap]
SEG=16
_ev=[v.co for v in body.data.vertices if abs(v.co.z-(eye_l.z-.012))<.04 and abs(v.co.y-headj.y)<.06 and v.co.x>.06]
_tip=max(_ev,key=lambda c:c.x); ear_c=Vector((_tip.x-.006,_tip.y,_tip.z))
skull_top=max(v.co.z for v in body.data.vertices)
def lock(p0,n0,length,width,lift,streak,face_lock=False,col=0,kids=6):
    front=max(0,-(p0.y-head_c.y)/.09)
    flow=Vector((p0.x*3.5 ,.9,-.35))
    if face_lock: flow=Vector((p0.x*6,-.25,-.55))
    if not face_lock and front>.45:          # combed hard back off the forehead
        flow=Vector((p0.x*5.0,1.0,.05))
    d=(flow-n0*flow.dot(n0)).normalized()
    d=(d+n0*.14*lift*(1-front*.7)).normalized()
    p=p0+n0*.004; pts=[p.copy()]; step=length/SEG
    phase=rng.random()*6.28; wav=rng.uniform(.02,.07)
    for i in range(SEG):
        t=(i+1)/SEG
        d=d+Vector((0,.03 if not face_lock else -.02,-.30*t-.10))
        d+=Vector((math.sin(phase+t*7)*wav,math.cos(phase*1.7+t*5)*wav*.6,0))
        d.normalize()
        p=p+d*step
        for it in range(2):
            h=collide.find_nearest(p)
            want=.005+lift*.013*math.sin(min(1,t*1.6)*math.pi*.5)+col*.004
            out=(p-h[0]); s=out.dot(h[1])
            if s<want and out.length<.09:
                p=h[0]+h[1]*want
        d=(p-pts[-1]).normalized()
        pts.append(p.copy())
    if length<.12:   # root strands lie flat on the skin
        for i,q in enumerate(pts):
            h=hbody.find_nearest(q); pts[i]=h[0]+h[1]*(.0016+.0022*i/SEG)
        if any(((Vector((abs(q.x),q.y,q.z))-ear_c).length<.045) for q in pts): return
    if max(q.z for q in pts)>skull_top+.022: return
    if length<.12: spread=0
    # one guide becomes a clump of narrow strand cards that draw together towards the tip
    nrm=[]; 
    for i,p in enumerate(pts):
        h=collide.find_nearest(p); n=(p-h[0]).normalized() if (p-h[0]).length>1e-4 else h[1]
        if n.dot(h[1])<0: n=h[1]
        nrm.append(n)
    spread=(.0035 if face_lock else .010)
    for k in range(kids):
        off=rng.uniform(-1,1); lift_k=rng.uniform(-.25,1); cut=1.0 if k==0 else rng.uniform(.68,1.06)
        ph=rng.random()*6.28; fz=rng.uniform(.0008,.0032); tw=rng.uniform(-.6,.6)
        cp=[]
        for i in range(SEG+1):
            t=i/SEG; f=min(SEG-1e-6,t*cut*SEG) if cut<=1 else t*SEG
            j=int(min(f,SEG-1)); u=f-j
            g=pts[j].lerp(pts[j+1],u)
            if cut>1 and t>.8: g=g+(pts[SEG]-pts[SEG-1])*(cut-1)*SEG*(t-.8)*5
            tg=(pts[j+1]-pts[j]).normalized(); n=nrm[j]; sd=tg.cross(n).normalized()
            gather=1-.82*t**1.6
            q=g+sd*off*spread*(.35+.65*min(1,t*4))*gather+n*lift_k*spread*.45*gather
            q+=sd*math.sin(ph+t*11)*fz*t+n*math.cos(ph+t*8)*fz*.6*t
            h=collide.find_nearest(q); o_=q-h[0]
            if o_.dot(h[1])<.0035 and o_.length<.09: q=h[0]+h[1]*(.0035+.0015*max(0,lift_k))
            cp.append(q)
        if any(((Vector((abs(q.x),q.y,q.z))-ear_c).length<.029) for q in cp): continue   # ears stay proud of the hair
        w0=width*rng.uniform(.45,.8)
        L=[];M=[];R=[]
        for i,p in enumerate(cp):
            t=i/SEG
            tg=(cp[min(i+1,SEG)]-cp[max(i-1,0)]).normalized()
            j=int(min(t*cut,1)*SEG); n=nrm[j]
            side=tg.cross(n).normalized()
            side=(side*math.cos(tw)+n*math.sin(tw)*min(1,t*3)).normalized()
            w=w0*(.45+.55*min(1,t*6))*(1-t**1.7*.88)
            L.append(p+side*w/2); M.append(p+n*w*.28); R.append(p-side*w/2)
        card(L,M,R,streak)
def card(L,M,R,streak):
    o=kit.loft('lock',[L,M,R],False,HAIR)
    me=o.data; uv=me.uv_layers.new(name='UVMap')
    u0=(2 if streak else rng.choice((0,1,3)))/4
    flip=rng.random()<.5
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi=me.loops[li].vertex_index; row,i=divmod(vi,SEG+1)
            if flip: row=2-row
            uv.data[li].uv=(u0+.008+row*.117, 1-i/SEG)
    # shade the whole head of hair as one volume instead of hundreds of flat strips
    ns=[]
    for vi,v in enumerate(me.vertices):
        out=Vector((v.co.x,v.co.y-head_c.y,max(0,v.co.z-head_c.z)+.015)).normalized()
        ns.append((out*.75+me.vertex_normals[vi].vector*(1 if me.vertex_normals[vi].vector.dot(out)>0 else -1)*.25).normalized())
    for poly in me.polygons: poly.use_smooth=True
    me.normals_split_custom_set_from_vertices(ns)
    # weights: scalp end follows the head, long ends ease onto the upper back
    hg=o.vertex_groups.new(name='head'); ng=o.vertex_groups.new(name='neck_01'); sg=o.vertex_groups.new(name='spine_03')
    for vi,v in enumerate(me.vertices):
        z=v.co.z
        k=max(0,min(1,(headj.z+.02-z)/.20)); s=max(0,min(1,(neck.z+.02-z)/.14))
        hw=1-k; sw_=k*s; nw=k*(1-s)
        for g,w in ((hg,hw),(ng,nw),(sg,sw_)):
            if w>0: g.add([vi],w,'REPLACE')
    hairobjs.append(o)
for i in range(150):
    p,n=sample()
    a=abs(math.atan2(p.x,-(p.y-head_c.y)))
    layer=rng.random()
    L=rng.uniform(.24,.40)+(.05 if a>2 else 0)
    if a<.9 and p.z<ez+.12: L=rng.uniform(.3,.42)
    lock(p,n,L,rng.uniform(.012,.022),layer,streak=(abs(p.x-.036)<.0065 and p.y<head_c.y-.02),col=layer)
# two loose locks framing the face
for sx in (-1,1):
    for k in range(2):
        h=hbody.ray_cast(Vector((sx*(.040+k*.006),-.6,ez+.088-k*.004)),Vector((0,1,0)))
        if h[0] is not None: lock(h[0],h[1],rng.uniform(.17,.26),.009,.7,False,face_lock=True,kids=4)
# short root strands combed along the hairline, so it frays into the skin instead of ending in an edge
n_=0; tries=0
while n_<260 and tries<20000:
    tries+=1; p,n=sample()
    if not (.001<p.z-hairline(p)<.026) or p.z<ez-.03: continue
    n_+=1
    lock(p,n,rng.uniform(.05,.11),rng.uniform(.006,.009),.15,False,col=0,kids=1)
# stray hairs that break the silhouette
for i in range(70):
    p,n=sample()
    if abs(p.x)>.045 and p.z<ez+.06: continue
    lock(p,n,rng.uniform(.16,.34),.0035,rng.uniform(.6,1.0),False,col=1,kids=1)
# painted eyebrows as short lifted slivers
for sx,e in ((1,eye_l),(-1,eye_r)):
    for k in range(70):
        u=rng.random()
        x=e.x+sx*(-.022+u*.047); z=e.z+.0165+.006*math.sin(u*2.6)+.006*u+rng.uniform(-.0022,.0022)
        h=hbody.ray_cast(Vector((x,-.6,z)),Vector((0,1,0)))
        if h[0] is None: continue
        n=h[1]; p=h[0]+n*.0012
        d=Vector((sx,0,.45-u*.55)); d=(d-n*d.dot(n)).normalized(); s=d.cross(n).normalized()*.0009
        o=kit.mesh_obj('brow',[p+s,p-s,p+d*.012+n*.0012],[(0,1,2)],uvs=[[(.8,.5),(.82,.5),(.81,.1)]],mat=HAIR)
        kit.rigid(o,{'head':1}); hairobjs.append(o)
