"""Mesh toolkit for building the characters on top of the morphed base body."""
import bpy,bmesh,math,numpy as np,random
from mathutils import Vector,Matrix,noise
from mathutils.bvhtree import BVHTree

def link(o):
    bpy.context.scene.collection.objects.link(o); return o
def mesh_obj(name,verts,faces,uvs=None,mat=0,weights=None,smooth=True):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts],[],faces); me.update()
    for p in me.polygons: p.use_smooth=smooth
    o=link(bpy.data.objects.new(name,me))
    if uvs is not None:
        l=me.uv_layers.new(name='UVMap'); i=0
        for f,u in zip(me.polygons,uvs):
            for li,c in zip(f.loop_indices,u): l.data[li].uv=c
    a=me.attributes.new('kind','INT','FACE')
    for d in a.data: d.value=mat
    if weights:
        for vi,w in enumerate(weights):
            for b,x in w.items():
                g=o.vertex_groups.get(b) or o.vertex_groups.new(name=b); g.add([vi],x,'REPLACE')
    return o
def set_kind(o,k):
    for d in o.data.attributes['kind'].data: d.value=k
def dup(o,name):
    n=o.copy(); n.data=o.data.copy(); n.name=name; return link(n)
def edit(o,fn):
    bm=bmesh.new(); bm.from_mesh(o.data); fn(bm); bm.to_mesh(o.data); bm.free(); o.data.update()
def clip(o,point,normal):
    """Keep the half on the side the normal points AWAY from (crisp hem lines)."""
    def f(bm):
        g=bm.verts[:]+bm.edges[:]+bm.faces[:]
        bmesh.ops.bisect_plane(bm,geom=g,plane_co=point,plane_no=normal,clear_outer=True,clear_inner=False)
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    edit(o,f)
def keep(o,pred):
    def f(bm):
        dl=bm.verts.layers.deform.verify()
        bmesh.ops.delete(bm,geom=[fc for fc in bm.faces if not pred(fc,dl)],context='FACES')
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    edit(o,f)
def bone_weight(o,face,dl,names):
    idx={o.vertex_groups[n].index for n in names if n in o.vertex_groups}
    return sum(sum(w for g,w in v[dl].items() if g in idx) for v in face.verts)/len(face.verts)
def smooth_verts(o,sel,iters,f=.5):
    def fn(bm):
        vs=[v for v in bm.verts if sel(v.co)]
        for _ in range(iters):
            new=[v.co.lerp(sum((e.other_vert(v).co for e in v.link_edges),Vector())/len(v.link_edges),f) for v in vs]
            for v,c in zip(vs,new): v.co=c
    edit(o,fn)
def offset(o,amount,folds=None):
    def fn(bm):
        bm.normal_update()
        ns=[v.normal.copy() for v in bm.verts]
        for v,n in zip(bm.verts,ns):
            t=amount(v.co) if callable(amount) else amount
            if folds: t+=folds(v.co)
            v.co=v.co+n*t
    edit(o,fn)
def rim(o,depth):
    """Close every open border by turning it inward, so no garment edge floats."""
    def fn(bm):
        bm.normal_update()
        border=[e for e in bm.edges if e.is_boundary]
        nrm={v:v.normal.copy() for e in border for v in e.verts}
        r=bmesh.ops.extrude_edge_only(bm,edges=border)
        new=[g for g in r['geom'] if isinstance(g,bmesh.types.BMVert)]
        for v in new:
            # the extruded vert shares a position with its source
            best=min(nrm,key=lambda s:(s.co-v.co).length_squared)
            v.co=v.co-nrm[best]*depth
    edit(o,fn)
def subsurf(o,level=1):
    m=o.modifiers.new('s','SUBSURF'); m.levels=level; m.render_levels=level; m.boundary_smooth='PRESERVE_CORNERS'; apply(o)
def apply(o):
    dg=bpy.context.evaluated_depsgraph_get()
    me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg)
    old=o.data; o.modifiers.clear(); o.data=me
