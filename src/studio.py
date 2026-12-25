import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
"""Neutral review studio: lights, camera orbit, contact-sheet output."""
import bpy,math,mathutils,os
from PIL import Image
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(col,rough=.6):
    m=bpy.data.materials.new('m'); m.use_nodes=True
    b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough
    return m
def setup(res,samples):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=samples; s.cycles.use_denoising=True
    s.render.resolution_x,s.render.resolution_y=res; s.view_settings.view_transform='AgX'
    w=s.world or bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True
    bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(.09,.09,.11,1); bg.inputs[1].default_value=1
    if not any(o.type=='LIGHT' for o in s.objects):
        for name,loc,e,col,size in [('key',(-2.2,-2.5,3.2),170,(1,.86,.72),1.2),('fill',(2.8,-1.8,1.4),45,(.65,.74,1),2.5),('rim',(1.8,2.4,2.8),220,(.55,.68,1),.8),('rim2',(-2.4,1.8,1.6),90,(1,.42,.25),.8)]:
            l=bpy.data.lights.new(name,'AREA'); l.energy=e; l.color=col; l.size=size
            o=bpy.data.objects.new(name,l); s.collection.objects.link(o); o.location=loc
            o.rotation_euler=(mathutils.Vector((0,0,1.1))-mathutils.Vector(loc)).to_track_quat('-Z','Y').to_euler()
    if not s.camera:
        c=bpy.data.cameras.new('c'); c.lens=85; o=bpy.data.objects.new('cam',c); s.collection.objects.link(o); s.camera=o
def shoot(path,az,tz,dist,x=0,el=4):
    cam=bpy.context.scene.camera; a=math.radians(az); e=math.radians(el)
    d=dist*85/36*1.0 if False else dist*2.4
    t=mathutils.Vector((x,0,tz))
    cam.location=t+mathutils.Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))*d
    cam.rotation_euler=(t-cam.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
def shots(name,views,res=(600,900),samples=24,cols=4):
    setup(res,samples); ims=[]
    for i,v in enumerate(views):
        p=f'{ROOT}/renders/_{name}{i}.png'; shoot(p,*v); ims.append(Image.open(p).convert('RGB'))
    rows=math.ceil(len(ims)/cols); W,H=res; S=Image.new('RGB',(W*cols,H*rows))
    for i,im in enumerate(ims): S.paste(im,((i%cols)*W,(i//cols)*H))
    S.save(f'{ROOT}/renders/{name}.png')
