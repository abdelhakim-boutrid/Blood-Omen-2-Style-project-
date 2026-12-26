// The bell cloister of Hollin: all static scenery is built here, then merged into a few meshes per quarter.
// Lamplight that never touches a fighter (ambulatory, windows, candles) is baked per vertex, so it costs no lights.
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {buildRooms} from './rooms.js';
import {paintGlass,paintBanner,paintMedallion,paintGroundMask,paintWood,paintBronze,paintStain} from './paint.js';

const TAU=Math.PI*2, V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), P2=(x,y)=>new THREE.Vector2(x,y);
let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647, rr=(a,b)=>a+rnd()*(b-a);
const clamp01=v=>v<0?0:v>1?1:v;
function vnoise(x,y,z){const h=(i,j,k)=>{const s=Math.sin(i*127.1+j*311.7+k*74.7)*43758.5453;return s-Math.floor(s);};
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);let f=x-i,g=y-j,w=z-k;f=f*f*(3-2*f);g=g*g*(3-2*g);w=w*w*(3-2*w);const L=(a,b,t)=>a+(b-a)*t;
  return L(L(L(h(i,j,k),h(i+1,j,k),f),L(h(i,j+1,k),h(i+1,j+1,k),f),g),L(L(h(i,j,k+1),h(i+1,j,k+1),f),L(h(i,j+1,k+1),h(i+1,j+1,k+1),f),g),w);}

