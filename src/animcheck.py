import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys,bpy,math
sys.path.insert(0,f'{ROOT}/src'); import studio
from PIL import Image,ImageDraw
bpy.ops.wm.open_mainfile(filepath=f'{ROOT}/out/sevran_anim.blend')
ao=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
studio.setup((340,460),8)
def sheet(name,clips,az,cols=6):
    cols=int(sys.argv[5]) if len(sys.argv)>5 else cols
    ims=[]
    for clip in clips:
        a=bpy.data.actions[clip]; ao.animation_data.action=a
        if a.slots: ao.animation_data.action_slot=a.slots[0]
        f0,f1=a.frame_range
        for i in range(cols):
            f=int(round(f0+(f1-f0)*(i/cols if clip in('walk','run','idle') else i/(cols-1))))
            bpy.context.scene.frame_set(f)
            p=f'{ROOT}/renders/_a.png'; studio.shoot(p,az,1.05,3.1,0,EL)
            im=Image.open(p).convert('RGB'); ImageDraw.Draw(im).text((6,6),f'{clip} {f}',fill=(255,255,255)); ims.append(im)
    S=Image.new('RGB',(340*cols,460*len(clips)))
    for i,im in enumerate(ims): S.paste(im,((i%cols)*340,(i//cols)*460))
    S.save(f'{ROOT}/renders/{name}.png')
args=sys.argv[1:]
EL=float(args[3]) if len(args)>3 else 8
if len(args)>4: cols_=int(args[4])
sheet(args[0],args[2].split(','),float(args[1]))
