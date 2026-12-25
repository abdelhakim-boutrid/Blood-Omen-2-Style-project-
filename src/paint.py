import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
"""Hand-painted texture pass. Every texel is painted in 3-D space (so there are no seams):
base colour, brush mottling, baked occlusion, edge wear, top-light, then material detail."""
import sys,json,math,numpy as np,bpy,random
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy import ndimage
from PIL import Image
sys.path.insert(0,f'{ROOT}/src'); import kit
who=sys.argv[1] if len(sys.argv)>1 else 'sevran'
G=ROOT
bpy.ops.wm.open_mainfile(filepath=f'{G}/out/{who}_build.blend')
M=json.load(open(f'{G}/out/{who}_meta.json'))
SKIN,LEATHER,COAT,CRIMSON,IRON,BRASS,WRAP,HAIR,EYE,TOOTH,CLAW,STEEL,BREECH,STRAP=range(14)
O={o.name:o for o in bpy.context.scene.objects if o.type=='MESH'}
rng=np.random.default_rng(5)
# ---------- noise ----------
def _h(ix,iy,iz,s):
    n=(ix*374761393+iy*668265263+iz*2147483647+s*1442695041)&0xffffffff
    n=((n^(n>>13))*1274126177)&0xffffffff
    return ((n^(n>>16))&0xffff).astype(np.float32)/65535.0
def vnoise(p,s=0):
    i=np.floor(p).astype(np.int64); f=(p-i).astype(np.float32); f=f*f*(3-2*f)
    r=0
    for dx in (0,1):
        for dy in (0,1):
            for dz in (0,1):
                w=(f[:,0] if dx else 1-f[:,0])*(f[:,1] if dy else 1-f[:,1])*(f[:,2] if dz else 1-f[:,2])
                r=r+w*_h(i[:,0]+dx,i[:,1]+dy,i[:,2]+dz,s)
    return r
def fbm(p,freq,oct=4,s=0,stretch=(1,1,1)):
    q=p*np.array(stretch,np.float32)*freq; a=.5; r=0; t=0
    for o in range(oct):
        r=r+a*vnoise(q*(2**o)+o*17.3,s+o); t+=a; a*=.55
    return r/t
def ridged(p,freq,s,w=.06,stretch=(1,1,1)):
    q=p+(np.stack([fbm(p,freq*.7,3,s+9),fbm(p,freq*.7,3,s+10),fbm(p,freq*.7,3,s+11)],1)-.5)*(1.1/freq)
    n=fbm(q,freq,3,s,stretch)
    return np.clip(1-np.abs(n-.5)/w,0,1)
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a+1e-9),0,1); return t*t*(3-2*t)
def mix(a,b,t): return a+(np.asarray(b,np.float32)-a)*np.asarray(t,np.float32)[...,None]

# ---------- per-vertex occlusion and convexity ----------
def vertex_data():
    V=[];F=[]
    for n,o in O.items():
        if n=='hair': continue
        b=len(V); V+=[v.co.copy() for v in o.data.vertices]; F+=[[b+i for i in p.vertices] for p in o.data.polygons]
    tree=BVHTree.FromPolygons(V,F)
    dirs=[]
    for i in range(28):
        z=(i+.5)/28; r=math.sqrt(1-z*z); a=i*2.399963
        dirs.append(Vector((r*math.cos(a),r*math.sin(a),z)))
    out={}
    for n,o in O.items():
        me=o.data; N=len(me.vertices)
        ao=np.ones(N,np.float32); cv=np.zeros(N,np.float32)
        nr=[v.normal.copy() for v in me.vertices]
        if n!='hair':
            for v,nn in zip(me.vertices,nr):
                q=nn.to_track_quat('Z','Y'); hit=0.0; p=v.co+nn*.003
                for d in dirs:
                    h=tree.ray_cast(p,q@d,.14)
                    if h[0] is not None: hit+=1-h[3]/.14*.6
                ao[v.index]=1-hit/len(dirs)
        acc=[Vector() for _ in range(N)]; cnt=np.zeros(N); ln=np.zeros(N)
        for e in me.edges:
            a,b=e.vertices; va,vb=me.vertices[a].co,me.vertices[b].co
            acc[a]+=vb; acc[b]+=va; cnt[a]+=1; cnt[b]+=1; l=(va-vb).length; ln[a]+=l; ln[b]+=l
        for i,v in enumerate(me.vertices):
            if cnt[i]: cv[i]=(v.co-acc[i]/cnt[i]).dot(nr[i])/(ln[i]/cnt[i]+1e-6)
        out[n]=(ao,cv)
    return out
