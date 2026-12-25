import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys,bpy,numpy as np,math
sys.path.insert(0,f'{ROOT}/src')
import base,studio
V,VT,F=base.morphed(); P=base.to_bl(V); z0=P[:13380,2].min(); P[:,2]-=z0
studio.reset()
def add(name,faces):
    used=sorted({i for f,_ in faces for i in f}); m={v:k for k,v in enumerate(used)}
    me=bpy.data.meshes.new(name); me.from_pydata(P[used].tolist(),[],[[m[i] for i in f] for f,_ in faces]); me.update()
    for p in me.polygons:p.use_smooth=True
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); o.data.materials.append(studio.mat((.5,.45,.42))); return o
for g in ('body','helper-l-eye','helper-r-eye','helper-upper-teeth','helper-lower-teeth'): add(g,F[g])
H=P[:13380,2].max(); print('height',H)
studio.shots('clay',[(0,H/2,H*1.15),(35,H/2,H*1.15),(90,H/2,H*1.15),(180,H/2,H*1.15),(0,H-.13,.42),(40,H-.13,.42),(90,H-.13,.42)],res=(520,800))