export function buildWorld(scene,{stoneCol,stoneNrm,cobbleCol,cobbleNrm,ARENA}){
  const R=ARENA+1.2, WALL=R+3.2, N=18, STEP=TAU/N, SPRING=3.8;
  const solids=[], lights=[], candles=[];
  const canvasTex=(c,srgb=true)=>{const t=new THREE.CanvasTexture(c);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;};

  // ---------- materials ----------
  const baked=m=>{m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 glow; varying vec3 vGlow;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGlow=glow;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vGlow;').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vGlow;');};
    m.customProgramCacheKey=()=>'baked'; return m;};
  const woodT=canvasTex(paintWood()); woodT.wrapS=woodT.wrapT=THREE.RepeatWrapping;
  const mats={
    stone: baked(new THREE.MeshStandardMaterial({map:stoneCol,normalMap:stoneNrm,vertexColors:true,roughness:.88})),
    carve: baked(new THREE.MeshStandardMaterial({normalMap:stoneNrm,normalScale:P2(.5,.5),vertexColors:true,roughness:.8})),  // carved and small work: no masonry joints
    iron: baked(new THREE.MeshStandardMaterial({vertexColors:true,metalness:.75,roughness:.46})),
    wood: baked(new THREE.MeshStandardMaterial({map:woodT,vertexColors:true,roughness:.82})),
  };
  // ---------- batching ----------
  const buckets=new Map();
  const M4=()=>new THREE.Matrix4();
  function put(mat,geo,m,color=0xffffff,{cast=true,moss=1,ao=1}={}){
    let g=geo.index?geo.toNonIndexed():geo.clone(); for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);
    g.morphAttributes={}; g.clearGroups(); g.applyMatrix4(m); g.computeBoundingBox(); const c=g.boundingBox.getCenter(V());
    const q=((Math.floor((Math.atan2(c.x,c.z)+TAU)/(TAU/4)+.5))%4);
    const key=mat+'|'+(cast?1:0)+'|'+(c.z<-19.6?'r'+Math.floor(-c.z/27):q); let b=buckets.get(key); if(!b)buckets.set(key,b={mat,cast,list:[]});
    b.list.push({g,color:new THREE.Color(color),moss,ao}); }
  const mat4=(x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx)=>M4().compose(V(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),V(sx,sy,sz));
  // frame on the circle: local +z faces the court's centre, +x runs along the wall
  const frame=(a,r)=>mat4(Math.sin(a)*r,0,Math.cos(a)*r,0,a+Math.PI,0);
  const at=(F,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx)=>F.clone().multiply(mat4(x,y,z,rx,ry,rz,sx,sy,sz));
  const world=(F,x,y,z)=>V(x,y,z).applyMatrix4(F);
  const lamp=(p,color,i,r)=>lights.push({p,c:new THREE.Color(color).multiplyScalar(i),r});

  // ---------- primitives ----------
  const BOX=new THREE.BoxGeometry(1,1,1), SPH=new THREE.SphereGeometry(1,12,9), SPHL=new THREE.SphereGeometry(1,7,5), ROCK=new THREE.DodecahedronGeometry(1,0);
  const CYL=(a,b,h,s=12,open=false)=>new THREE.CylinderGeometry(a,b,h,s,1,open);
  const CONE=(r,h,s=8)=>new THREE.ConeGeometry(r,h,s);
  const lathe=(pts,seg=16)=>{const g=new THREE.LatheGeometry(pts.map(p=>P2(p[0],p[1])),seg);return g;};
  const tube=(pts,r,seg=20,sides=6)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),seg,r,sides,false);
  const rod=(mat,a,b,r,color,o,sides=7)=>{const d=b.clone().sub(a),L=d.length();put(mat,CYL(r,r,L,sides),M4().compose(a.clone().addScaledVector(d,.5),new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize()),V(1,1,1)),color,o);};
  // pointed-arch profile: half width h, radius k*2h
  const rise=(w,k=.8)=>{const r=w*k,h=w/2;return Math.sqrt(r*r-(r-h)**2);};
  const archY=(x,w,k=.8)=>{const r=w*k,h=w/2;return Math.sqrt(Math.max(0,r*r-(Math.min(Math.abs(x),h)+r-h)**2));};
  const archPts=(w,k,y0,z,n=28,x0=0)=>Array.from({length:n+1},(_,i)=>{const t=Math.cos(Math.PI*(1-i/n));const x=t*w/2;return V(x0+x,y0+archY(x,w,k),z);});
  // wall with a pointed opening, subdivided so baked light and wear have vertices to live on
  function spandrel(F,span,open,k,spring,top,depth,color){
    const n=34, pos=[];
    const tri=(a,b,c)=>pos.push(...a,...b,...c);
    const quad=(a,b,c,d)=>{tri(a,b,c);tri(a,c,d);};
    for(let i=0;i<n;i++){ const x0=-span/2+span*i/n, x1=-span/2+span*(i+1)/n;
      const y=x=>Math.abs(x)<open/2?spring+archY(x,open,k):spring;
      const a=y(x0),b=y(x1), H=5;
      for(let j=0;j<H;j++){const t=j/H,u=(j+1)/H; const l=(p,f)=>p+(top-p)*f;
        for(const [z,s] of [[depth/2,1],[-depth/2,-1]]){const A=[x0,l(a,t),z],B=[x1,l(b,t),z],Cc=[x1,l(b,u),z],D=[x0,l(a,u),z]; s>0?quad(A,B,Cc,D):quad(B,A,D,Cc);} }
      quad([x0,a,-depth/2],[x1,b,-depth/2],[x1,b,depth/2],[x0,a,depth/2]);   // soffit
      quad([x0,top,depth/2],[x1,top,depth/2],[x1,top,-depth/2],[x0,top,-depth/2]); }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.computeVertexNormals();
    put('stone',g,F,color,{cast:true,ao:0});
    // voussoirs round the opening, alternately proud, then two roll mouldings and a hood mould
    const pts=archPts(open,k,spring,0,30);
    for(let i=0;i<pts.length-1;i++){const p=pts[i],q=pts[i+1],m=p.clone().add(q).multiplyScalar(.5),d=q.clone().sub(p);const len=d.length();if(len<.02)continue;const ang=Math.atan2(d.y,d.x);
      const nx=-d.y/len,ny=d.x/len;
      for(const s of[1,-1]) put('carve',BOX,at(F,m.x+nx*.17,m.y+ny*.17,s*(depth/2),0,0,ang,len*.93,.34,i%2?.10:.06),i%2?0x968c88:0x6e6666,{ao:0,cast:false}); }
    for(const s of[1,-1]){
      put('carve',tube(archPts(open-.06,k,spring,s*(depth/2+.04)),.085,30),F,0x9c928c,{ao:0,cast:false});
      put('carve',tube(archPts(open+.3,k,spring-.02,s*(depth/2-.02)),.05,30,5),F,0x847a76,{ao:0,cast:false});
      put('carve',tube(archPts(open+.82,k,spring-.02,s*(depth/2+.06)),.07,30,5),F,0x6e6666,{ao:0,cast:false}); }
  }

  // ---------- chains ----------
  const LINK=new THREE.TorusGeometry(1,.27,5,9);
  function chain(a,b,sag=0,s=.085,color=0x4a4248,sink){
    const mid=a.clone().add(b).multiplyScalar(.5); mid.y-=sag*2; const curve=new THREE.QuadraticBezierCurve3(a,mid,b);
    const n=Math.max(2,Math.round(curve.getLength()/(s*1.9))), up=V(0,1,0), X=V(), Yv=V(), Z=V();
    for(let i=0;i<=n;i++){const t=i/n,p=curve.getPointAt(t),d=curve.getTangentAt(t).normalize();
      X.copy(Math.abs(d.y)>.95?V(1,0,0):up).cross(d).normalize(); Z.copy(d).cross(X).normalize();
      if(i%2)Yv.copy(Z); else Yv.copy(X);
      const m=M4().makeBasis(Yv,d,Yv.clone().cross(d)).scale(V(s*.7,s*1.3,s*.7)); m.setPosition(p);
      if(sink)sink(LINK,m); else put('iron',LINK,m,color,{cast:false,moss:0,ao:0}); } }

  // ---------- candles ----------
  function candle(x,y,z,h,r=.035){ put('carve',CYL(r,r*1.08,h,8),mat4(x,y+h/2,z),0xcdbb98,{cast:false,moss:0,ao:0});
    put('carve',SPHL,mat4(x+r*.7,y+h-.03,z,0,0,0,r*.45,r*1.4,r*.45),0xd8c8a4,{cast:false,moss:0,ao:0});
    candles.push({x,y:y+h+.06,z,p:rnd()*9}); }
  function candleCluster(c,n,spread,light=true){
    put('carve',CYL(spread*.9,spread*1.15,.025,12),mat4(c.x,c.y+.012,c.z),0xb9a887,{cast:false,moss:0,ao:0});
    for(let i=0;i<n;i++){const a=rr(0,TAU),d=Math.sqrt(rnd())*spread;candle(c.x+Math.cos(a)*d,c.y,c.z+Math.sin(a)*d,rr(.09,.34),rr(.022,.042));}
    if(light){lamp(V(c.x,c.y+.55,c.z),0xff8a30,5,2.8);} }

  // ---------- rubble ----------
  function rubble(c,n,spread,size){ for(let i=0;i<n;i++){const a=rr(0,TAU),d=rnd()*rnd()*spread,s=rr(.35,1)*size*(1-d/spread*.6);
      const blocky=rnd()<.4; put('stone',blocky?BOX:ROCK,mat4(c.x+Math.cos(a)*d,c.y+s*.35,c.z+Math.sin(a)*d,rr(-.4,.4),rr(0,TAU),rr(-.4,.4),s*(blocky?1.9:1),s*(blocky?.9:.65),s*(blocky?1.1:.9)),0xb4aaa4,{cast:s>.14}); } }

  // ---------- clustered pier ----------
  function pier(a,r,i,{great=false,gargoyle=false}={}){
    const F=frame(a,r), k=great?1.45:1;
    put('stone',CYL(.74*k,.78*k,.2,8),at(F,0,.1,0,0,TAU/16,0),0xb0a6a0);
    put('carve',lathe([[0,0],[.68,0],[.7,.08],[.66,.15],[.56,.2],[.55,.27],[.61,.33],[.6,.39],[.5,.44],[0,.44]],16),at(F,0,.2,0,0,0,0,k,1,k),0xa89e98);
    put('carve',CYL(.3*k,.31*k,3.1,8),at(F,0,2.05,0,0,TAU/16,0),0x9c928e);
    for(let c=0;c<8;c++){const ca=c/8*TAU+TAU/16, small=c%2, d=(small?.34:.39)*k, rad=(small?.055:.105)*k, x=Math.sin(ca)*d, z=Math.cos(ca)*d;
      put('carve',CYL(rad,rad,2.75,9,true),at(F,x,2.0,z),small?0x857b7c:0xb6aca4);
      put('carve',lathe([[rad,0],[rad*1.7,.03],[rad*1.65,.08],[rad,.14]],9),at(F,x,.62,z),0x9a908a,{cast:false}); }
    for(const y of[1.95]){put('carve',lathe([[.38,0],[.53,.03],[.55,.08],[.5,.13],[.38,.16]],16),at(F,0,y,0,0,0,0,k,1,k),0x948a86,{cast:false});}
    // capital: bell, two tiers of curled leaves, octagonal abacus
    put('carve',lathe([[.40,0],[.52,.02],[.52,.08],[.43,.1],[.45,.25],[.53,.36],[.66,.44],[.67,.46],[0,.46]],16),at(F,0,3.2,0,0,0,0,k,1,k),0xaca29a);
    for(let t=0;t<2;t++)for(let c=0;c<8;c++){const ca=(c+t*.5)/8*TAU, br=(t?.52:.44)*k, y=3.34+t*.14;
      const L=at(F,Math.sin(ca)*br,y,Math.cos(ca)*br,0,ca,0);
      put('carve',SPHL,at(L,0,0,.02,.55,0,0,.085*(t?1.1:.9),.15,.035),0xc0b6ac,{cast:false});
      put('carve',SPHL,at(L,0,.13,.085,0,0,0,.055,.045,.055),0xcbc1b4,{cast:false}); }
    put('stone',CYL(.78*k,.69*k,.12,8),at(F,0,3.72,0,0,TAU/16,0),0xb8aea8);
    put('stone',CYL(.74*k,.78*k,.09,8),at(F,0,3.825,0,0,TAU/16,0),0x9a908c);
    solids.push({x:Math.sin(a)*r,z:Math.cos(a)*r,r:.6*k});
    // responding shaft up the face, parapet pinnacle
    const top=great?13.1:8.35;
    put('carve',CYL(.11*k,.13*k,top-3.86,8,true),at(F,0,(top+3.86)/2,.46*k),0xa49a94,{ao:0});
    for(const y of[5.3,top-.45])put('carve',lathe([[.11,0],[.2,.05],[.2,.1],[.11,.14]],8),at(F,0,y,.46*k,0,0,0,k,1,k),0x948a86,{cast:false,ao:0});
    put('stone',BOX,at(F,0,top+.28,.28*k,0,0,0,.52*k,.6,.52*k),0x8e8484,{ao:0});
    put('carve',CONE(.34*k,1.35*k,4),at(F,0,top+.58+.675*k,.28*k,0,TAU/8,0),0x6f6668,{ao:0});
    put('carve',SPHL,at(F,0,top+.6+1.36*k,.28*k,0,0,0,.09*k),0x8a8080,{ao:0,cast:false});
    for(let c=1;c<4;c++)for(const s of[-1,1]) put('carve',SPHL,at(F,s*(.25-c*.055)*k,top+.55+c*.3*k,.28*k+(.25-c*.055)*k*.7,0,0,0,.055*k),0x8a8080,{ao:0,cast:false});
    if(gargoyle)gargoyleAt(at(F,0,5.55,.56));
  }

  function gargoyleAt(F){ const col=0x827a78, o={ao:0,moss:1.6};
    put('stone',BOX,at(F,0,-.22,-.02,0,0,0,.52,.2,.5),0x9a908c,o); put('stone',BOX,at(F,0,-.45,-.1,0,0,0,.36,.3,.32),0x7c7474,o); put('carve',CONE(.2,.34,4),at(F,0,-.76,-.1,Math.PI,TAU/8,0),0x6c6466,o);
    put('carve',SPH,at(F,0,.14,.04,-.5,0,0,.21,.22,.3),col,o);                  // hips
    put('carve',SPH,at(F,0,.33,.22,-.75,0,0,.22,.3,.19),col,o);                // chest
    for(const s of[-1,1]){ put('carve',SPH,at(F,s*.19,.1,.1,-.3,0,0,.1,.19,.22),col,o);
      rod('carve',world(F,s*.14,.38,.3),world(F,s*.17,-.08,.36),.052,col,o); put('carve',SPHL,at(F,s*.17,-.085,.4,0,0,0,.075,.045,.11),col,o);
      for(const t of[-1,0,1])put('carve',CONE(.018,.09,4),at(F,s*.17+t*.04,-.11,.51,Math.PI*.62,0,0),0x585052,o);
      // bat wing: membrane with scalloped edge and bone struts
      const sh=new THREE.Shape(); sh.moveTo(0,0); sh.lineTo(.26,.5); sh.lineTo(.62,.74); sh.quadraticCurveTo(.55,.5,.72,.36); sh.quadraticCurveTo(.5,.26,.56,.08); sh.quadraticCurveTo(.34,.1,.32,-.1); sh.quadraticCurveTo(.16,-.02,0,-.14);
      const w=new THREE.ExtrudeGeometry(sh,{depth:.025,bevelEnabled:false,curveSegments:6}); const L=at(F,s*.13,.42,.08,0,s>0?.35:Math.PI-.35,0);
      put('carve',w,L,0x6a6264,o);
      for(const [x,y] of[[.62,.74],[.72,.36],[.56,.08]])rod('carve',world(L,0,0,.012),world(L,.26,.5,.012).lerp(world(L,x,y,.012),x===.62?1:.92),.022,0x948a88,o,5); }
    rod('carve',world(F,0,.46,.3),world(F,0,.6,.5),.09,col,o,8);                // neck
    put('carve',SPH,at(F,0,.64,.55,.25,0,0,.13,.12,.15),col,o);                 // skull
    put('carve',SPH,at(F,0,.61,.69,.2,0,0,.07,.055,.12),col,o);                 // muzzle
    put('carve',BOX,at(F,0,.53,.66,.55,0,0,.1,.028,.19),0x6a6264,o);            // hanging jaw
    for(const s of[-1,1]){ put('carve',tube([V(s*.07,.72,.54),V(s*.15,.86,.48),V(s*.17,.94,.34),V(s*.13,.93,.24)],.026,10,5),F,0xa49a90,o);
      put('carve',CONE(.035,.15,4),at(F,s*.13,.66,.5,0,0,-s*1.1),col,o); put('carve',SPHL,at(F,s*.06,.66,.67,0,0,0,.022),0x241f22,o);
      put('carve',CONE(.014,.06,4),at(F,s*.035,.565,.76,Math.PI,0,0),0xbab0a0,o); }
    put('carve',tube([V(0,.05,-.14),V(.2,-.12,.06),V(.27,-.3,.02),V(.16,-.42,.1)],.032,12,5),F,col,o);
  }

  // ---------- glass, banners, stains: textured flats with their own UVs ----------
  const flats={glass:[],banner:[],stain:[]};
  function uvInto(g,u0,v0,u1,v1){g.computeBoundingBox();const b=g.boundingBox,p=g.attributes.position,uv=new Float32Array(p.count*2);
    for(let i=0;i<p.count;i++){uv[i*2]=u0+(u1-u0)*(p.getX(i)-b.min.x)/(b.max.x-b.min.x);uv[i*2+1]=v0+(v1-v0)*(p.getY(i)-b.min.y)/(b.max.y-b.min.y);}
    g.setAttribute('uv',new THREE.BufferAttribute(uv,2));return g;}
  const flat=(kind,g,m)=>{g=g.index?g.toNonIndexed():g;g.applyMatrix4(m);flats[kind].push(g);};
  const GW=1.9, SILL=1.0, SPR=4.0;
  function lancet(w,h){const s=new THREE.Shape(),hw=w/2,top=rise(w,.8);s.moveTo(-hw,0);s.lineTo(hw,0);for(let i=20;i>=0;i--){const x=(i/10-1)*hw;s.lineTo(x,h-top+archY(x,w,.8));}return s;}
  function stainedWindow(F,design,sill=SILL,w=GW,h=SPR+rise(GW)-SILL,light=true){
    const sh=lancet(w,h), top=rise(w,.8), spring=h-top;
    const g=new THREE.ShapeGeometry(sh,12); uvInto(g,design*.25,1-640/1024,design*.25+.25,1); flat('glass',g,at(F,0,sill,.05));
    // moulded surround standing proud of the glass, sill and hood
    const outer=lancet(w+.6,h+.42), hole=lancet(w,h); const sp=hole.getPoints(20); const path=new THREE.Path(sp.map(p=>P2(p.x,p.y+.24))); outer.holes.push(path);
    put('stone',new THREE.ExtrudeGeometry(outer,{depth:.24,bevelEnabled:true,bevelSize:.05,bevelThickness:.05,bevelSegments:1,curveSegments:10}),at(F,0,sill-.24,.04),0x9a908c,{ao:0,cast:false});
    put('stone',BOX,at(F,0,sill-.14,.24,.25,0,0,w+.85,.16,.44),0xaaa09a,{ao:0});
    for(const [o,r] of[[.0,.07],[.66,.075]]) put('carve',tube(archPts(w+o,.8,sill+spring,.33),r,24),F,0xa0968e,{ao:0,cast:false});
    for(const s of[-1,1])put('carve',CYL(.075,.075,spring,8),at(F,s*w/2,sill+spring/2,.3),0xa0968e,{ao:0,cast:false});
    // tracery: mullion, twin lancets, quatrefoil
    const col=0x625a5e, sub=sill+spring-.45, t={ao:0,cast:false};
    put('carve',BOX,at(F,0,sill+(sub-sill)/2+.1,.12,0,0,0,.09,sub-sill+.2,.1),col,t);
    for(const s of[-1,1])put('carve',tube(archPts(w/2,.85,sub,.12,16,s*w/4),.05,18,5),F,col,t);
    const cy=sill+spring+top*.34, cr=w*.19;
    put('carve',new THREE.TorusGeometry(cr,.055,6,24),at(F,0,cy,.12),col,t);
    for(let k=0;k<4;k++){const a=k*TAU/4+TAU/8;put('carve',new THREE.TorusGeometry(cr*.42,.03,5,14),at(F,Math.cos(a)*cr*.52,cy+Math.sin(a)*cr*.52,.12),col,t);}
    for(let y=sill+.75;y<sub;y+=.75)put('iron',BOX,at(F,0,y,.085,0,0,0,w,.025,.025),0x1c181c,{cast:false,moss:0,ao:0});
    if(light){const c=[0x5a78d8,0xd87028,0x9a3450,0x3f9a86][design]; lamp(world(F,0,2.7,.9),c,5.5,3.6);} }

  function roseWindow(F,y,r){
    const g=new THREE.CircleGeometry(r,48); uvInto(g,0,0,384/1024,384/1024); flat('glass',g,at(F,0,y,.05));
    const col=0x70666a,t={ao:0,cast:false};
    for(const [k,th] of[[1.02,.17],[1.14,.08],[.72,.06],[.27,.07]])put('carve',new THREE.TorusGeometry(r*k,th,6,48),at(F,0,y,.14),k>1?0x9a908c:col,t);
    for(let i=0;i<12;i++){const a=i*TAU/12;rod('carve',world(F,Math.cos(a)*r*.27,y+Math.sin(a)*r*.27,.13),world(F,Math.cos(a)*r*.72,y+Math.sin(a)*r*.72,.13),.045,col,t,6);
      const b=a+TAU/24;put('carve',new THREE.TorusGeometry(r*.15,.045,5,16),at(F,Math.cos(b)*r*.86,y+Math.sin(b)*r*.86,.13),col,t);} }

  function banner(F,y,w,h){
    const g=new THREE.PlaneGeometry(w,h,8,20),p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setZ(i,Math.sin(p.getX(i)*7)*.055*(1.2-(p.getY(i)/h+.5))+Math.sin(p.getY(i)*2.1+p.getX(i)*3)*.03);
    g.computeVertexNormals(); flat('banner',g,at(F,0,y,0));
    rod('iron',world(F,-w*.62,y+h/2+.03,0),world(F,w*.62,y+h/2+.03,0),.035,0x3a3034,{cast:false});
    for(const s of[-1,1])put('iron',SPHL,at(F,s*w*.64,y+h/2+.03,0,0,0,0,.07),0x8a6a34,{cast:false,moss:0,ao:0}); }

  // ---------- figures ----------
  function bearer(F,h=1){ // hooded Tithe-bearer holding up a cup
    const G=at(F,0,0,0,0,0,0,h), o={ao:.5}, col=0x968c88;
    put('stone',CYL(.62,.7,.18,8),at(G,0,.09,0),0xa89e98,o); put('stone',BOX,at(G,0,.55,0,0,0,0,.9,.74,.8),0x948a86,o); put('stone',BOX,at(G,0,.98,0,0,0,0,1.02,.12,.92),0xaaa09a,o);
    for(const s of[-1,1])put('carve',tube(archPts(.3,.85,.45,.42,10,s*.19),.022,12,4),G,0x5c5456,{cast:false});
    const robe=lathe([[0,0],[.46,0],[.4,.3],[.31,.9],[.25,1.3],[.28,1.55],[.22,1.72],[0,1.76]],40); const p=robe.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),k=1+(Math.sin(a*11+y*.8)*.11+Math.sin(a*5)*.06)*clamp01(1.4-y);p.setXYZ(i,x*k,y,z*k*.82);} robe.computeVertexNormals();
    put('carve',robe,at(G,0,1.04,0),col,o);
    put('carve',SPH,at(G,0,2.55,-.02,0,0,0,.36,.2,.24),col,o);
    put('carve',SPH,at(G,0,2.86,.0,.18,0,0,.23,.27,.24),0xa29894,o);                 // hood
    put('carve',SPH,at(G,0,2.82,.135,.15,0,0,.14,.18,.13),0x141014,{ao:0,moss:0});       // the dark inside it
    put('carve',new THREE.TorusGeometry(.165,.038,6,18),at(G,0,2.835,.21,.18,0,0,1,1.22,1),0xaca29a,o);
    put('carve',CONE(.14,.4,8),at(G,0,3.04,-.13,-.75,0,0),0x968c88,o);
    for(const s of[-1,1]){rod('carve',world(G,s*.29,2.55,0),world(G,s*.34,2.12,.17),.085,col,o,8); rod('carve',world(G,s*.34,2.12,.17),world(G,s*.07,2.3,.42),.075,col,o,8);
      put('carve',CONE(.13,.34,8),at(G,s*.3,1.94,.2),0x827874,o); put('carve',SPHL,at(G,s*.065,2.31,.44,0,0,0,.055,.07,.06),0xb8aea4,o);}
    put('carve',lathe([[0,0],[.09,.01],[.03,.05],[.03,.1],[.11,.18],[.13,.26],[.11,.26],[.09,.19],[0,.17]],14),at(G,0,2.3,.45),0xa8884c,{ao:0,moss:0});
    put('carve',CYL(.1,.1,.012,14),at(G,0,2.54,.45),0x6a0508,{ao:0,moss:0});
    for(let k=0;k<3;k++)rod('carve',world(G,-.03+k*.03,2.53,.55-Math.abs(k-1)*.015),world(G,-.035+k*.035,2.53-rr(.12,.3),.56),.008,0x6a0508,{ao:0,moss:0},4);
    solids.push({x:world(F,0,0,0).x,z:world(F,0,0,0).z,r:.75*h}); }

  function tomb(F){ const o={ao:.6}, col=0x9a908a;   // recumbent effigy on an arcaded chest
    put('stone',BOX,at(F,0,.08,0,0,0,0,2.5,.16,1.15),0x8a8080,o); put('stone',BOX,at(F,0,.5,0,0,0,0,2.2,.68,.9),0xa29892,o); put('stone',BOX,at(F,0,.9,0,0,0,0,2.42,.13,1.08),0xb0a69e,o);
    for(let k=0;k<5;k++){const x=-.84+k*.42; put('carve',tube(archPts(.3,.85,.5,.47,10,x),.028,12,4),F,0xc0b6ac,{cast:false}); put('carve',BOX,at(F,x,.42,.452,0,0,0,.27,.44,.015),0x4e474a,{cast:false});
      for(const s of[-1,1])put('carve',CYL(.022,.022,.36,6),at(F,x+s*.15,.34,.47),0xb6aca2,{cast:false});}
    const robe=lathe([[0,0],[.12,.02],[.16,.25],[.21,.8],[.27,1.2],[.25,1.42],[.1,1.5],[0,1.5]],24); const p=robe.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),k=1+Math.sin(a*9+y)*.1;p.setXYZ(i,x*k,y,z*k*.62);} robe.computeVertexNormals();
    put('carve',robe,at(F,-.86,1.1,0,0,0,-TAU/4),col,o);
    put('stone',BOX,at(F,.84,1.02,0,0,0,.14,.4,.12,.56),0x8c8284,o);
    put('carve',SPH,at(F,.82,1.19,0,0,0,0,.15,.13,.13),0xaaa098,o);
    put('carve',CONE(.14,.36,4),at(F,1.02,1.22,0,0,0,-TAU/4+.12,1,1,.7),0x8a806c,o);   // mitre
    for(const s of[-1,1]){rod('carve',world(F,.42,1.16,s*.24),world(F,.18,1.3,s*.04),.06,col,o); put('carve',SPHL,at(F,-.9,1.14,s*.08,0,0,.3,.07,.12,.06),col,o);}
    put('carve',SPHL,at(F,.14,1.33,0,0,0,0,.11,.05,.05),0xb8aea4,o);
    put('iron',BOX,at(F,-.2,1.325,0,0,0,0,.9,.02,.05),0x55505a,{ao:0,moss:0}); put('iron',BOX,at(F,.2,1.33,0,0,0,0,.03,.03,.24),0x8a6a34,{ao:0,moss:0});
  }

  function skeleton(F){ const col=0xb3a68a,o={cast:false,moss:.4,ao:0};
    put('carve',SPH,at(F,.02,.62,.04,.35,0,.25,.1,.115,.11),col,o); put('carve',BOX,at(F,0,.52,.1,.3,0,.25,.09,.04,.07),col,o);
    for(const s of[-1,1])put('carve',SPHL,at(F,.02+s*.038,.62,.14,0,0,0,.024,.028,.012),0x100c0c,o);
    rod('carve',world(F,0,.08,-.1),world(F,0,.5,0),.022,col,o,5);
    for(let k=0;k<5;k++)put('carve',new THREE.TorusGeometry(.13-k*.011,.012,4,14,Math.PI*1.7),at(F,0,.42-k*.065,-.02-k*.012,Math.PI/2,0,-.35*Math.PI),col,o);
    for(const s of[-1,1]){rod('carve',world(F,s*.14,.44,0),world(F,s*.24,.2,.06),.02,col,o,5);rod('carve',world(F,s*.24,.2,.06),world(F,s*.14,.04,.24),.017,col,o,5);
      rod('carve',world(F,s*.07,.05,-.08),world(F,s*.2,.2,.24),.028,col,o,5);rod('carve',world(F,s*.2,.2,.24),world(F,s*.26,-.22,.4),.022,col,o,5);} }
  function cage(F,y,hang){ const iron=0x4a3c36,o={cast:false,moss:0,ao:0};
    for(let k=0;k<12;k++){const a=k*TAU/12,x=Math.sin(a)*.5,z=Math.cos(a)*.5;
      put('iron',CYL(.02,.02,1.3,5),at(F,x,y+.65,z),iron,o); put('iron',tube([V(x,y+1.3,z),V(x*.8,y+1.58,z*.8),V(x*.3,y+1.74,z*.3),V(0,y+1.78,0)],.018,8,4),F,iron,o); }
    for(const yy of[0,.55,1.3])put('iron',new THREE.TorusGeometry(.5,.032,5,24),at(F,0,y+yy,0,Math.PI/2,0,0),0x5a483c,o);
    put('iron',CYL(.5,.34,.08,16),at(F,0,y-.02,0),iron,o); put('iron',CONE(.09,.22,6),at(F,0,y-.16,0,Math.PI,0,0),iron,o);
    put('iron',new THREE.TorusGeometry(.09,.03,5,12),at(F,0,y+1.86,0),iron,o); skeleton(at(F,0,y+.1,-.05));
    chain(world(F,0,y+1.95,0),world(F,0,hang,0),0,.075); }
  function gallows(F){ const w=0x8a6a50;
    for(const x of[-1.05,1.05]){put('wood',BOX,at(F,x,1.7,0,0,0,0,.2,3.4,.2),w); put('stone',BOX,at(F,x,.14,0,0,0,0,.42,.28,.42),0x948a86);
      rod('wood',world(F,x,2.7,0),world(F,x*.55,3.3,0),.07,w,undefined,4);}
    put('wood',BOX,at(F,0,3.42,0,0,0,0,2.6,.22,.24),w);
    for(const [x,d] of[[-.4,1.0],[.45,.75]]){rod('wood',world(F,x,3.32,0),world(F,x,3.32-d,0),.022,0xb09a6c,{cast:false},5);
      put('wood',new THREE.TorusGeometry(.14,.03,5,16),at(F,x,3.32-d-.15,0,0,0,0,.85,1.15,1),0xb09a6c,{cast:false}); put('wood',CYL(.045,.045,.12,7),at(F,x,3.32-d,0),0x8a764e,{cast:false});} }
  function breakingWheel(F){ const w=0x6c503c;
    put('wood',CYL(.09,.12,2.3,8),at(F,0,1.15,0),w); const c=at(F,0,2.45,.02,0,0,.2);
    put('wood',new THREE.TorusGeometry(.72,.07,6,30),c,w); put('iron',new THREE.TorusGeometry(.8,.024,5,30),c,0x4a3a34,{moss:0}); put('wood',CYL(.15,.15,.24,10),at(c,0,0,0,Math.PI/2,0,0),w);
    for(let k=0;k<8;k++){const a=k*TAU/8;rod('wood',world(c,0,0,0),world(c,Math.cos(a)*.72,Math.sin(a)*.72,0),.038,w);put('iron',CONE(.04,.16,6),at(c,Math.cos(a)*.9,Math.sin(a)*.9,0,0,0,a-TAU/4),0x55484a,{cast:false,moss:0});}
    chain(world(c,.5,-.5,.08),world(F,.55,.05,.25),.12,.055); }

  // ====================== the arcade ======================
  const RM=R*Math.cos(STEP/2), chord=2*R*Math.sin(STEP/2), wallW=2*WALL*Math.tan(STEP/2)+.04;
  const APSE=new Set([8,9]);
  for(let i=0;i<N;i++){ if(i===9)continue; const great=i===8||i===10; pier(i*STEP,R,i,{great,gargoyle:!great&&i%2===1}); }

  function outerWall(F,h){
    const g=new THREE.PlaneGeometry(wallW,h,16,Math.round(h*2.6)); put('stone',g,at(F,0,h/2,0),0x8d8690,{cast:false});
    put('stone',BOX,at(F,0,.34,.2,0,0,0,wallW,.48,.4),0x9a9096,{cast:false});      // stone bench
    put('stone',BOX,at(F,0,.6,.24,0,0,0,wallW,.08,.52),0xaca2a2,{cast:false});
    put('stone',BOX,at(F,0,h,.06,0,0,0,wallW,.24,.34),0x968c90,{cast:false,ao:0});
    for(let k=0;k<6;k++)put('stone',BOX,at(F,-wallW/2+(k+.5)*wallW/6,h+.38,0,0,0,0,wallW/6*.56,.55,.36),0x827a80,{cast:false,ao:0});
    for(let k=0;k<9;k++)put('stone',BOX,at(F,-wallW/2+(k+.5)*wallW/9,h-.3,.1,0,0,0,.16,.26,.24),0x726a70,{cast:false,ao:0});
  }
  // groin vault over one bay of the walk, with ribs that follow the groins exactly
  function vault(i){
    const a0=i*STEP+STEP/2, RISE=rise(chord-.8), r0=R+.28, r1=WALL-.03;
    const prof=t=>archY(t,2,.8)/rise(2,.8);
    const pt=(u,v,drop=0)=>{const a=a0+u*STEP/2, r=r0+(r1-r0)*(v+1)/2;return V(Math.sin(a)*r,SPRING+.05+RISE*Math.max(prof(u),prof(v))-drop,Math.cos(a)*r);};
    const n=18,pos=[]; for(let j=0;j<n;j++)for(let k=0;k<n;k++){const u0=j/n*2-1,u1=(j+1)/n*2-1,v0=k/n*2-1,v1=(k+1)/n*2-1;
      const A=pt(u0,v0),B=pt(u1,v0),Cc=pt(u1,v1),D=pt(u0,v1); for(const p of[A,B,Cc,A,Cc,D])pos.push(p.x,p.y,p.z);}
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.computeVertexNormals();
    const nm=g.attributes.normal; if(nm.getY(0)>0){for(let k=0;k<pos.length;k+=9)for(let c=0;c<3;c++){const t=pos[k+3+c];pos[k+3+c]=pos[k+6+c];pos[k+6+c]=t;} g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.computeVertexNormals();}
    put('stone',g,M4(),0x6e6874,{cast:false,ao:0,moss:0});
    const line=(f,r,color,seg=22)=>put('carve',tube(Array.from({length:seg+1},(_,k)=>{const [u,v]=f(Math.cos(Math.PI*(1-k/seg)));return pt(u,v,r*.55);}),r,seg,5),M4(),color,{cast:false,ao:0,moss:0});
    line(t=>[t,t],.085,0xa89e9a); line(t=>[t,-t],.085,0xa89e9a); line(t=>[-.985,t],.11,0x968c8c); line(t=>[.985,t],.11,0x968c8c); line(t=>[t,.99],.08,0x8a8084);
    const c=pt(0,0,.12); put('carve',SPH,mat4(c.x,c.y,c.z,0,0,0,.24,.13,.24),0xb0a69c,{cast:false,ao:0,moss:0});
    put('carve',new THREE.TorusGeometry(.22,.045,6,16),mat4(c.x,c.y-.03,c.z,Math.PI/2,0,0),0x8a7a5c,{cast:false,ao:0,moss:0});
    return c; }

  const types=[0,1,2,0,3,1,2,0, -1,-1, 0,1,4,0,3,2,0,1];
  const stains=[];
  for(let i=0;i<N;i++){ if(APSE.has(i))continue;
    const am=i*STEP+STEP/2, type=types[i], F=frame(am,RM), W=frame(am,WALL), key=vault(i);
    spandrel(F,chord,chord-.8,.8,SPRING+.1,8.1,.5,0x9e9490);
    // oculus in the spandrel, string course, corbel table, crenels
    for(const s of[-1,1]){const x=s*chord*.34,y=7.25; put('carve',new THREE.TorusGeometry(.27,.055,6,22),at(F,x,y,.27),0x9a908c,{cast:false,ao:0});
      for(let k=0;k<3;k++){const a=k*TAU/3+TAU/4;put('carve',new THREE.TorusGeometry(.115,.026,5,12),at(F,x+Math.cos(a)*.12,y+Math.sin(a)*.12,.27),0x847a78,{cast:false,ao:0});}
      put('carve',new THREE.CircleGeometry(.26,18),at(F,x,y,.256),0x1a1418,{cast:false,ao:0,moss:0}); }
    put('stone',BOX,at(F,0,8.2,.08,0,0,0,chord+.04,.22,.78),0xaaa09a,{ao:0});
    for(let k=0;k<9;k++)put('stone',BOX,at(F,-chord/2+(k+.5)*chord/9,7.97,.3,0,0,0,.15,.25,.22),0x7a7274,{ao:0,cast:false});
    for(let k=0;k<4;k++){const x=-chord/2+(k+.5)*chord/4; if(Math.abs(x)>chord/2-.7)continue; put('stone',BOX,at(F,x,8.62,.05,0,0,0,.6,.62,.44),0x8c8482,{ao:0}); put('stone',BOX,at(F,x,8.97,.05,0,0,0,.72,.12,.54),0xa0968e,{ao:0,cast:false});}
    outerWall(W,8.4);
    lamp(world(frame(am,R+1.5),0,4.6,0),i%2?0x3e58b0:0x9a4a20,3.6,6.2);
    if(type===0||type===4){ stainedWindow(W,type===4?3:[0,1,2][(i/3|0)%3]);
      if(type===4){tomb(at(W,0,0,1.05)); candleCluster(world(W,1.55,0,.95),9,.26); candleCluster(world(W,-1.55,0,.95),7,.22,false);}
      else if(i%2){candleCluster(world(W,-1.5,0,.8),7,.22); rubble(world(W,1.8,0,.9),12,.8,.16);} else rubble(world(W,-1.7,0,.9),16,1,.2); }
    if(type===1){ banner(at(W,0,0,.16),3.9,1.5,4.2); tomb(at(W,0,0,1.0)); candleCluster(world(W,-1.55,0,.85),8,.24); candleCluster(world(W,1.55,0,.85),6,.2,false);
      for(const s of[-1,1]){const p=world(W,s*2.2,0,.18); put('iron',CYL(.04,.04,.5,6),at(W,s*2.2,2.6,.2,.5,0,0),0x3a3034,{cast:false}); candle(world(W,s*2.2,0,.34).x,2.83,world(W,s*2.2,0,.34).z,.2,.035); lamp(world(W,s*2.2,3.1,.8),0xff8a30,4,2.6);} }
    if(type===2){ stainedWindow(W,[2,0,1][i%3]); const C0=frame(am,R+1.75); cage(at(C0,0,0,0,0,rr(-.6,.6),0),2.05,key.y-.1); rubble(world(C0,.9,0,-.2),18,1.1,.17);
      stains.push(at(W,1.95,2.0,.02)); }
    if(type===3){ const G=frame(am,R+1.9); if(i===4)gallows(at(G,0,0,0,0,.12,0)); else {breakingWheel(at(G,.7,0,0,0,-.25,0));gallows(at(G,-1,0,-.6,0,.5,0));}
      banner(at(W,0,0,.16),4.3,1.3,3.6); rubble(world(W,0,0,1.1),22,1.6,.2); candleCluster(world(W,2.1,0,.8),5,.18); }
    // wear at the pier foot on the court side
    if(i%2===0)rubble(world(frame(i*STEP,R-.95),rr(-.6,.6),0,0),14,.7,.13);
    if(i%5===2)candleCluster(world(frame(i*STEP+.035,R-.8),0,.12,0),11,.24);
  }

  // ====================== the apse and the great bell ======================
  { const F=frame(Math.PI,R*Math.cos(STEP)), span=2*R*Math.sin(STEP);
    spandrel(F,span,span-1.15,.8,SPRING+.1,13.0,.62,0x938a88);
    put('stone',BOX,at(F,0,13.12,.08,0,0,0,span+.1,.3,.95),0xaaa09a,{ao:0});
    for(let k=0;k<20;k++)put('stone',BOX,at(F,-span/2+(k+.5)*span/20,12.83,.34,0,0,0,.2,.32,.26),0x7a7274,{ao:0,cast:false});
    for(let k=0;k<9;k++){const x=-span/2+(k+.5)*span/9; put('stone',BOX,at(F,x,13.6,.05,0,0,0,.66,.66,.5),0x8c8482,{ao:0,cast:false});}
    for(const s of[-1,1]){ put('carve',new THREE.TorusGeometry(.62,.1,6,28),at(F,s*3.9,11.3,.34),0x9a908c,{cast:false,ao:0}); put('carve',new THREE.CircleGeometry(.6,24),at(F,s*3.9,11.3,.32),0x140f16,{cast:false,ao:0,moss:0});
      for(let k=0;k<4;k++){const a=k*TAU/4;put('carve',new THREE.TorusGeometry(.24,.05,5,14),at(F,s*3.9+Math.cos(a)*.3,11.3+Math.sin(a)*.3,.34),0x847a78,{cast:false,ao:0});} }
    // outer apse wall: three tall lancets and the rose of the Mother
    const A=frame(Math.PI,WALL+.45);
    for(const [x,y,w,h] of[[-4.3,6.8,5,13.6],[4.3,6.8,5,13.6],[0,9.25,3.6,8.7]])put('stone',new THREE.PlaneGeometry(w,h,Math.round(w*2.2),Math.round(h*2.4)),at(A,x,y,0),0x857e8a,{cast:false});
    spandrel(A,3.6,3.4,.8,2.4,4.95,.5,0x9e9490);
    for(const s of[-1,1]){ put('stone',BOX,at(A,s*6.8,6.8,1.0,0,0,0,.6,13.6,2),0x827a84,{cast:false}); put('stone',BOX,at(A,s*3.45,6.8,.3,0,0,0,.42,13.6,.6),0x928a8e,{cast:false});
      put('carve',CYL(.14,.14,11,10),at(A,s*3.45,6.1,.66),0xa0968e,{cast:false}); }
    put('stone',BOX,at(A,0,13.6,.1,0,0,0,14,.4,.6),0x968c90,{cast:false,ao:0});
    stainedWindow(at(A,-5.0,0,0),1,1.4,1.85,5.6,false); stainedWindow(at(A,5.0,0,0),2,1.4,1.85,5.6,false);
    stainedWindow(at(A,-2.55,0,0),0,.8,1.7,4.6,false); stainedWindow(at(A,2.55,0,0),3,.8,1.7,4.6,false);
    roseWindow(A,9.2,2.7);
    lamp(world(A,0,9,1.6),0x7a50c8,4,7); lamp(world(A,-3.6,3,1.4),0xc86428,4.5,4.5); lamp(world(A,3.6,3,1.4),0x4a68c8,4.5,4.5);
    banner(at(F,-4.45,0,.86),6.3,1.0,4.6); banner(at(F,4.45,0,.86),6.3,1.0,4.6);
  }

  // dais of three worn steps
  const DZ=-ARENA+1.0;
  for(let k=0;k<3;k++){ const r=3.7-k*.55; put('stone',CYL(r,r+.1,.05,44),mat4(0,.025+k*.045,DZ),k%2?0x968c8a:0xb0a6a0,{cast:false});
    put('carve',new THREE.TorusGeometry(r,.028,5,60),mat4(0,.048+k*.045,DZ,Math.PI/2,0,0),0x9a908c,{cast:false}); }
  // timber headstock and frame
  const BY=8.55, BZ=-ARENA-1.25;
  { const w=0x7c5a44;
    for(const s of[-1,1]){ put('stone',BOX,mat4(s*3.55,.35,BZ),0xa09690); put('stone',BOX,mat4(s*3.55,.75,BZ,0,0,0,.95,.14,1.0),0xb0a6a0);
      put('wood',BOX,mat4(s*3.55,4.85,BZ,0,0,0,.6,8.1,.6),w); rod('wood',V(s*3.55,6.6,BZ),V(s*2.1,8.8,BZ),.17,w,undefined,4);
      rod('wood',V(s*3.55,2.3,BZ),V(s*4.6,.1,BZ-.6),.18,w,undefined,4);
      for(const y of[1.5,3.4,5.6,7.6])put('iron',BOX,mat4(s*3.55,y,BZ,0,0,0,.66,.12,.66),0x3c3438,{moss:0});
      put('iron',CYL(.3,.3,.3,14),mat4(s*3.12,BY+.42,BZ,0,0,Math.PI/2),0x55484a,{moss:0}); }
    put('wood',BOX,mat4(0,9.2,BZ,0,0,0,8.0,.55,.7),w);
    put('wood',BOX,mat4(0,BY+.42,BZ,0,0,0,6.0,.44,.56),w);
    for(const x of[-2.2,-.75,.75,2.2])put('iron',BOX,mat4(x,BY+.55,BZ,0,0,0,.14,.95,.74),0x3c3438,{moss:0});
    // no rope hangs from her: she is chained
    for(const s of[-1,1]){ chain(V(s*3.3,6.9,BZ+.45),V(s*5.0,3.9,-14.2),.55,.13); chain(V(s*3.4,9.2,BZ+.4),V(s*5.0,11.0,-14.45),.5,.11);
      chain(V(s*3.25,4.6,BZ+.45),V(s*2.6,.12,BZ+2.1),.25,.11); put('iron',new THREE.TorusGeometry(.2,.055,6,14),mat4(s*2.6,.14,BZ+2.15,1.2,0,0),0x4a3c36,{moss:0}); } }
  bearer(at(frame(Math.PI-.335,13.6),0,0,0,0,-.2,0),1.08); bearer(at(frame(Math.PI+.335,13.6),0,0,0,0,.2,0),1.08);
  for(const s of[-1,1]){ candleCluster(V(s*3.15,.1,DZ+.2),13,.34); candleCluster(V(s*1.9,.14,DZ-1.1),9,.28,false); candleCluster(V(s*5.6,0,-12.2),9,.3); }
  candleCluster(V(-.9,.15,DZ-1.3),7,.22,false); candleCluster(V(1.0,.15,DZ-1.3),7,.22,false); lamp(V(0,.8,DZ-1),0xff7a28,5,4);
  // two more bearers across the court, and fallen masonry near the edge
  bearer(at(frame(.0,13.9),0,0,0),.95); candleCluster(V(.9,0,13.3),8,.24);
  for(const [x,z,ry] of[[-12.6,5.2,.7],[11.4,-7.6,2.2]]){
    put('stone',CYL(.42,.42,1.5,10),mat4(x,.4,z,Math.PI/2,ry,0),0xa89e98); put('stone',CYL(.46,.46,.12,10),mat4(x+Math.sin(ry)*.82,.42,z+Math.cos(ry)*.82,Math.PI/2,ry,0),0xb8aea8);
    put('stone',CYL(.4,.42,.55,10),mat4(x+1.0*Math.cos(ry),.24,z-1.0*Math.sin(ry),.25,.4,.1),0x9c928e); rubble(V(x,0,z),34,1.7,.24); solids.push({x,z,r:.8}); }

  // stylobate: a kerb and worn flags under the walk
  { const sl=54; for(let k=0;k<sl;k++){const a=(k+.5)/sl*TAU;
      put('stone',BOX,at(frame(a,R-.55),0,.04,0,0,0,0,TAU*(R-.55)/sl*.97,.1,.5),k%3?0xaaa09c:0x8e8686,{cast:false});
      for(let j=0;j<2;j++){const r=R+.4+j*1.45; put('stone',BOX,at(frame(a+(j%2)*.04,r),0,.02+((k+j)%3)*.004,0,0,0,0,TAU*r/sl*.95,.05,1.38),(k+j)%2?0x78707a:0x8a828a,{cast:false,moss:1.5}); } } }

  // ====================== bake and merge ======================
  const tmp=V(), L=V();
  const rooms=buildRooms({put,mat4,at,world,lamp,rod,chain,candleCluster,rubble,banner,tomb,bearer,cage,spandrel,tube,lathe,BOX,SPH,SPHL,CYL,CONE,woodT},scene);
  for(const b of buckets.values()){
    const geos=b.list.map(({g,color,moss,ao})=>{ const p=g.attributes.position,n=g.attributes.normal,cnt=p.count, col=new Float32Array(cnt*3), glow=new Float32Array(cnt*3), uv=new Float32Array(cnt*2);
      const tone=.88+rnd()*.24;
      for(let i=0;i<cnt;i++){ const x=p.getX(i),y=p.getY(i),z=p.getZ(i),nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
        // wear painted into the vertices: grounded shadow, rain streaks, moss on ledges and at the foot
        let cr=color.r*tone,cg=color.g*tone,cb=color.b*tone;
        const ground=1-ao*.55*(1-clamp01(y/1.5)); const streak=1-.35*clamp01(vnoise(x*3.1,y*.45,z*3.1)*2.4-1.25);
        const patch=.8+.4*vnoise(x*.8,y*.8,z*.8); const k=ground*streak*patch; cr*=k;cg*=k;cb*=k;
        const mn=vnoise(x*1.7+31,y*1.7,z*1.7), m=clamp01(moss*(clamp01(1-y/1.3)*.9+clamp01(ny)*.55)*clamp01((mn-.48)*4.5));
        cr+=(.055*tone-cr)*m*.8; cg+=(.11*tone-cg)*m*.8; cb+=(.035*tone-cb)*m*.8;
        col[i*3]=cr;col[i*3+1]=cg;col[i*3+2]=cb;
        let gr=0,gg=0,gb=0; for(const l of lights){const dx=l.p.x-x,dy=l.p.y-y,dz=l.p.z-z,d2=dx*dx+dy*dy+dz*dz; if(d2>l.r*l.r)continue; const d=Math.sqrt(d2)+1e-4;
          let f=1-d/l.r; f*=f*(.25+.75*Math.max(0,(dx*nx+dy*ny+dz*nz)/d)); gr+=l.c.r*f;gg+=l.c.g*f;gb+=l.c.b*f;}
        glow[i*3]=gr;glow[i*3+1]=gg;glow[i*3+2]=gb;
        const ax=Math.abs(nx),ay=Math.abs(ny),az=Math.abs(nz), s=b.mat==='wood'?.7:.34;
        if(ay>=ax&&ay>=az){uv[i*2]=x*s;uv[i*2+1]=z*s;} else if(ax>az){uv[i*2]=z*s;uv[i*2+1]=y*s;} else {uv[i*2]=x*s;uv[i*2+1]=y*s;}
      }
      g.setAttribute('color',new THREE.BufferAttribute(col,3)); g.setAttribute('glow',new THREE.BufferAttribute(glow,3)); g.setAttribute('uv',new THREE.BufferAttribute(uv,2)); return g; });
    const merged=mergeGeometries(geos,false); merged.computeBoundingSphere();
    const o=new THREE.Mesh(merged,mats[b.mat]); o.castShadow=b.cast; o.receiveShadow=true; o.matrixAutoUpdate=false; o.name='cloister_'+b.mat; scene.add(o); geos.forEach(g=>g.dispose()); }
  buckets.clear();

  for(const s of stains){const g=new THREE.PlaneGeometry(1.3,2.6); flat('stain',g,s);}
  for(let i=0;i<N;i+=3){ if(APSE.has(i)||i===10)continue; flat('stain',new THREE.PlaneGeometry(.7,2.2),at(frame(i*STEP,R),.0,6.3,.62)); }
  const glassT=canvasTex(paintGlass()), bannerT=canvasTex(paintBanner()), stainT=canvasTex(paintStain());
  const glassMat=new THREE.MeshBasicMaterial({map:glassT,color:new THREE.Color(1.35,1.35,1.35)});
  const flatMats={glass:glassMat, banner:new THREE.MeshStandardMaterial({map:bannerT,alphaTest:.5,side:THREE.DoubleSide,roughness:.95,emissive:0x1c0606,emissiveMap:bannerT}),
    stain:new THREE.MeshStandardMaterial({map:stainT,transparent:true,depthWrite:false,roughness:.3,polygonOffset:true,polygonOffsetFactor:-2})};
  for(const [k,list] of Object.entries(flats)){ if(!list.length)continue; const o=new THREE.Mesh(mergeGeometries(list,false),flatMats[k]); o.receiveShadow=k!=='glass'; o.matrixAutoUpdate=false; o.name='cloister_'+k; scene.add(o); }

  // coloured light thrown on the walk under each window
  { const c=document.createElement('canvas');c.width=64;c.height=128;const g=c.getContext('2d');
    for(let y=0;y<128;y++)for(let x=0;x<64;x++){const u=(x-31.5)/32,v=y/127;const a=Math.max(0,1-Math.abs(u)/(.45+.5*v))*(1-v)*(.6+.4*vnoise(x*.18,y*.12,3));g.fillStyle=`rgba(255,255,255,${a})`;g.fillRect(x,y,1,1);}
    const t=new THREE.CanvasTexture(c), geos=[];
    for(let i=0;i<N;i++){const ty=types[i]; if(ty!==0&&ty!==2&&ty!==4)continue; const pg=new THREE.PlaneGeometry(2.4,4.2).rotateX(-Math.PI/2).translate(0,.075,2.1).applyMatrix4(frame(i*STEP+STEP/2,WALL-.5));
      const col=new THREE.Color([0x3458c0,0xc05c18,0x8c2840,0x2a8070][ty===4?3:ty===0?[0,1,2][(i/3|0)%3]:[2,0,1][i%3]]); const a=new Float32Array(pg.attributes.position.count*3); for(let k=0;k<a.length;k+=3)a.set([col.r,col.g,col.b],k); pg.setAttribute('color',new THREE.BufferAttribute(a,3)); geos.push(pg);}
    const o=new THREE.Mesh(mergeGeometries(geos),new THREE.MeshBasicMaterial({map:t,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.34})); o.renderOrder=2; scene.add(o); }

  // ====================== floor ======================
  const mask=canvasTex(paintGroundMask(solids,ARENA),false); mask.flipY=false;
  const groundMat=new THREE.MeshStandardMaterial({map:cobbleCol,normalMap:cobbleNrm,roughness:.56,metalness:.05,color:0xd8d2d0});
  groundMat.onBeforeCompile=s=>{s.uniforms.paintMap={value:mask};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vW; uniform sampler2D paintMap;')
      // r = moss, g = old blood, b = standing water
      .replace('#include <map_fragment>',`#include <map_fragment>
        vec3 pm=texture2D(paintMap,vW/44.+.5).rgb; float lum=dot(diffuseColor.rgb,vec3(.33));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.032,.062,.018)*(.5+lum*9.),pm.r*.82);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.004,.004)*(.5+lum*6.),pm.g*.8);
        diffuseColor.rgb*=1.-pm.b*.14; diffuseColor.rgb*=1.-smoothstep(12.,19.,length(vW))*.35;`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.08,pm.b); roughnessFactor=mix(roughnessFactor,.95,pm.r*(1.-pm.b));')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,pm.b*.92));');};
  const ground=new THREE.Mesh(new THREE.CircleGeometry(34,96),groundMat); ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; scene.add(ground);
  { const {color,normal}=paintMedallion(), ct=canvasTex(color), nt=canvasTex(normal,false);
    const med=new THREE.Mesh(new THREE.CircleGeometry(6.4,96),new THREE.MeshStandardMaterial({map:ct,normalMap:nt,normalScale:P2(1.3,1.3),roughness:.6,metalness:.05,alphaTest:.5,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
    med.rotation.x=-Math.PI/2; med.position.y=.008; med.receiveShadow=true; scene.add(med); }

  { const floor=new THREE.MeshStandardMaterial({map:cobbleCol,normalMap:cobbleNrm,roughness:.6,metalness:.05,color:0xaaa2a4,polygonOffset:true,polygonOffsetFactor:-.5,polygonOffsetUnits:-1});
    for(const [w,d,z] of[[3.6,8.8,-23.7],[18,18,-37],[3.6,8,-50],[22,20,-64],[3.6,7,-77.5]]){ const g=new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2).translate(0,.004,z), p=g.attributes.position, uv=g.attributes.uv;
      for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/68,-p.getZ(i)/68); const o=new THREE.Mesh(g,floor); o.receiveShadow=true; scene.add(o); } }

  // ====================== the great bell ======================
  const bell=new THREE.Group(); const bronzeT=canvasTex(paintBronze()); bronzeT.wrapS=THREE.RepeatWrapping;
  const bronze=new THREE.MeshStandardMaterial({map:bronzeT,metalness:.82,roughness:.4,normalMap:stoneNrm,normalScale:P2(.35,.35),emissive:0x140b04});
  const iron=new THREE.MeshStandardMaterial({color:0x2c262a,metalness:.8,roughness:.45});
  const addB=(g,m,y=0)=>{const o=new THREE.Mesh(g,m);o.position.y=y;o.castShadow=true;bell.add(o);return o;};
  const prof=[[0,0],[.42,-.02],[.66,-.12],[.78,-.3],[.86,-.55],[.93,-.95],[.99,-1.45],[1.1,-1.95],[1.28,-2.35],[1.5,-2.62],[1.7,-2.82],[1.76,-2.96],[1.66,-3.05],[1.55,-3.0]];
  addB(new THREE.LatheGeometry(prof.map(p=>P2(p[0],p[1])),64),bronze);
  const heart=new THREE.MeshBasicMaterial({color:new THREE.Color(.11,.006,.004),side:THREE.BackSide});
  addB(new THREE.LatheGeometry([[0,-.2],[.62,-.3],[.86,-1.3],[1.05,-2.2],[1.55,-3.0]].map(p=>P2(p[0],p[1])),48),heart);
  for(const [r,y,t] of[[.79,-.32,.045],[.875,-.62,.028],[1.02,-1.6,.03],[1.075,-1.82,.05],[1.53,-2.66,.035],[1.72,-2.86,.06]]){const o=addB(new THREE.TorusGeometry(r,t,8,72),bronze,y);o.rotation.x=Math.PI/2;}
  for(let k=0;k<4;k++){const o=addB(new THREE.TorusGeometry(.26,.075,8,16,Math.PI),bronze,0);o.rotation.y=k*TAU/8;}
  addB(new THREE.CylinderGeometry(.06,.06,2.5,8),iron,-1.65); addB(new THREE.SphereGeometry(.26,16,12),iron,-3.02);
  { const geos=[]; const sink=(g,m)=>{const c=g.clone();c.applyMatrix4(m);geos.push(c);};
    for(const [y,r,tilt] of[[-1.25,1.01,.16],[-2.2,1.24,-.12]]){ for(let k=0;k<22;k++){const a=k/22*TAU,b=(k+1)/22*TAU; const P=t=>V(Math.cos(t)*r,y+Math.sin(t)*tilt,Math.sin(t)*r); chain(P(a),P(b),0,.085,0,sink);} }
    addB(mergeGeometries(geos),iron); }
  bell.position.set(0,BY,BZ); bell.scale.setScalar(1.3); scene.add(bell);

  // ====================== Hollin beyond the wall ======================
  { const geos=[], lit=[];
    for(let k=0;k<64;k++){ const a=k/64*TAU+rr(-.03,.03), r=rr(34,62), w=rr(2.5,6), h=rr(7,19), F=frame(a,r);
      if(Math.cos(a)*r<-18&&Math.abs(Math.sin(a)*r)<18)continue;
      const add=(g,m)=>{const c=g.index?g.toNonIndexed():g.clone();c.deleteAttribute('uv');c.applyMatrix4(m);geos.push(c);};
      add(BOX,at(F,0,h/2,0,0,0,0,w,h,w*.8));
      if(k%3===0){const sh=rr(5,11); add(CONE(w*.55,sh,4),at(F,0,h+sh/2,0,0,TAU/8,0)); for(const s of[-1,1])add(CONE(.3,2,4),at(F,s*w*.45,h+1,w*.3));}
      else add(CONE(w*.8,rr(2,4.5),4),at(F,0,h+1.4,0,0,TAU/8,0,1,1,.8));
      for(let j=0;j<4;j++)if(rnd()<.55){const q=new THREE.PlaneGeometry(.22,.55).toNonIndexed();q.applyMatrix4(at(F,rr(-w*.35,w*.35),rr(5,h-.5),w*.4+.05));lit.push(q);} }
    const city=new THREE.Mesh(mergeGeometries(geos),new THREE.MeshBasicMaterial({color:0x07070d})); city.matrixAutoUpdate=false; scene.add(city);
    const win=new THREE.Mesh(mergeGeometries(lit),new THREE.MeshBasicMaterial({color:new THREE.Color(.9,.42,.12)})); win.matrixAutoUpdate=false; scene.add(win); }

  return {solids:solids.concat(rooms.solids),candles,bell,heart,mats,glassMat,doors:rooms.doors};
}