VD=vertex_data()

# ---------- unwrap ----------
def unwrap(names):
    bpy.ops.object.select_all(action='DESELECT')
    for n in names:
        o=O[n]; o.select_set(True); bpy.context.view_layer.objects.active=o
        if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
        o.data.uv_layers.active=o.data.uv_layers[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=.002,area_weight=0.0,scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=.002,rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
unwrap([n for n in ('outfit','sword','headgear') if n in O])

# ---------- rasterise ----------
def raster(names,res):
    P=np.zeros((res,res,3),np.float32); N=np.zeros((res,res,3),np.float32)
    AO=np.ones((res,res),np.float32); CV=np.zeros((res,res),np.float32); K=np.full((res,res),-1,np.int16)
    for n in names:
        o=O[n]; me=o.data; me.calc_loop_triangles()
        co=np.array([v.co for v in me.vertices],np.float32); nr=np.array([v.normal for v in me.vertices],np.float32)
        ao,cv=VD[n]; uv=np.array([d.uv for d in me.uv_layers[0].data],np.float32)
        kinds=np.array([d.value for d in me.attributes['kind'].data]) if 'kind' in me.attributes else np.zeros(len(me.polygons),int)
        for t in me.loop_triangles:
            vi=list(t.vertices); u=uv[list(t.loops)]*res; u[:,1]=res-u[:,1]
            x0=max(int(u[:,0].min()-1),0); x1=min(int(u[:,0].max()+2),res); y0=max(int(u[:,1].min()-1),0); y1=min(int(u[:,1].max()+2),res)
            if x1<=x0 or y1<=y0: continue
            X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5)
            d=(u[1,1]-u[2,1])*(u[0,0]-u[2,0])+(u[2,0]-u[1,0])*(u[0,1]-u[2,1])
            if abs(d)<1e-9: continue
            a=((u[1,1]-u[2,1])*(X-u[2,0])+(u[2,0]-u[1,0])*(Y-u[2,1]))/d
            b=((u[2,1]-u[0,1])*(X-u[2,0])+(u[0,0]-u[2,0])*(Y-u[2,1]))/d
            c=1-a-b
            m=(a>=-.04)&(b>=-.04)&(c>=-.04)
            if not m.any(): continue
            w=np.stack([a[m],b[m],c[m]],1).astype(np.float32)
            yy=(Y[m]-.5).astype(int); xx=(X[m]-.5).astype(int)
            P[yy,xx]=w@co[vi]; N[yy,xx]=w@nr[vi]; AO[yy,xx]=w@ao[vi]; CV[yy,xx]=w@cv[vi]; K[yy,xx]=kinds[t.polygon_index]
    return P,N,AO,CV,K

# ---------- painting ----------
EYE_L=np.array(M['eye_l'],np.float32); EYE_R=np.array(M['eye_r'],np.float32); J=M['joints']
def seg_dist(p,a,b):
    a=np.array(a,np.float32); b=np.array(b,np.float32); ab=b-a
    t=np.clip(((p-a)@ab)/(ab@ab),0,1); return np.linalg.norm(p-a-t[:,None]*ab,axis=1),t
def ell(p,c,r): return np.sqrt((((p-np.array(c,np.float32))/np.array(r,np.float32))**2).sum(1))

