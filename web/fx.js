// Particles (one instanced billboard batch per blend mode), liquid blood, floor splats, sparks and the sword trail.
import * as THREE from 'three';

const rand=(a,b)=>a+Math.random()*(b-a), TAU=Math.PI*2;
const clamp01=v=>v<0?0:v>1?1:v, sm=(a,b,v)=>{const t=clamp01((v-a)/(b-a));return t*t*(3-2*t);};
export const fxSettings={particles:1};

// ---------- shared atlas, 4x4 cells: R = shade, G = wet highlight, A = coverage ----------
const CELL=256, GRID=4;
export const C={GLOW:0,FLAME:1,SMOKE:2,DROP:3,SPLASH:4,SPLASH2:5,STREAK:6,STAR:7};
function hash(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);}
function noise(x,y){const i=Math.floor(x),j=Math.floor(y);let f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);
  return (hash(i,j)*(1-f)+hash(i+1,j)*f)*(1-g)+(hash(i,j+1)*(1-f)+hash(i+1,j+1)*f)*g;}
// metaball splash: a torn core, necked tendrils and loose beads, so it reads as thrown liquid
function metaballs(dir){ const b=[]; const core=dir?[0,-.25]:[0,0];
  for(let i=0;i<7;i++)b.push([core[0]+rand(-.13,.13),core[1]+rand(-.13,.13),rand(.06,.13)]);
  const arms=dir?11:13;
  for(let k=0;k<arms;k++){const a=dir?Math.PI/2+rand(-.75,.75):k/arms*TAU+rand(-.2,.2);const len=rand(.3,dir?.95:.72);
    const n=12;for(let i=1;i<=n;i++){const t=i/n;if(t>.72&&t<.9)continue;const r=(.055*(1-t)+.012)*(t>.9?1.7:1);b.push([core[0]+Math.cos(a)*len*t+rand(-.006,.006),core[1]+Math.sin(a)*len*t+rand(-.006,.006),r]);}}
  for(let i=0;i<26;i++){const a=dir?Math.PI/2+rand(-1,1):rand(0,TAU),d=rand(.35,.9);b.push([core[0]+Math.cos(a)*d,core[1]+Math.sin(a)*d,rand(.008,.026)]);}
  return b; }
export function fieldOf(balls,S){ const f=new Float32Array(S*S);
  for(const [bx,by,r] of balls){const R=r*2.6, x0=Math.max(0,((bx-R+1)/2*S)|0), x1=Math.min(S-1,Math.ceil((bx+R+1)/2*S)), y0=Math.max(0,((by-R+1)/2*S)|0), y1=Math.min(S-1,Math.ceil((by+R+1)/2*S));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const dx=x/S*2-1-bx,dy=y/S*2-1-by,d=(dx*dx+dy*dy)/(R*R);if(d<1){const k=1-d;f[y*S+x]+=k*k*k*1.7;}}}
  return f; }
