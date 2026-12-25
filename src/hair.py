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
    if f.calc_center_median().z<hairline(f.calc_center_median())+.014: continue
    q=[]
    for v in f.verts:
        if v.index not in idx: idx[v.index]=len(capV); capV.append(v.co+v.normal*(.0030 if v.co.z>hairline(v.co)+.010 else .0009))
        q.append(idx[v.index])
    capF.append(q)
cap=kit.mesh_obj('haircap',capV,capF,uvs=[[(.10+v.x*.5,.66+(v.z-ez)*.4) for v in (capV[i] for i in f)] for f in capF],mat=HAIR)
kit.subsurf(cap,1); kit.rigid(cap,{'head':1})
bm.free()
hairobjs=[cap]
SEG=18
_ev=[v.co for v in body.data.vertices if abs(v.co.z-(eye_l.z-.012))<.04 and abs(v.co.y-headj.y)<.06 and v.co.x>.06]
_tip=max(_ev,key=lambda c:c.x); ear_c=Vector((_tip.x-.006,_tip.y,_tip.z))
skull_top=max(v.co.z for v in body.data.vertices)
def lock(p0,n0,length,width,lift,streak,face_lock=False,col=0):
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
    if max(q.z for q in pts)>skull_top+.022: return
    if any(((Vector((abs(q.x),q.y,q.z))-ear_c).length<.030) for q in pts): return      # ears stay proud of the hair
    L=[];M=[];R=[]
    for i,p in enumerate(pts):
        t=i/SEG
        tg=(pts[min(i+1,SEG)]-pts[max(i-1,0)]).normalized()
        h=collide.find_nearest(p); n=(p-h[0]).normalized() if (p-h[0]).length>1e-4 else h[1]
        if n.dot(h[1])<0: n=h[1]
        side=tg.cross(n).normalized()
        w=width*(.35+.65*min(1,t*6))*(1-t**2.2*.92)
        L.append(p+side*w/2); M.append(p+n*w*.22); R.append(p-side*w/2)
    o=kit.loft('lock',[L,M,R],False,HAIR)
    me=o.data; uv=me.uv_layers.new(name='UVMap')
    u0=(2 if streak else rng.choice((0,1,3)))/4
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi=me.loops[li].vertex_index; row,i=divmod(vi,SEG+1)
            uv.data[li].uv=(u0+.01+row*.115, 1-i/SEG)
    # weights: scalp end follows the head, long ends ease onto the upper back
    hg=o.vertex_groups.new(name='head'); ng=o.vertex_groups.new(name='neck_01'); sg=o.vertex_groups.new(name='spine_03')
    for vi,v in enumerate(me.vertices):
        z=v.co.z
        k=max(0,min(1,(headj.z+.02-z)/.20)); s=max(0,min(1,(neck.z+.02-z)/.14))
        hw=1-k; sw_=k*s; nw=k*(1-s)
        for g,w in ((hg,hw),(ng,nw),(sg,sw_)):
            if w>0: g.add([vi],w,'REPLACE')
    hairobjs.append(o)
for i in range(760):
    p,n=sample()
    a=abs(math.atan2(p.x,-(p.y-head_c.y)))
    layer=rng.random()
    L=rng.uniform(.24,.40)+(.05 if a>2 else 0)
    if a<.9 and p.z<ez+.12: L=rng.uniform(.3,.42)
    lock(p,n,L,rng.uniform(.012,.024),layer,streak=(abs(p.x-.036)<.0065 and p.y<head_c.y-.02),col=layer)
# two loose locks framing the face
for sx in (-1,1):
    for k in range(2):
        h=hbody.ray_cast(Vector((sx*(.040+k*.006),-.6,ez+.088-k*.004)),Vector((0,1,0)))
        if h[0] is not None: lock(h[0],h[1],rng.uniform(.17,.26),.008,.7,False,face_lock=True)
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