def paint(kind,p,n,ao,cv,style):
    """returns colour(sRGB 0..1), roughness, metal, height(m), emission(rgb)"""
    N=len(p); x,y,z=p[:,0],p[:,1],p[:,2]
    em=np.zeros((N,3),np.float32); h=np.zeros(N,np.float32)
    col=np.zeros((N,3),np.float32); rough=np.full(N,.75,np.float32); metal=np.zeros(N,np.float32)
    big=fbm(p,6,4,1); med=fbm(p,24,4,2); fine=fbm(p,110,3,3); grain=fbm(p,430,2,4)
    stroke=fbm(p,60,2,12,(1,1,.22))          # vertical brush drag
    edge=smooth(.06,.3,cv); cav=smooth(.02,.2,-cv)
    if kind==SKIN:
        col[:]=style['skin']
        col=mix(col,style['skin_cool'],smooth(.45,.75,big)*.7)
        col=mix(col,style['skin_warm'],smooth(.5,.8,med)*.35)
        col*=(1+(fine-.5)*.14+(grain-.5)*.07)[:,None]
        front=smooth(-.02,-.07,y)
        for e in (EYE_L,EYE_R):
            d=ell(p,e+[0,.004,-.004],[.030,.040,.020]); col=mix(col,style['socket'],np.clip(1.25-d,0,1)*.9)
            ring=ell(p,e+[0,-.008,0],[.019,.028,.0085]); col=mix(col,(.09,.035,.06),smooth(1.25,.8,ring)*.85)
        lipc=(0,EYE_L[1]-.008,EYE_L[2]-.0715)
        d=ell(p,lipc,[.030,.030,.0095]); col=mix(col,style['lips'],smooth(1.15,.7,d)*.9); h+=-.0004*smooth(1,0,d)*(np.abs(np.sin(x*1400+fine*4))>.8)
        for s in (-1,1):   # hollow cheeks, warm nose tip and ears
            d=ell(p,(s*.047,EYE_L[1]+.02,EYE_L[2]-.052),[.022,.045,.028]); col=mix(col,style['socket'],smooth(1.3,.2,d)*.35)
        col=mix(col,(.55,.36,.38),smooth(1.4,.3,ell(p,(0,EYE_L[1]-.03,EYE_L[2]-.035),[.016,.02,.014]))*.3)
        col=mix(col,(.52,.32,.35),smooth(1.2,.6,ell(np.stack([np.abs(x),y,z],1),(.088,EYE_L[1]+.1,EYE_L[2]-.01),[.022,.035,.04]))*.35)
        # stubble shadow
        d=ell(p,(0,EYE_L[1]+.02,EYE_L[2]-.105),[.07,.075,.045])
        col=mix(col,(.22,.2,.26),smooth(1.15,.7,d)*front*style['stubble']*(.3+.14*smooth(.4,.62,grain)))
        # veins: temples, throat, chest, forearms
        where=np.maximum.reduce([smooth(1.3,.5,ell(np.stack([np.abs(x),y,z],1),(.058,EYE_L[1]+.02,EYE_L[2]+.02),[.028,.05,.028]))*.8,
              smooth(.055,.02,np.abs(z-(M['neck']+.0)))*.8, smooth(1.3,.3,ell(p,M['heart'],[.11,.1,.12])),
              smooth(.55,.7,fbm(p,7,3,31))*(np.abs(x)>.33)])*style['veins']
        v=ridged(p,52,21,.016)*where*smooth(.35,.6,fbm(p,19,3,22)); col=mix(col,(.24,.17,.31),v*.6); h+=v*.0003
        # shadow of the roots under the hair, so the hairline is soft
        hy=EYE_L[1]+.105
        az=np.abs(np.arctan2(x,-(y-hy)))
        hl=EYE_L[2]+np.interp(az,[0,.45,.8,1.15,1.45,1.9,2.3,3.15],[.085,.092,.072,.035,.028,.02,-.055,-.075])-.007*np.exp(-(az/.16)**2)
        roots=smooth(-.012,.012,z-hl+(fine-.5)*.012)*(np.abs(x)<.12)*(z>EYE_L[2]-.09)
        col=mix(col,(.05,.042,.055),roots*.93)
        # anatomy brushwork: abdomen, sternum, pectoral shadow, collarbones
        fr=smooth(-.3,-.75,n[:,1]); ch=M['chest']; wz=M['waist']
        line=np.zeros(N)
        line=np.maximum(line,np.exp(-(x/.006)**2)*smooth(wz-.03,wz+.03,z)*smooth(ch+.16,ch+.1,z))
        for k,zz in enumerate((wz+.045,wz+.105,wz+.165)):
            line=np.maximum(line,np.exp(-((z-zz-.012*np.cos(x*30))/.0075)**2)*smooth(.085,.05,np.abs(x))*.8)
        line=np.maximum(line,np.exp(-((np.abs(x)-.083-(z-wz)*.04)/.011)**2)*smooth(wz-.02,wz+.04,z)*smooth(wz+.24,wz+.18,z)*.7)
        pz=ch+.035+2.2*np.maximum(np.abs(x)-.08,0)**2*6
        line=np.maximum(line,np.exp(-((z-pz)/.012)**2)*smooth(.17,.11,np.abs(x))*.8)
        col=mix(col,style['socket'],np.clip(line*fr,0,1)*.42); h-=line*fr*.0014
        cb=np.exp(-((z-(M['neck']-.052-np.abs(x)*.09))/.007)**2)*smooth(.03,.06,np.abs(x))*smooth(.19,.14,np.abs(x))*fr
        col=mix(col,(.82,.78,.78),cb*.3); h+=cb*.0015
        for a,b in style['scars']:
            d,t=seg_dist(p,a,b); d=d+(fine-.5)*.004
            s_=np.exp(-(d/.0028)**2)*np.sin(np.pi*np.clip(t,.03,.97))**.4
            col=mix(col,(.66,.45,.47),s_*.9); h+=s_*.0008
            sx=np.exp(-(d/.008)**2)*(np.abs(np.sin(t*42))>.93); col=mix(col,(.3,.18,.22),sx*.55)
        if style['wound']:
            hc=np.array(M['heart'],np.float32); d=np.sqrt((x-hc[0])**2+(z-hc[2])**2)+(fine-.5)*.006
            m=(n[:,1]<-.2)
            col=mix(col,(.26,.05,.08),smooth(.042,.016,d)*m)
            rv=ridged(p,48,77,.035)*smooth(.11,.02,d)*m
            col=mix(col,(.12,.012,.03),rv); em+=np.array((1.0,.09,.02),np.float32)*(rv*smooth(.085,.02,d))[:,None]*.75
            core=smooth(.013,.006,d)*m; col=mix(col,(.02,0,0),core); h-=core*.004; h+=smooth(.024,.016,d)*smooth(.008,.015,d)*.0018*m
            em+=np.array((1.0,.16,.03),np.float32)*(np.exp(-((d-.011)/.0032)**2)*m)[:,None]
        col*=(.52+.48*np.clip(ao*1.15,0,1))[:,None]
        col=mix(col,style['socket'],(1-np.clip(ao*1.2,0,1))*.35)
        rough=.55+(med-.5)*.25; h+=(grain-.5)*.00022+(fine-.5)*.00035
    elif kind in (LEATHER,STRAP,COAT,BREECH):
        base={LEATHER:style['leather'],STRAP:style['strap'],COAT:style['coat'],BREECH:style['breech']}[kind]
        col[:]=base
        col=mix(col,np.array(base)*1.75+.015,smooth(.42,.8,big)*.55)
        col=mix(col,np.array(base)*.45,smooth(.5,.75,med)*.5)
        col*=(1+(stroke-.5)*.45+(grain-.5)*.18)[:,None]
        crack=ridged(p,75,41,.02)*smooth(.45,.7,fbm(p,13,3,42))
        if kind!=BREECH:
            col=mix(col,np.array(base)*.3,crack*.8); h-=crack*.0007
            wear=edge*(.35+.65*smooth(.35,.65,fine))
            col=mix(col,style['wear'],wear*.55)
            h+=(fine-.5)*.0008+(grain-.5)*.0003
            rough=.62-wear*.15+(med-.5)*.25
        else:
            weave=(np.sin((x+z)*900)*np.sin((x-z+y)*900))
            col*=(1+weave*.09)[:,None]; rough[:]=.88; h+=weave*.0002
        if kind==COAT:
            # crimson lining wherever the cloth faces the body
            cy=J['spine_01'][0][1]
            out=n[:,0]*x+n[:,1]*(y-cy)
            lining=(out<-.01)&(z<M['waist']+.0)
            col[lining]=np.array(style['lining'],np.float32)*(1+(stroke[lining]-.5)*.5)[:,None]
            # embroidered hem band and dust
            ang=np.arctan2(x,-(y-cy))
            hemd=z-(style['hem']+.085+.012*np.sin(ang*3))
            band=smooth(.045,.040,np.abs(hemd))*(~lining)
            u=(ang*9.5)%1-.5; v=hemd/.04
            motif=((np.abs(u)*2.2<(.25+.55*np.clip(.6-v,0,1)**1.5))&(v<.55)&(v>-.55))|((u*u*9+(v+.72)**2*30)<.5)
            lines=(np.abs(np.abs(hemd)-.038)<.0035)
            gold=np.array(style['trim'],np.float32)*(.6+.8*fine)[:,None]
            col=mix(col,gold,band*(motif|lines)*(smooth(.3,.5,med)))
            h+=band*(motif|lines)*.0006
            col=mix(col,(.17,.13,.11),smooth(.75,.35,z)*(.35+.5*med)*(~lining))
            cv_=smooth(.02,.0,cv)
        # painted folds catch light on crests
        col*=(.42+.62*np.clip(ao*1.2,0,1))[:,None]
    elif kind==CRIMSON:
        base=np.array(style['crimson'],np.float32); col[:]=base
        col=mix(col,base*.45,smooth(.4,.75,big)*.7); col*=(1+(stroke-.5)*.55+(grain-.5)*.2)[:,None]
        rough[:]=.82
        # sigil: a bell split by a nail
        cz=(M['waist']+.66)/2-.015; u=x/.05; v=(z-cz)/.075
        bellm=((v<.75)&(v>-.55)&(np.abs(u)<(.28+.62*np.clip((.25-v),0,1)**2+.2*smooth(.75,.2,v))))|((u*u+((v-.72)*2.4)**2)<.09)|((np.abs(v+.62)<.07)&(np.abs(u)<1.05))|((u*u+((v+.83)*1.6)**2)<.06)
        nail=((np.abs(u)<.09*np.clip((v+1.45)/1.4,0,1))&(v<1.15)&(v>-1.42))|((np.abs(v-1.18)<.08)&(np.abs(u)<.3))
        fr=n[:,1]<-.3
        gold=np.array(style['trim'],np.float32)*(.55+.9*fine)[:,None]
        col=mix(col,gold,(bellm&~nail&fr)*smooth(.28,.5,med))
        col=mix(col,(.05,.02,.02),(nail&fr)*.95); h+=(bellm&fr)*.0005
        col=mix(col,(.12,.008,.008),smooth(.55,.68,fbm(p,16,4,51))*smooth(.95,.6,z)*.8)
        col*=(.5+.55*ao)[:,None]
    elif kind in (IRON,BRASS,STEEL):
        base=np.array({IRON:style['iron'],BRASS:style['brass'],STEEL:(.52,.53,.55)}[kind],np.float32); col[:]=base
        col=mix(col,base*.55,smooth(.4,.72,big)*.75); col*=(1+(med-.5)*.45+(grain-.5)*.16)[:,None]
        metal[:]=1; rough=(.40 if kind!=STEEL else .27)+(med-.5)*.3
        hammer=fbm(p,55,2,61); h+=(hammer-.5)*(.0016 if kind==IRON else .0005)
        scratch=ridged(p,55,62,.012,(3.2,1,.35))*smooth(.5,.7,fbm(p,20,2,63))
        col=mix(col,base*1.6+.12,scratch*.6); h-=scratch*.0002
        rust=smooth(.52,.68,fbm(p,19,4,64))*(.25+.75*np.maximum(cav,1-np.clip(ao*1.4,0,1)))
        if kind==IRON:
            col=mix(col,(.24,.10,.045),rust*.85); rough=rough+rust*.35; metal=metal-rust*.6
        if kind==BRASS:
            col=mix(col,(.10,.14,.09),rust*.6); rough=rough+rust*.25
        col=mix(col,base*2.0+.08,edge*(.3+.7*fine)*.8); rough=rough-edge*.1
        if kind==STEEL:
            # engraved prayer down the fuller, old blood toward the flat tip
            sm=style['sword']
            o_=np.array(sm['origin'],np.float32); ax=np.array(sm['axis'],np.float32); sd=np.array(sm['side'],np.float32)
            t=(p-o_)@ax; s_=(p-o_)@sd
            cell=np.floor((t-.25)/.022); fx=((t-.25)/.022)%1
            glyph=(np.abs(s_)<.0085)&(t>.25)&(t<.78)&(((np.abs(fx-.3)<.09))|((np.abs(s_-.004*np.sign(np.sin(cell*7.1)))<.0014)&(fx<.8))|((np.abs(fx-.65)<.08)&(s_*np.sin(cell*3.7)>0)))
            ringm=(np.abs(np.sqrt((t-.92)**2+s_**2)-.028)<.0035)|((np.sqrt((t-.92)**2+s_**2)<.03)&((np.abs(s_)<.0022)|(np.abs(t-.92)<.0022)))
            col=mix(col,(.06,.04,.03),(glyph|ringm)*.85); h-=(glyph|ringm)*.0006
            blood=smooth(.5,.62,fbm(p,23,4,65)+smooth(.62,1.05,t)*.28-.14)
            col=mix(col,(.20,.012,.008),blood*.93); rough=rough*(1-blood)+.18*blood; metal=metal*(1-blood*.7)
        col*=(.45+.6*np.clip(ao*1.15,0,1))[:,None]
    elif kind==WRAP:
        col[:]=style['wrap']; col*=(1+(stroke-.5)*.3+(grain-.5)*.3)[:,None]
        thread=np.sin(z*2100)*np.sin((x+y)*2100); col*=(1+thread*.08)[:,None]; h+=thread*.00025+(med-.5)*.001
        col=mix(col,(.20,.02,.015),smooth(.66,.74,fbm(p,21,4,71))*(.55 if who=='warden' else 1))
        col=mix(col,(.12,.09,.07),smooth(.45,.75,big)*.55); col*=(.45+.6*ao)[:,None]; rough[:]=.9
    elif kind==CLAW:
        col[:]=style['claw']; col=mix(col,(.5,.02,.02),smooth(.3,.7,fine)*(who=='warden')); col*=(.7+.6*stroke)[:,None]; col=mix(col,(.5,.42,.34),edge*.25); rough[:]=.38; h+=(stroke-.5)*.0008
        col*=(.55+.5*ao)[:,None]
    elif kind==TOOTH:
        col[:]=(.78,.71,.58); col*=(.45+.6*ao)[:,None]*(1+(med-.5)*.2)[:,None]; rough[:]=.32
    elif kind==EYE:
        c=np.where((x>0)[:,None],EYE_L,EYE_R); d=p-c; d/=np.linalg.norm(d,axis=1)[:,None]
        ang=np.arccos(np.clip(-d[:,1],-1,1)); ca=np.arctan2(d[:,2],d[:,0])
        col[:]=style['sclera']; col=mix(col,(.35,.07,.07),smooth(.55,1.1,ang)*.7)
        iris=smooth(.50,.45,ang)
        ic=np.array(style['iris'],np.float32)*(.65+.7*fbm(np.stack([ca*4,ang*8,ca],1),2.0,3,81))[:,None]
        col=mix(col,ic,iris); col=mix(col,(.12,.02,0),np.exp(-((ang-.46)/.035)**2))
        slit=smooth(1.15,.8,np.sqrt((d[:,0]/.07)**2+(d[:,2]/.30)**2))*(-d[:,1]>0)
        col=mix(col,(.02,0,0),slit)
        em=col*(iris*(1-slit))[:,None]*style['glow']
        rough[:]=.12
    return np.clip(col,0,1),np.clip(rough,.05,1),np.clip(metal,0,1),h,np.clip(em,0,1)