function makeAtlas(){
  const W=CELL*GRID, data=new Uint8Array(W*W*4);
  const put=(cell,fn)=>{const ox=(cell%GRID)*CELL, oy=((cell/GRID)|0)*CELL;
    for(let y=0;y<CELL;y++)for(let x=0;x<CELL;x++){const u=(x+.5)/CELL*2-1,v=(y+.5)/CELL*2-1;const [r,g,a]=fn(u,v,x,y);const edge=x<2||y<2||x>CELL-3||y>CELL-3;
      const o=((oy+y)*W+ox+x)*4; data[o]=clamp01(r)*255; data[o+1]=clamp01(g)*255; data[o+2]=clamp01(r)*255; data[o+3]=edge?0:clamp01(a)*255;}};
  put(C.GLOW,(u,v)=>{const d=Math.hypot(u,v),k=clamp01(1-d);return [1,0,k*k];});
  put(C.FLAME,(u,v)=>{const n=noise(u*4+9,v*3)-.5; const w=.62*Math.sqrt(clamp01(1-(v+.35)*(v+.35)/(v>-.35?1.6:.4)))*(v>-.35?clamp01(1-(v+.35)/1.3):1);
    const d=Math.abs(u+n*.35*clamp01(v+.6))/Math.max(w,1e-3);const k=1-sm(.25,1.05,d);const core=1-sm(0,.8,Math.hypot(u*2.2,(v+.35)*1.5));return [.55+core*.45,core*.6,k*(.55+core*.45)];});
  put(C.SMOKE,(u,v)=>{const n=noise(u*3+4,v*3+1)*.6+noise(u*8,v*8)*.4;const d=Math.hypot(u,v);return [1,0,clamp01(1-d)*clamp01(n*1.7-.15)];});
  // droplet: round leading head, thin tail behind (+v is the direction of travel)
  put(C.DROP,(u,v)=>{const hv=.45; const hd=Math.hypot(u,v-hv)-.34; const t=clamp01((v+.9)/(hv+.9)); const tail=v<hv&&v>-.9?Math.abs(u)-(.02+.3*t*t):1;
    const d=Math.min(hd,tail); const a=1-sm(-.04,.03,d); const spec=Math.max(0,1-Math.hypot((u+.11)*5,(v-hv-.11)*4)); return [.55+.45*sm(-.3,.05,-Math.abs(u+.06))+.2*t,spec,a*(.55+.45*t)];});
  [[C.SPLASH,false],[C.SPLASH2,true]].forEach(([cell,dir])=>{const f=fieldOf(metaballs(dir),CELL);
    const at=(x,y)=>f[Math.min(CELL-1,Math.max(0,y))*CELL+Math.min(CELL-1,Math.max(0,x))];
    put(cell,(u,v,x,y)=>{const h=at(x,y); const gx=at(x+3,y)-at(x-3,y), gy=at(x,y+3)-at(x,y-3); const rim=sm(.45,.6,h)*(1-sm(.75,1.5,h));
      const spec=clamp01((gx*.9-gy*1.2)*1.6)*rim; const thick=sm(.5,3,h); return [1-thick*.5+(noise(u*14,v*14)-.5)*.3,spec,sm(.42,.62,h)*(.72+.28*thick)];});});
  put(C.STREAK,(u,v)=>{const w=.22*clamp01((v+1)/1.7)*clamp01((1-v)*3);const a=clamp01(1-Math.abs(u)/Math.max(w,1e-3));return [1,0,a*clamp01((v+1)*.8)];});
  put(C.STAR,(u,v)=>{const d=Math.hypot(u,v),an=Math.atan2(v,u);const spikes=Math.pow(Math.abs(Math.cos(an*3+.6)),40)+.6*Math.pow(Math.abs(Math.cos(an*5-.3)),70);
    return [1,0,clamp01(Math.pow(clamp01(1-d),3)*1.4+spikes*clamp01(1-d)*.9)];});
  const t=new THREE.DataTexture(data,W,W,THREE.RGBAFormat); t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter; t.generateMipmaps=true; t.needsUpdate=true; return t;
}

