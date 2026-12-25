import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
"""The Tithe Warden: the Church's blood collector. Head is a separate object so it can come off."""
import sys,math,json,numpy as np,bpy,bmesh,random
exec(open(f'{ROOT}/src/sevran.py').read().split("# ---- breeches")[0]
     .replace("base.morphed()","base.morphed()" ).replace("import base,studio,kit","""import base,studio,kit
base.MACRO=[('macrodetails/caucasian-male-young',1.0),('macrodetails/universal-male-young-averagemuscle-averageweight',.4),('macrodetails/universal-male-young-maxmuscle-averageweight',.5)]
base.BODY=[]
base.FACE=[('chin/chin-width-incr',.5),('nose/nose-volume-incr',.5),('nose/nose-width2-incr',.4),('mouth/mouth-angles-down',.5),('head/head-square',.4),('eyebrows/eyebrows-angle-down',.3),('head/head-age-incr',.5)]"""))
nz=lambda c,s:noise.noise(Vector(c)*s)
chest_z=J['spine_03'][0].z
nz_=nz
def cloth(name,pred,planes,thick,kind,folds=None):
    o=kit.dup(body,name); kit.set_kind(o,kind); kit.keep(o,pred)
    for pt,n in planes: kit.clip(o,Vector(pt),Vector(n).normalized())
    kit.offset(o,thick,folds); kit.rim(o,.012); kit.subsurf(o,1); return o
armw=lambda f,d:kit.bone_weight(body,f,d,ARMS)
legs=cloth('breeches',lambda f,d:armw(f,d)<.3 and ankle+.2<f.calc_center_median().z<waist+.1,
    [((0,0,waist+.02),(0,0,1)),((0,0,ankle+.2),(0,0,-1))],.009,BREECH,lambda c:nz(c,16)*.004)
gam=cloth('gambeson',lambda f,d:waist-.1<f.calc_center_median().z<neck.z+.08 or armw(f,d)>.4 and f.calc_center_median().z>waist-.3,
    [((0,0,waist-.03),(0,0,-1))]+[((J[f'hand_{s}'][0].lerp(J[f'lowerarm_{s}'][0],.12)),(J[f'hand_{s}'][0]-J[f'lowerarm_{s}'][0])) for s in 'lr']+[((0,0,neck.z+.045),(0,0,1))],
    .016,WRAP,lambda c:.005*abs(math.sin(c.x*75+nz(c,6)))+nz(c,14)*.002)
LEATHER_=LEATHER
exec(open(f'{ROOT}/src/sevran.py').read().split('# ---- boots')[1].split("boots=[boot(1,'l'),boot(-1,'r')]")[0].split('\n',1)[1])
boots_=[boot(1,'l'),boot(-1,'r')]
HW=[]
def add(o,w): kit.rigid(o,w); HW.append(o); return o
tree=kit.bvh([body,gam,legs])
belt=cloth('belt',lambda f,d:armw(f,d)<.3 and waist-.1<f.calc_center_median().z<waist+.1,[((0,0,waist+.03),(0,0,1)),((0,0,waist-.03),(0,0,-1))],.03,STRAP)
def noarm(o):
    c=kit.dup(o,o.name+'_t'); kit.keep(c,lambda f,d:kit.bone_weight(c,f,d,ARMS)<.2); return c
_tmp=[noarm(body),noarm(gam),noarm(legs),noarm(belt)]
tree2=kit.bvh(_tmp)
for o_ in _tmp: bpy.data.objects.remove(o_)
cy=J['spine_01'][0].y
def radial(t,z,a):
    c=Vector((0,cy,z)); d=Vector((math.sin(a),-math.cos(a),0)); h=t.ray_cast(c+d*.6,-d)[0]
    return (h if h is not None else c+d*.17),d