def dilate(img,mask):
    idx=ndimage.distance_transform_edt(~mask,return_distances=False,return_indices=True)
    return img[idx[0],idx[1]]

def texture(tag,names,res,style,emissive=False,normal_strength=1.0):
    P,N,AO,CV,K=raster(names,res); mask=K>=0
    AO=ndimage.gaussian_filter(dilate(AO,mask),res/1400); CV=ndimage.gaussian_filter(dilate(CV,mask),res/1100)
    col=np.zeros((res,res,3),np.float32); orm=np.zeros((res,res,3),np.float32); H=np.zeros((res,res),np.float32); EM=np.zeros((res,res,3),np.float32)
    for k in np.unique(K[mask]):
        m=K==k; p=P[m]; n=N[m]; n/=np.linalg.norm(n,axis=1)[:,None]+1e-9
        c,r,mt,h,e=paint(int(k),p,n,AO[m],CV[m],style)
        if k not in (EYE,SKIN):   # painted top light, cool shadow side: the hand-painted read
            c=c*(1+.20*n[:,2:3])*(1+np.array((.04,0,-.05))*n[:,2:3])
        if k==SKIN: c=c*(1+.06*n[:,2:3])
        col[m]=np.clip(c,0,1); orm[m,0]=np.clip(AO[m],0,1); orm[m,1]=r; orm[m,2]=mt; H[m]=h; EM[m]=e
    col=dilate(col,mask); orm=dilate(orm,mask); H=dilate(H,mask); EM=dilate(EM,mask)
    # tangent-space normal from painted height
    dx=np.zeros_like(H); dy=np.zeros_like(H)
    pd=np.linalg.norm(np.diff(P,axis=1),axis=2); both=mask[:,1:]&mask[:,:-1]&(pd<.02)
    texel=float(np.median(pd[both])) if both.any() else .001
    dx[:,1:-1]=(H[:,2:]-H[:,:-2])/(2*texel); dy[1:-1,:]=(H[:-2,:]-H[2:,:])/(2*texel)
    dx=np.clip(dx*normal_strength,-1.2,1.2); dy=np.clip(dy*normal_strength,-1.2,1.2)
    nm=np.stack([-dx,-dy,np.ones_like(H)],2); nm/=np.linalg.norm(nm,axis=2)[:,:,None]
    def save(a,suf):
        Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(f'{G}/tex/{who}_{tag}_{suf}.png')
    save(col,'col'); save(orm,'orm'); save(nm*.5+.5,'nrm')
    if emissive: save(EM,'em')