// ---------- batched billboards, rebuilt every frame without allocating ----------
const STRIDE=16;
class Batch{
  constructor(scene,atlas,cap,additive,order){ this.cap=cap; this.n=0;
    const g=new THREE.InstancedBufferGeometry(); g.setIndex([0,1,2,0,2,3]);
    g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));
    this.buf=new THREE.InstancedInterleavedBuffer(new Float32Array(cap*STRIDE),STRIDE); this.buf.setUsage(THREE.DynamicDrawUsage);
    for(const [nm,size,off] of [['iPos',3,0],['iAxis',3,3],['iSize',2,6],['iColor',4,8],['iMisc',2,12]]) g.setAttribute(nm,new THREE.InterleavedBufferAttribute(this.buf,size,off));
    const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,
      uniforms:{map:{value:atlas},fogColor:{value:new THREE.Color(0x10121f)},fogDensity:{value:.022}},
      vertexShader:`attribute vec3 iPos,iAxis; attribute vec2 iSize,iMisc; attribute vec4 iColor; varying vec2 vUv; varying vec4 vC; varying float vD;
      void main(){ vec4 mv=modelViewMatrix*vec4(iPos,1.); vec2 q=position.xy*iSize; vec3 ax=mat3(viewMatrix)*iAxis; vec2 o;
        if(dot(iAxis,iAxis)>1e-6){ float l=length(ax.xy); vec2 d=l>1e-4?ax.xy/l:vec2(0.,1.); float k=clamp(l/length(ax),.25,1.); o=vec2(d.y,-d.x)*q.x+d*q.y*k; }
        else { float c=cos(iMisc.y),s=sin(iMisc.y); o=vec2(c*q.x-s*q.y,s*q.x+c*q.y); }
        mv.xy+=o; float cell=iMisc.x; vUv=(vec2(mod(cell,4.),floor(cell/4.))+position.xy+.5)/4.; vC=iColor; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader:`uniform sampler2D map; uniform vec3 fogColor; uniform float fogDensity; varying vec2 vUv; varying vec4 vC; varying float vD;
      void main(){ vec4 t=texture2D(map,vUv); float a=t.a*vC.a; if(a<.004) discard; float f=1.-exp(-fogDensity*fogDensity*vD*vD);
        ${additive?'vec3 c=vC.rgb*(t.r+t.g)*(1.-f);':'vec3 c=vC.rgb*t.r+t.g*(vC.rgb*3.+vec3(.16,.13,.15))*step(vC.g*4.,vC.r); c=mix(c,fogColor,f);'}
        gl_FragColor=vec4(c,a*smoothstep(.25,.9,vD)); }`});
    this.mesh=new THREE.Mesh(g,m); this.mesh.frustumCulled=false; this.mesh.renderOrder=order; scene.add(this.mesh); this.geo=g; }
  push(x,y,z,sx,sy,r,g,b,a,cell,rot=0,ax=0,ay=0,az=0){ if(this.n>=this.cap||a<=0)return; const d=this.buf.array,o=this.n++*STRIDE;
    d[o]=x;d[o+1]=y;d[o+2]=z;d[o+3]=ax;d[o+4]=ay;d[o+5]=az;d[o+6]=sx;d[o+7]=sy;d[o+8]=r;d[o+9]=g;d[o+10]=b;d[o+11]=a;d[o+12]=cell;d[o+13]=rot; }
  flush(){ this.geo.instanceCount=this.n; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0,Math.max(1,this.n)*STRIDE); this.buf.needsUpdate=true; this.n=0; }
}

export function createFx(scene){
  const atlas=makeAtlas();
  const add=new Batch(scene,atlas,1400,true,6), alpha=new Batch(scene,atlas,3200,false,5);
  const mk=(n,o)=>Array.from({length:n},()=>({life:0,max:1,x:0,y:0,z:0,vx:0,vy:0,vz:0,r:.02,rot:0,cell:0,...o}));
  const drops=mk(2200), mists=mk(160), bursts=mk(48), sparks=mk(320), flashes=mk(24), smokes=mk(96);
  let di=0,mi=0,bi=0,si=0,fi=0,ki=0;
  const set=(p,x,y,z,vx,vy,vz,life,r,cell)=>{p.x=x;p.y=y;p.z=z;p.vx=vx;p.vy=vy;p.vz=vz;p.life=p.max=life;p.r=r;p.cell=cell;p.rot=Math.random()*TAU;return p;};
  const count=n=>Math.max(1,Math.round(n*fxSettings.particles));

  // ---------- floor splats: three instanced meshes, so any number of pools costs three draws ----------
  const splatTex=[0,1,2].map(k=>{ const S=256, balls=[];
    for(let i=0;i<9;i++)balls.push([rand(-.18,.18),rand(-.18,.18),rand(.09,.2)]);
    const arms=k===2?7:14; for(let j=0;j<arms;j++){const a=k===2?rand(-.5,.5):rand(0,TAU),len=rand(.35,k===2?.9:.7);for(let i=2;i<10;i++){const t=i/10;balls.push([Math.cos(a)*len*t,Math.sin(a)*len*t,(.05*(1-t)+.014)*(i===9?1.8:1)]);}}
    for(let i=0;i<34;i++){const a=rand(0,TAU),d=rand(.4,.88);balls.push([Math.cos(a)*d,Math.sin(a)*d,rand(.008,.03)]);}
    const f=fieldOf(balls,S), data=new Uint8Array(S*S*4);
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){const h=f[y*S+x],o=(y*S+x)*4;const thick=sm(.5,3,h),m=noise(x/19,y/19);
      data[o]=(96-thick*52)*(.75+m*.5);data[o+1]=2;data[o+2]=5;data[o+3]=sm(.42,.62,h)*(196+thick*56);}
    const t=new THREE.DataTexture(data,S,S,THREE.RGBAFormat);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;});
  const PER=80, quad=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const splats=splatTex.map(map=>{const m=new THREE.InstancedMesh(quad,new THREE.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.12,metalness:0,envMapIntensity:.5,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}),PER);
    m.count=0;m.frustumCulled=false;m.receiveShadow=true;m.renderOrder=1;scene.add(m);return {m,i:0,d:Array.from({length:PER},()=>({x:0,y:0,z:0,a:0,size:0,cur:0,grow:false}))};});
  const M=new THREE.Matrix4(), q=new THREE.Quaternion(), pv=new THREE.Vector3(), sv=new THREE.Vector3(), UP=new THREE.Vector3(0,1,0);
  let decalY=.02;
  const writeSplat=(s,i)=>{const d=s.d[i];M.compose(pv.set(d.x,d.y,d.z),q.setFromAxisAngle(UP,d.a),sv.set(d.cur,1,d.cur));s.m.setMatrixAt(i,M);s.m.instanceMatrix.needsUpdate=true;};
  function decal(x,z,size,grow=0,angle){ const s=splats[angle!==undefined?2:(Math.random()*2|0)], i=s.i; s.i=(i+1)%PER; s.m.count=Math.max(s.m.count,i+1);
    const d=s.d[i]; d.x=x; d.z=z; d.y=(decalY+=.000004); if(decalY>.024)decalY=.02; d.a=angle!==undefined?angle:rand(0,TAU); d.size=size; d.grow=!!grow; d.cur=grow?size*.2:size; writeSplat(s,i); }

  // ---------- emitters ----------
  function spray(pos,dir,n,speed=3.5,spread=1){ n=count(n); for(let i=0;i<n;i++){ const s=rand(.3,1)*speed, heavy=Math.random()<.12;
      set(drops[di=(di+1)%drops.length],pos.x+rand(-.04,.04),pos.y+rand(-.04,.04),pos.z+rand(-.04,.04),
        dir.x*s+rand(-1,1)*spread,dir.y*s+rand(-.4,1.3)*spread,dir.z*s+rand(-1,1)*spread,rand(.6,1.6),heavy?rand(.024,.042):rand(.009,.022),C.DROP); } }
  // a torn sheet of blood plus a fine red haze: what sells a cut in the first few frames
  function splash(pos,dir,size=1){
    for(let i=0;i<2;i++){const b=set(bursts[bi=(bi+1)%bursts.length],pos.x+dir.x*.12*i,pos.y+rand(-.05,.1),pos.z+dir.z*.12*i,dir.x*(1.2+i),dir.y+rand(-.1,.6),dir.z*(1.2+i),.24+i*.07,size*(.5+i*.2),i?C.SPLASH2:C.SPLASH);
      if(i){b.rot=0;b.dx=dir.x;b.dz=dir.z;b.dir=true;}else b.dir=false;}
    for(let i=0,n=count(7);i<n;i++)set(mists[mi=(mi+1)%mists.length],pos.x,pos.y,pos.z,dir.x*rand(.4,2)+rand(-.5,.5),rand(-.2,.8),dir.z*rand(.4,2)+rand(-.5,.5),rand(.25,.55),rand(.12,.34)*size,C.SMOKE); }
  function sparkBurst(pos,dir,n,heavy){ n=count(n); for(let i=0;i<n;i++){const s=rand(2.5,heavy?11:8);
      set(sparks[si=(si+1)%sparks.length],pos.x,pos.y,pos.z,(dir.x+rand(-.9,.9))*s*.7,(rand(-.5,1.1))*s*.6,(dir.z+rand(-.9,.9))*s*.7,rand(.12,.42),rand(.008,.018),C.STREAK);} }
  function flash(pos,size,r,g,b,life=.11){const f=set(flashes[fi=(fi+1)%flashes.length],pos.x,pos.y,pos.z,0,0,0,life,size,C.STAR);f.cr=r;f.cg=g;f.cb=b;}
  function smoke(x,y,z){set(smokes[ki=(ki+1)%smokes.length],x,y,z,rand(-.15,.15),rand(.2,.6),rand(-.15,.15),.55,rand(.35,.8),C.SMOKE);}
  function reset(){for(const l of [drops,mists,bursts,sparks,flashes,smokes])for(const p of l)p.life=0; for(const s of splats){s.m.count=0;s.i=0;}}

  function update(dt){
    for(const p of drops){ if(p.life<=0)continue; p.life-=dt; p.vy-=9.8*dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt;
      if(p.y<.015){ if(Math.random()<.1){const a=Math.atan2(p.vx,p.vz)-Math.PI/2; if(p.vx*p.vx+p.vz*p.vz>2)decal(p.x,p.z,rand(.2,.55),0,a); else decal(p.x,p.z,rand(.12,.4));} p.life=0; continue; }
      const sp=Math.hypot(p.vx,p.vy,p.vz)+1e-4, len=p.r*(2.4+Math.min(sp,6)*.75);
      alpha.push(p.x,p.y,p.z,p.r*2.3,len,.15,.003,.006,Math.min(1,p.life*5),C.DROP,0,p.vx/sp,p.vy/sp,p.vz/sp); }
    for(const p of bursts){ if(p.life<=0)continue; p.life-=dt; const t=1-p.life/p.max; p.x+=p.vx*dt; p.y+=p.vy*dt-t*dt*.9; p.z+=p.vz*dt; const s=p.r*(.45+1.05*Math.sqrt(clamp01(t)));
      const a=clamp01((1-t)*1.9)*.93; if(p.dir)alpha.push(p.x,p.y,p.z,s*.85,s*1.2,.14,.002,.005,a,p.cell,0,p.dx,.22,p.dz); else alpha.push(p.x,p.y,p.z,s,s,.14,.002,.005,a,p.cell,p.rot); }
    for(const p of mists){ if(p.life<=0)continue; p.life-=dt; const t=1-p.life/p.max; p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt; p.vx*=1-dt*4; p.vz*=1-dt*4; p.vy-=dt*1.4;
      const s=p.r*(1+t*2.2); alpha.push(p.x,p.y,p.z,s,s,.09,.002,.006,(1-t)*.55,C.SMOKE,p.rot); }
    for(const p of smokes){ if(p.life<=0)continue; p.life-=dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt; const s=p.r*(1+(p.max-p.life)); alpha.push(p.x,p.y,p.z,s,s,.004,.001,.008,p.life/p.max*.85,C.SMOKE,p.rot); }
    for(const p of sparks){ if(p.life<=0)continue; p.life-=dt; p.vy-=12*dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt; if(p.y<.02){p.y=.02;p.vy*=-.4;p.vx*=.6;p.vz*=.6;}
      const sp=Math.hypot(p.vx,p.vy,p.vz)+1e-4, k=p.life/p.max; add.push(p.x,p.y,p.z,p.r*2,.04+sp*.028,6*k+1,3*k*k+.3,1.2*k*k*k,Math.min(1,k*2),C.STREAK,0,p.vx/sp,p.vy/sp,p.vz/sp); }
    for(const p of flashes){ if(p.life<=0)continue; p.life-=dt; const k=clamp01(p.life/p.max), s=p.r*(1.3-k*.5); add.push(p.x,p.y,p.z,s,s,p.cr,p.cg,p.cb,k,C.STAR,p.rot);
      add.push(p.x,p.y,p.z,s*1.5,s*1.5,p.cr*.3,p.cg*.3,p.cb*.3,k,C.GLOW); }
    for(const s of splats)for(let i=0;i<s.m.count;i++){const d=s.d[i];if(!d.grow)continue;d.cur=Math.min(d.size,d.cur+dt*d.size*.22);if(d.cur>=d.size)d.grow=false;writeSplat(s,i);}
  }
  const flush=()=>{add.flush();alpha.flush();};
  return {atlas,add,alpha,spray,splash,sparkBurst,flash,smoke,decal,update,flush,reset};
}

// ---------- sword trail: a ribbon swept by the blade, smoothed between animation frames ----------
const SAMPLES=14, SUB=7;
export class Trail{
  constructor(scene,actor){
    this.bone=actor.bones.weapon; this.tip=new THREE.Vector3(0,1,0); this.base=new THREE.Vector3(0,.25,0);
    // find the blade in the sword mesh's own vertices, so a new model needs no new numbers
    let sword=null; actor.root.traverse(o=>{if(o.isSkinnedMesh&&/sword/i.test(o.name+' '+(o.parent?.name||'')))sword=o;});
    if(sword&&this.bone){ const i=sword.skeleton.bones.indexOf(this.bone); if(i>=0){ const M=new THREE.Matrix4().multiplyMatrices(sword.skeleton.boneInverses[i],sword.bindMatrix), v=new THREE.Vector3(), pos=sword.geometry.attributes.position; let far=0;
        for(let k=0;k<pos.count;k++){v.fromBufferAttribute(pos,k).applyMatrix4(M);const d=v.lengthSq();if(d>far){far=d;this.tip.copy(v);}}
        this.base.copy(this.tip).multiplyScalar(.55); } }
    this.s=Array.from({length:SAMPLES},()=>({b:new THREE.Vector3(),t:new THREE.Vector3(),age:9,s:0})); this.n=0;
    const nv=(SAMPLES-1)*SUB+1; this.pos=new Float32Array(nv*2*3); this.al=new Float32Array(nv*2*2);
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(this.pos,3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('info',new THREE.BufferAttribute(this.al,2).setUsage(THREE.DynamicDrawUsage));
    const idx=[]; for(let i=0;i<nv-1;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);} g.setIndex(idx); g.setDrawRange(0,0);
    this.mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:{blood:{value:0}},
      vertexShader:'attribute vec2 info; varying vec2 i; void main(){i=info; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`uniform float blood; varying vec2 i; void main(){ float a=i.x, v=i.y; float edge=smoothstep(.72,.96,v)*(1.-smoothstep(.985,1.,v));
        vec3 steel=mix(vec3(.10,.14,.26),vec3(.40,.02,.015),blood); vec3 c=steel*pow(v,3.)*a*a*.45+mix(vec3(.55,.62,.80),vec3(.9,.16,.10),blood*.8)*edge*a*a*a;
        gl_FragColor=vec4(c,1.); }`});
    this.mesh=new THREE.Mesh(g,this.mat); this.mesh.frustumCulled=false; this.mesh.renderOrder=7; scene.add(this.mesh); this.geo=g;
    this._v=new THREE.Vector3(); this._d=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]; this._b=new THREE.Vector3(); this._a=new THREE.Vector3();
  }
  clear(){this.n=0;}
  // call once per frame after the mixer; `on` while the stroke is live
  update(dt,on,strength=1){
    if(!this.bone)return;
    for(let i=0;i<this.n;i++)this.s[i].age+=dt;
    while(this.n&&this.s[this.n-1].age>.17)this.n--;
    if(on&&dt>.004){ const last=this.s.pop(); this.s.unshift(last); this.n=Math.min(SAMPLES,this.n+1);
      this.bone.updateWorldMatrix(true,false); last.b.copy(this.base).applyMatrix4(this.bone.matrixWorld); last.t.copy(this.tip).applyMatrix4(this.bone.matrixWorld); last.age=0; last.s=strength; }
    let nv=0; const n=this.n;
    if(n>1){ const s=this.s, d=this._d;
      for(let i=0;i<n-1;i++){ const k0=Math.max(0,i-1),k1=i,k2=i+1,k3=Math.min(n-1,i+2), steps=i===n-2?SUB+1:SUB;
        const ks=[k0,k1,k2,k3]; for(let j=0;j<4;j++)d[j].subVectors(s[ks[j]].t,s[ks[j]].b); const len=d[1].length();
        for(let j=0;j<steps;j++){ const t=j/SUB;
          cat(this._b,s[k0].b,s[k1].b,s[k2].b,s[k3].b,t); cat(this._a,d[0],d[1],d[2],d[3],t).setLength(len);
          const age=s[k1].age+(s[k2].age-s[k1].age)*t, str=s[k1].s, a=clamp01(1-age/.17)*str;
          const o=nv*6, p=this.pos; p[o]=this._b.x;p[o+1]=this._b.y;p[o+2]=this._b.z; p[o+3]=this._b.x+this._a.x*1.04;p[o+4]=this._b.y+this._a.y*1.04;p[o+5]=this._b.z+this._a.z*1.04;
          const q=nv*4, al=this.al; al[q]=a;al[q+1]=0;al[q+2]=a;al[q+3]=1; nv++; } } }
    this.geo.setDrawRange(0,Math.max(0,nv-1)*6); this.geo.attributes.position.needsUpdate=true; this.geo.attributes.info.needsUpdate=true;
  }
}
function cat(out,a,b,c,d,t){const t2=t*t,t3=t2*t;
  const f=(p0,p1,p2,p3)=>.5*(2*p1+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t2+(3*p1-p0-3*p2+p3)*t3);
  return out.set(f(a.x,b.x,c.x,d.x),f(a.y,b.y,c.y,d.y),f(a.z,b.z,c.z,d.z));}