def panel(name,a0,a1,z0,z1,flare,kind):
    rings=[]
    for j in range(14):
        t=j/13; row=[]
        for i in range(17):
            a=a0+(a1-a0)*i/16; p0,d=radial(tree2,z0,a)
            q=p0+d*(.004+flare*t+.012*math.sin(a*13)*t); q.z=z0+(z1-z0)*t-(.03*abs(nz_((a*5,1,1),1)) if j==13 else 0)
            h=tree2.find_nearest(q)
            if h[0] is not None and (q-h[0]).dot(h[1])<.02: q=h[0]+h[1]*.024
            row.append(q)
        rings.append(row)
    o=kit.loft(name,rings,False,kind); kit.thicken(o,.006,0); kit.transfer_weights(o,body); HW.append(o); return o
panel('skirtF',-.75,.75,waist,.62,.07,CRIMSON); panel('skirtB',math.pi-.8,math.pi+.8,waist,.66,.09,CRIMSON)
panel('skirtL',.8,math.pi-.85,waist,.82,.08,LEATHER); panel('skirtR',math.pi+.85,2*math.pi-.8,waist,.82,.08,LEATHER)
# chest tabard front and back
for front in (True,False):
    rings=[]
    for j in range(16):
        t=j/15; z=neck.z-.06+(waist-neck.z+.06)*t; row=[]
        for i in range(11):
            u=i/10*2-1; x=u*(.10+.02*t)
            d=Vector((0,1 if front else -1,0)); h=tree.ray_cast(Vector((x,0,z))-d*.6,d)[0]
            row.append((h-d*.012) if h is not None else Vector((x,-.12 if front else .1,z)))
        rings.append(row)
    for _ in range(3): rings=[[ (a+b*2+c)/4 for a,b,c in zip([r[0]]+r[:-1],r,r[1:]+[r[-1]])] for r in rings]
    o=kit.loft('tabard',rings,False,CRIMSON); kit.thicken(o,.006,0); kit.transfer_weights(o,body); HW.append(o)
# gorget + kettle helm (part of the head, so they leave together)
HEAD=[]
ez=eye_l.z; hy=(eye_l.y+headj.y)/2+.04
top=max(v.co.z for v in body.data.vertices)
def disc(z,rx,ry,y=0): return [Vector((math.cos(a)*rx,hy+y+math.sin(a)*ry,z)) for a in (i/40*2*math.pi for i in range(40))]
helm=kit.loft('helm',[disc(ez+.028,.175,.19),disc(ez+.045,.125,.142),disc(ez+.05,.103,.122),disc(ez+.085,.100,.119),disc(top+.004,.076,.090),disc(top+.028,.035,.042),disc(top+.034,.004,.005)],True,IRON)
kit.thicken(helm,.005,0,.0012); kit.rigid(helm,{'head':1}); HEAD.append(helm)
for r in (disc(ez+.029,.176,.191),disc(ez+.052,.105,.124)): 
    o=kit.tube('helmrim',r,.0055,8,IRON,closed_path=True); kit.rigid(o,{'head':1}); HEAD.append(o)
for k in range(12):
    a=k/12*2*math.pi; o=kit.sphere('riv',(math.cos(a)*.105,hy+math.sin(a)*.124,ez+.068),.0065,BRASS); kit.rigid(o,{'head':1}); HEAD.append(o)
# mace
def mace():
    a=[kit.tube('haft',[(0,0,-.12),(0,0,.52)],[.017,.017],10,STRAP),kit.sphere('mhead',(0,0,.56),.055,IRON,(1,1,1.15),14),kit.sphere('pom',(0,0,-.13),.025,BRASS)]
    for k in range(8):
        an=k/8*2*math.pi; d=Vector((math.cos(an),math.sin(an),0))
        a.append(kit.tube('spk',[Vector((0,0,.56))+d*.045,Vector((0,0,.56))+d*.095],[.016,.001],7,IRON))
    a.append(kit.tube('top',[(0,0,.6),(0,0,.66)],[.016,.001],7,IRON))
    return kit.join(a,'sword')