def hair_texture(colr,streak):
    W,H=512,1024; img=np.zeros((H,W,4),np.float32); img[:,:,:3]=colr
    r=np.random.default_rng(3)
    yy=np.linspace(0,1,H)[:,None]
    for c in range(4):
        x0=c*128; base=np.array(streak if c==2 else colr,np.float32)
        acc=np.zeros((H,128),np.float32); rgb=np.zeros((H,128,3),np.float32)+base*.55
        X=np.arange(128)[None,:]
        for s in range(95):
            cx=r.normal(57,27); cx=min(110,max(6,cx)); length=r.uniform(.5,1.0); w=r.uniform(.8,2.0)
            path=cx+np.sin(yy*r.uniform(2,8)+r.uniform(0,6))*r.uniform(0,4.5)+(57-cx)*yy**2*r.uniform(.2,.7)
            a=np.clip(1.6-np.abs(X-path)/w,0,1)*np.clip((length-yy)*4,0,1)
            tone=base*r.uniform(.5,1.9)+(.035 if r.random()<.1 else 0)
            sheen=1+1.1*np.exp(-((yy-.24-r.uniform(-.06,.06))/.07)**2)+.4*np.exp(-((yy-.62)/.1)**2)
            rgb=rgb*(1-a[...,None])+(tone[None,None,:]*sheen[...,None])*a[...,None]; acc=np.maximum(acc,a*np.clip((yy-r.uniform(.0,.05))*14,0,1))
        solid=np.clip((.28-yy)*7,0,1)*np.clip((yy-.07)*14,0,1)*np.clip((30-np.abs(X-57))/10,0,1)
        img[:,x0:x0+128,:3]=rgb; img[:,x0:x0+128,3]=np.maximum(acc,solid)
    Image.fromarray((np.clip(img,0,1)*255).astype(np.uint8),'RGBA').save(f'{G}/tex/{who}_hair.png')

