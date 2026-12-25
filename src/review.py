import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys,bpy,math,numpy as np
sys.path.insert(0,f'{ROOT}/src'); import studio
argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
blend=argv[0]; name=argv[1]; mode=argv[2] if len(argv)>2 else 'turn'
bpy.ops.wm.open_mainfile(filepath=blend)
COL={0:(.33,.3,.32),1:(.05,.03,.025),2:(.035,.02,.022),3:(.2,.012,.015),4:(.16,.165,.18),5:(.35,.22,.08),6:(.25,.2,.15),7:(.008,.007,.009),8:(.9,.45,.03),9:(.6,.55,.45),10:(.03,.025,.02),11:(.35,.36,.38),12:(.022,.018,.02),13:(.085,.045,.025)}
if name.startswith('clay'):
    ms={k:studio.mat(v,.4 if k in (4,5,11) else .6) for k,v in COL.items()}
    for k in (4,5,11): ms[k].node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=1
    for o in bpy.context.scene.objects:
        if o.type!='MESH': continue
        ids=[d.value for d in o.data.attributes['kind'].data] if 'kind' in o.data.attributes else [0]*len(o.data.polygons)
        o.data.materials.clear(); order=sorted(set(ids))
        for k in order: o.data.materials.append(ms[k])
        for p,k in zip(o.data.polygons,ids): p.material_index=order.index(k)
H=1.97
if mode=='turn':
    v=[(a,H*.5,H*1.13) for a in (0,45,90,135,180,225,270,315)]; studio.shots(name,v,res=(520,900),samples=20,cols=4)
elif mode=='head':
    v=[(a,1.83,.37,0,3) for a in (0,35,75,90,140,180,250,325)]; studio.shots(name,v,res=(500,600),samples=20,cols=4)
elif mode=='detail':
    v=[(15,1.55,.6),(-35,1.6,.55),(20,1.2,.55),(180,1.45,.8),(25,.5,.8),(100,1.15,.6),(0,.95,.9),(200,.9,.9)]
    studio.shots(name,v,res=(600,600),samples=20,cols=4)