def bvh(objs):
    V=[];F=[]
    for o in objs:
        n=len(V); V+=[o.matrix_world@v.co for v in o.data.vertices]; F+=[[n+i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(V,F)
def transfer_weights(o,src,maxn=3):
    """Weights from the nearest points of the source mesh."""
    t=bvh([src]); names=[g.name for g in src.vertex_groups]
    sv=src.data.vertices
    for v in o.data.vertices:
        hit=t.find_nearest(v.co)
        poly=src.data.polygons[hit[2]]
        acc={}
        for i in poly.vertices:
            d=1/((sv[i].co-hit[0]).length+1e-4)
            for g in sv[i].groups: acc[g.group]=acc.get(g.group,0)+g.weight*d
        top=sorted(acc.items(),key=lambda x:-x[1])[:maxn+1]; s=sum(w for _,w in top) or 1
        for gi,w in top:
            g=o.vertex_groups.get(names[gi]) or o.vertex_groups.new(name=names[gi]); g.add([v.index],w/s,'REPLACE')
def rigid(o,weights):
    o.vertex_groups.clear()
    for b,w in weights.items():
        o.vertex_groups.new(name=b).add(list(range(len(o.data.vertices))),w,'REPLACE')
    return o

# ---------- procedural hard-surface pieces ----------
def loft(name,rings,closed=True,kind=0,cap=False):
    n=len(rings[0]); V=[p for r in rings for p in r]; F=[]
    for j in range(len(rings)-1):
        for i in range(n if closed else n-1):
            a=j*n+i; b=j*n+(i+1)%n
            F.append((a,b,b+n,a+n))
    if cap:
        F.append(tuple(range(n))[::-1]); F.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
    return mesh_obj(name,V,F,mat=kind)
def thicken(o,t,offset=0.0,bevel=0.0):
    m=o.modifiers.new('t','SOLIDIFY'); m.thickness=t; m.offset=offset; m.use_even_offset=True; m.use_rim=True
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=2; b.limit_method='ANGLE'; b.angle_limit=math.radians(40)
    apply(o); return o
def tube(name,pts,radii,sides=8,kind=0,closed_path=False,flat=1.0,up=None):
    pts=[Vector(p) for p in pts]; rings=[]; prev=None
    N=len(pts)
    for i,p in enumerate(pts):
        a=pts[(i-1)%N] if (closed_path or i>0) else p
        b=pts[(i+1)%N] if (closed_path or i<N-1) else p
        t=(b-a).normalized()
        if prev is None:
            ref=up or (Vector((0,0,1)) if abs(t.z)<.9 else Vector((1,0,0)))
            u=t.cross(ref).normalized()
        else: u=(prev-t*prev.dot(t)).normalized()
        prev=u; w=t.cross(u).normalized()
        r=radii[i] if hasattr(radii,'__len__') else radii
        rings.append([p+(u*math.cos(k*2*math.pi/sides)+w*math.sin(k*2*math.pi/sides)*flat)*r for k in range(sides)])
    if closed_path: rings.append(rings[0])
    return loft(name,rings,True,kind,cap=not closed_path)
def sphere(name,c,r,kind=0,sq=(1,1,1),seg=8):
    rings=[]
    for j in range(seg//2+1):
        th=math.pi*(j/(seg//2))*.999+1e-3
        rings.append([Vector(c)+Vector((math.sin(th)*math.cos(k*2*math.pi/seg)*sq[0],math.sin(th)*math.sin(k*2*math.pi/seg)*sq[1],-math.cos(th)*sq[2]))*r for k in range(seg)])
    return loft(name,rings,True,kind,cap=True)
def surface_point(tree,origin,direction):
    h=tree.ray_cast(Vector(origin),Vector(direction).normalized())
    return h[0],h[1]
def ring_around(tree,center,axis,n=48,pad=0.0,max_r=.6):
    """Cross-section of a limb/torso: rays fired outward from the axis."""
    axis=Vector(axis).normalized()
    u=axis.orthogonal().normalized(); v=axis.cross(u)
    out=[]
    for k in range(n):
        a=k*2*math.pi/n; d=u*math.cos(a)+v*math.sin(a)
        h=tree.ray_cast(Vector(center)+d*max_r,-d)
        r=(h[0]-Vector(center)).length if h[0] is not None and (h[0]-Vector(center)).dot(d)>0 else .06
        out.append((d,r))
    # soften spikes
    rs=[r for _,r in out]
    for _ in range(3): rs=[max(rs[i],(rs[i-1]+rs[(i+1)%n])/2) for i in range(n)]
    return [Vector(center)+d*(r+pad) for (d,_),r in zip(out,rs)]
def join(objs,name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.object.join(); objs[0].name=name; return objs[0]