def material(name,prefix,emissive=False,alpha=False,ds=False,em_strength=1.0,rough=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']
    def tex(suf,noncolor=False):
        n=t.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(f'{G}/tex/{prefix}{suf}.png'); 
        if noncolor: n.image.colorspace_settings.name='Non-Color'
        return n
    if alpha:
        c=tex('')
        t.links.new(c.outputs['Color'],b.inputs['Base Color'])
        gt=t.nodes.new('ShaderNodeMath'); gt.operation='ROUND'     # exports as glTF alphaMode MASK
        t.links.new(c.outputs['Alpha'],gt.inputs[0]); t.links.new(gt.outputs[0],b.inputs['Alpha'])
        b.inputs['Roughness'].default_value=rough or .42; m.use_backface_culling=False
        return m
    c=tex('_col'); t.links.new(c.outputs['Color'],b.inputs['Base Color'])
    o=tex('_orm',True); sep=t.nodes.new('ShaderNodeSeparateColor'); t.links.new(o.outputs['Color'],sep.inputs[0])
    t.links.new(sep.outputs['Green'],b.inputs['Roughness']); t.links.new(sep.outputs['Blue'],b.inputs['Metallic'])
    nn=tex('_nrm',True); nm=t.nodes.new('ShaderNodeNormalMap'); t.links.new(nn.outputs['Color'],nm.inputs['Color']); t.links.new(nm.outputs['Normal'],b.inputs['Normal'])
    if emissive:
        e=tex('_em'); t.links.new(e.outputs['Color'],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=em_strength
    m.use_backface_culling=False
    return m
def assign(o,m):
    if o not in O: return
    O[o].data.materials.clear(); O[o].data.materials.append(m)
    for p in O[o].data.polygons: p.material_index=0

STYLE=json.load(open(f'{G}/out/{who}_style.json'))
if 'sword' in O:
    sv=np.array([v.co for v in O['sword'].data.vertices]); c=sv.mean(0)
    u,s,vt=np.linalg.svd(sv-c,full_matrices=False)
    ax=vt[0]; side=vt[1]
    far=sv[np.argmax((sv-c)@ax)]; near=sv[np.argmin((sv-c)@ax)]
    if np.linalg.norm(far-np.array(J['hand_r'][0]))<np.linalg.norm(near-np.array(J['hand_r'][0])): ax=-ax; far,near=near,far
    origin=near+ax*(.195+.034+.011)   # grip centre
    STYLE['sword']={'origin':origin.tolist(),'axis':ax.tolist(),'side':side.tolist()}
S=int(STYLE.get('res',2048))
texture('skin',[n for n in ('body','headmesh') if n in O],S,STYLE,emissive=True)
texture('outfit',[n for n in ('outfit','sword','headgear') if n in O],S,STYLE)
texture('face',[n for n in ('eyes','teeth') if n in O],256,STYLE,emissive=True) if False else None
unwrap([n for n in ('eyes','teeth') if n in O])
texture('eyes',[n for n in ('eyes','teeth') if n in O],512,STYLE,emissive=True)
hair_texture(STYLE['hair'],STYLE['streak'])
skin=material('skin',f'{who}_skin',emissive=True,em_strength=3.0 if STYLE['wound'] else 0)
out=material('outfit',f'{who}_outfit')
ey=material('eyes',f'{who}_eyes',emissive=True,em_strength=2.2)
hr=material('hair',f'{who}_hair',alpha=True)
assign('body',skin); assign('headmesh',skin); assign('headgear',out); assign('outfit',out); assign('eyes',ey); assign('teeth',ey); assign('hair',hr)
if 'sword' in O: assign('sword',out)
bpy.ops.wm.save_as_mainfile(filepath=f'{G}/out/{who}_painted.blend')