sw=mace()
hh=J['hand_r'][0]; mid=J['middle_01_r'][0]
across=(J['index_01_r'][0]-J['pinky_01_r'][0]).normalized(); fdir=(mid-hh).normalized(); palm=fdir.cross(across).normalized()
if palm.z>0: palm=-palm
grip=hh.lerp(mid,.72)+palm*.030; zax=across; xax=fdir; yax=zax.cross(xax).normalized(); xax=yax.cross(zax)
M_=Matrix((xax,yax,zax)).transposed().to_4x4(); M_.translation=grip
sw.data.transform(M_); kit.rigid(sw,{'weapon':1})
eyes=[part('eye_'+s,F[f'helper-{s}-eye'],EYE) for s in 'lr']
for e in eyes: kit.subsurf(e,1); kit.rigid(e,{'head':1})
teeth=[part(n,F[f'helper-{n}-teeth'],TOOTH) for n in ('upper','lower')]
for t in teeth: kit.rigid(t,{'head':1})
# covered skin goes; then the head is cut from the body at the throat
kit.keep(body,lambda f,d:f.calc_center_median().z>neck.z-.08 or armw(f,d)>.55)
cutz=neck.z+.055
head=kit.dup(body,'headmesh')
kit.clip(head,Vector((0,0,cutz)),Vector((0,0,-1))); kit.clip(body,Vector((0,0,cutz)),Vector((0,0,1)))
def stump(o,up):
    bm=bmesh.new(); bm.from_mesh(o.data)
    loop=[v.co.copy() for v in bm.verts if v.is_boundary and abs(v.co.z-cutz)<.003]; bm.free()
    c=sum(loop,Vector())/len(loop); loop.sort(key=lambda p:math.atan2(p.y-c.y,p.x-c.x))
    inner=[c.lerp(p,.6)+Vector((0,0,up*.006+nz(p,90)*.006)) for p in loop]
    core=[c.lerp(p,.22)+Vector((0,0,up*.018)) for p in loop]
    tip=[c+Vector((0,0,up*.004))]*len(loop)
    s=kit.loft('stump',[loop,inner,core,tip],True,SKIN); return s
st1=stump(body,1); st2=stump(head,-1)
for st in (st1,st2):
    st.data.attributes['kind'].data.foreach_set('value',[CLAW]*len(st.data.polygons))
kit.transfer_weights(st1,body)
kit.subsurf(body,1); kit.subsurf(head,1)
outfit=kit.join([legs,gam,belt]+boots_+HW+[st1],'outfit')
headgear=kit.join(HEAD,'headgear')
head=kit.join([head,st2],'headmesh'); kit.rigid(st2,{'head':1}) if False else None
eyes=kit.join(eyes,'eyes'); teeth=kit.join(teeth,'teeth')
exec(open(f'{ROOT}/src/sevran.py').read().split("# ---------- armature ----------")[1].split("for k,(a,pts) in enumerate(CH)")[0].replace("kit.link(bpy.data.objects.new('Sevran',arm))","kit.link(bpy.data.objects.new('Warden',arm))"))
bpy.ops.object.mode_set(mode='OBJECT')
objs=(body,head,headgear,outfit,eyes,teeth,sw)
for o in objs:
    o.parent=ao; m=o.modifiers.new('arm','ARMATURE'); m.object=ao
    for v in o.data.vertices:
        gs=sorted(v.groups,key=lambda g:-g.weight); keep_=[(g.group,g.weight) for g in gs[:4]]; drop=[g.group for g in gs[4:]]
        s=sum(w for _,w in keep_)
        for gi in drop: o.vertex_groups[gi].remove([v.index])
        if s>0:
            for gi,w in keep_: o.vertex_groups[gi].add([v.index],w/s,'REPLACE')
H=max(v.co.z for v in head.data.vertices)
json.dump({'eye_l':list(eye_l),'eye_r':list(eye_r),'H':H,'waist':waist,'neck':neck.z,'chest':chest_z,'heart':[.07,-.14,chest_z+.07],
  'cut':cutz,'joints':{b:[list(J[b][0]),list(J[b][1])] for b in J}},open(f'{ROOT}/out/warden_meta.json','w'))
bpy.ops.wm.save_as_mainfile(filepath=f'{ROOT}/out/warden_build.blend')
print('warden',sum(len(o.data.vertices) for o in objs))
