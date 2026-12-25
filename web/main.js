import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';

const A = window.ASSETS, ANIM = A.anim;
const V3 = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), Q = ()=>new THREE.Quaternion();
const UP = V3(0,1,0), rand=(a,b)=>a+Math.random()*(b-a), clamp=THREE.MathUtils.clamp, TAU=Math.PI*2;
const b64 = s => { const b=atob(s), u=new Uint8Array(b.length); for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i); return u.buffer; };
const $ = id => document.getElementById(id);

const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)); renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.3;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.fog=new THREE.FogExp2(0x10121f,.022);
const camera = new THREE.PerspectiveCamera(42,innerWidth/innerHeight,.1,400);

// ---------- sky + environment light for metal ----------
const skyMat = new THREE.ShaderMaterial({side:THREE.BackSide, fog:false, depthWrite:false,
  vertexShader:'varying vec3 d; void main(){d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 d;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  void main(){ vec3 m=normalize(vec3(-.35,.42,-.84)); float md=max(dot(d,m),0.);
   vec3 c=mix(vec3(.045,.042,.07),vec3(.008,.011,.028),smoothstep(0.,.6,d.y));
   vec2 p=d.xz/(d.y+.25)*2.2; float cl=n(p)*.55+n(p*2.7)*.28+n(p*7.)*.17;
   c+=vec3(.20,.04,.03)*pow(md,9.)*.8; c=mix(c,vec3(.05,.045,.06),smoothstep(.48,.8,cl)*.7);
   c+=vec3(.55,.62,.8)*pow(md,900.)*.35; float disc=smoothstep(.99935,.99955,md); c+=disc*vec3(2.2,1.85,1.6)*(.75+.25*n(d.xy*90.));
   c+=step(.9975,h(floor(d.xz*300./(d.y+.4))))*.35*smoothstep(.1,.5,d.y)*(1.-smoothstep(.4,.6,cl));
   gl_FragColor=vec4(c,1.);}`});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(180,32,16),skyMat));
{ const es=new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(10,32,16), new THREE.MeshBasicMaterial({color:0x1a1c2a,side:THREE.BackSide})));
  const card=(c,i,p,s)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(s,s),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(i),side:THREE.DoubleSide}));m.position.set(...p);m.lookAt(0,0,0);es.add(m);};
  card(0x8ea6ff,3,[-4,5,-6],4); card(0xff7a30,4,[6,1,2],2); card(0xff7a30,2,[-6,0,4],2); card(0xffffff,.6,[0,8,3],5);
  scene.environment=new THREE.PMREMGenerator(renderer).fromScene(es,.04).texture; scene.environmentIntensity=.75; }

// ---------- lights ----------
const hemi=new THREE.HemisphereLight(0x6a7cc0,0x3a261a,1.55); scene.add(hemi);
const moon=new THREE.DirectionalLight(0x9db4ff,2.6); moon.castShadow=true; moon.shadow.mapSize.set(2048,2048);
Object.assign(moon.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:1,far:60}); moon.shadow.bias=-.0004; moon.shadow.normalBias=.025;
scene.add(moon,moon.target);
const rim=new THREE.DirectionalLight(0xff8a55,.7); scene.add(rim,rim.target);
const keyFill=new THREE.PointLight(0xc8d4f4,5.5,8,1.6); scene.add(keyFill);   // a soft lamp that keeps the hero readable

// ---------- world ----------
const loader=new THREE.TextureLoader();
function tex(k,rx,ry,srgb){const t=loader.load('data:image/webp;base64,'+A.tex[k]);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t;}
const stoneMat=(rx,ry,tint=0xffffff)=>new THREE.MeshStandardMaterial({map:tex('stone_col',rx,ry,true),normalMap:tex('stone_nrm',rx,ry),color:tint,roughness:.9});
const ground=new THREE.Mesh(new THREE.CircleGeometry(34,96),new THREE.MeshStandardMaterial({map:tex('cobble_col',27,27,true),normalMap:tex('cobble_nrm',27,27),roughness:.52,metalness:.05}));
ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; scene.add(ground);
const solids=[];           // {x,z,r}
const mesh=(g,m,x=0,y=0,z=0,cast=true)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=cast;o.receiveShadow=true;scene.add(o);return o;};
const ARENA=14.5;
function archGeo(w,h,thick,depth){ // pointed gothic arch band
  const s=new THREE.Shape(), r=w*1.0;
  const half=w/2, apex=Math.sqrt(r*r-(r-half)**2);
  s.moveTo(-half-thick,0); s.lineTo(-half-thick,apex+thick+.5); s.lineTo(half+thick,apex+thick+.5); s.lineTo(half+thick,0); s.lineTo(half,0);
  s.absarc(half-r,0,r,0,Math.acos((r-half)/r),false); s.absarc(r-half,0,r,Math.PI-Math.acos((r-half)/r),Math.PI,false); s.lineTo(-half-thick,0);
  return new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:.05,bevelThickness:.05,bevelSegments:1,curveSegments:14});
}
{ const pm=stoneMat(2,3), am=stoneMat(.5,.5,0xcfc8c0), wm=stoneMat(3,2,0x8a8490);
  const N=18, R=ARENA+1.2, col=new THREE.LatheGeometry([[0,0],[.62,0],[.62,.25],[.5,.35],[.5,.5],[.36,.62],[.33,3.2],[.38,3.3],[.33,3.38],[.54,3.65],[.54,3.8],[0,3.8]].map(p=>new THREE.Vector2(...p)),10).toNonIndexed(); col.computeVertexNormals();
  const chord=2*R*Math.sin(Math.PI/N), arch=archGeo(chord-1.0,3,.3,.55);
  for(let i=0;i<N;i++){ const a=(i/N)*TAU, x=Math.sin(a)*R, z=Math.cos(a)*R;
    mesh(col,pm,x,0,z); solids.push({x,z,r:.6});
    const am_=a+Math.PI/N, mx=Math.sin(am_)*R*Math.cos(Math.PI/N), mz=Math.cos(am_)*R*Math.cos(Math.PI/N);
    const ar=mesh(arch,am,mx,3.75,mz); ar.rotation.y=am_+Math.PI;
    const wr=R+3.2, h=rand(6.5,9); const wall=mesh(new THREE.BoxGeometry(2*wr*Math.tan(Math.PI/N)+.1,h,.5),wm,Math.sin(am_)*wr,h/2,Math.cos(am_)*wr); wall.rotation.y=am_;
    // lancet window, sick amber
    if(i%3!==1){ const s=new THREE.Shape(); s.moveTo(-.35,0);s.lineTo(.35,0);s.lineTo(.35,1.4);s.quadraticCurveTo(.3,2,0,2.35);s.quadraticCurveTo(-.3,2,-.35,1.4);
      const win=mesh(new THREE.ShapeGeometry(s),new THREE.MeshBasicMaterial({color:new THREE.Color(i%2?0x6a1a0c:0x8a4a12).multiplyScalar(.9)}),Math.sin(am_)*(wr-.27),1.2,Math.cos(am_)*(wr-.27),false); win.rotation.y=am_+Math.PI;
      for(const dx of [-.12,.12]){const bar=mesh(new THREE.BoxGeometry(.05,2.3,.05),wm,0,0,0,false); bar.position.set(Math.sin(am_)*(wr-.3)+Math.cos(am_)*dx,2.25,Math.cos(am_)*(wr-.3)-Math.sin(am_)*dx);} }
    // crimson church banners
    if(i%3===1){ const cv=document.createElement('canvas');cv.width=256;cv.height=768;const g=cv.getContext('2d');
      g.fillStyle='#3d0a0c';g.beginPath();g.moveTo(0,0);g.lineTo(256,0);g.lineTo(256,768);g.lineTo(128,660);g.lineTo(0,768);g.fill();
      for(let k=0;k<900;k++){g.fillStyle=`rgba(${Math.random()<.5?0:90},0,0,${Math.random()*.12})`;g.fillRect(Math.random()*256,Math.random()*768,rand(2,8),rand(10,90));}
      g.strokeStyle=g.fillStyle='#9a7a36';g.lineWidth=8;g.strokeRect(20,20,216,600);
      g.beginPath();g.moveTo(128,190);g.bezierCurveTo(80,190,86,300,50,390);g.lineTo(206,390);g.bezierCurveTo(170,300,176,190,128,190);g.fill();g.beginPath();g.arc(128,412,20,0,TAU);g.fill();
      g.fillStyle='#120303';g.fillRect(122,130,12,330);g.fillRect(100,130,56,12);
      const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;
      const pg=new THREE.PlaneGeometry(1.5,4.4,6,14); const p=pg.attributes.position; for(let k=0;k<p.count;k++)p.setZ(k,Math.sin(p.getX(k)*5+p.getY(k)*.8)*.07); pg.computeVertexNormals();
      const b=mesh(pg,new THREE.MeshStandardMaterial({map:t,alphaTest:.5,side:THREE.DoubleSide,roughness:.95}),Math.sin(am_)*(wr-.4),3.6,Math.cos(am_)*(wr-.4)); b.rotation.y=am_+Math.PI; }
  }
  // dais and the great bell of Hollin
  for(let k=0;k<3;k++) mesh(new THREE.CylinderGeometry(3.6-k*.55,3.7-k*.55,.14,40),stoneMat(6,.3,0xaaa4a0),0,.07+k*.0,-ARENA+1.0,false).position.y=.02+k*.001;
}
const bell=new THREE.Group(); { const bronze=new THREE.MeshStandardMaterial({color:0x6b4d28,metalness:.9,roughness:.42,normalMap:tex('stone_nrm',3,2)});
  const pts=[[0,0],[.5,-.05],[.85,-.45],[1.0,-1.3],[1.18,-2.1],[1.55,-2.65],[1.75,-2.95],[1.62,-3.0],[1.35,-2.7],[0,-.5]].map(p=>new THREE.Vector2(...p));
  const b=new THREE.Mesh(new THREE.LatheGeometry(pts,48),bronze); b.castShadow=true; bell.add(b);
  for(const [r,y] of [[1.02,-1.35],[1.57,-2.66],[.86,-.5]]){const t=new THREE.Mesh(new THREE.TorusGeometry(r,.055,8,64),bronze);t.rotation.x=Math.PI/2;t.position.y=y;bell.add(t);}
  const cl=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,2.4,8),bronze);cl.position.y=-1.6;bell.add(cl); const cb=new THREE.Mesh(new THREE.SphereGeometry(.24,16,12),bronze);cb.position.y=-2.95;bell.add(cb);
  bell.position.set(0,7.4,-ARENA-1.2); scene.add(bell);
  const wood=new THREE.MeshStandardMaterial({color:0x2a1b12,roughness:.85,normalMap:tex('stone_nrm',1,4)});
  mesh(new THREE.BoxGeometry(7,.55,.6),wood,0,7.65,-ARENA-1.2); for(const s of[-1,1]){mesh(new THREE.BoxGeometry(.55,7.9,.55),wood,s*3.2,3.95,-ARENA-1.2);const br=mesh(new THREE.BoxGeometry(.3,2.4,.3),wood,s*2.45,6.8,-ARENA-1.2);br.rotation.z=s*.75;} }
// braziers
const fires=[];
const flameTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');const r=g.createRadialGradient(32,36,2,32,32,31);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.35,'rgba(255,190,90,.75)');r.addColorStop(1,'rgba(255,60,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);})();
{ const iron=new THREE.MeshStandardMaterial({color:0x17151a,metalness:.8,roughness:.5});
  for(const [x,z] of [[-7,-6],[7,-6],[-7.5,7],[7.5,7]]){
    const bowl=mesh(new THREE.LatheGeometry([[0,0],[.25,.02],[.45,.2],[.5,.34],[.44,.34],[.38,.2],[0,.1]].map(p=>new THREE.Vector2(...p)),12),iron,x,1.05,z);
    for(let k=0;k<3;k++){const a=k*TAU/3;const l=mesh(new THREE.CylinderGeometry(.04,.05,1.25,6),iron,x+Math.sin(a)*.28,.55,z+Math.cos(a)*.28);l.rotation.set(-Math.cos(a)*.24,0,Math.sin(a)*.24);}
    const light=new THREE.PointLight(0xff7022,34,16,1.7); light.position.set(x,1.9,z); scene.add(light);
    const fl=[]; for(let k=0;k<22;k++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:flameTex,blending:THREE.AdditiveBlending,depthWrite:false,color:0xff8a30}));scene.add(s);fl.push({s,t:k/22,dx:rand(-.2,.2),dz:rand(-.2,.2),v:rand(.7,1.2)});}
    fires.push({x,z,light,fl}); solids.push({x,z,r:.55}); } }
for(let i=0;i<6;i++){const a=(i/6)*TAU+.26;const l=new THREE.PointLight(i%2?0x3a58c8:0xa8481c,28,13,1.6);l.position.set(Math.sin(a)*(ARENA+2.6),4.6,Math.cos(a)*(ARENA+2.6));scene.add(l);}
// drifting embers and low mist
const embers=(()=>{const n=300,p=new Float32Array(n*3);for(let i=0;i<n;i++)p.set([rand(-16,16),rand(0,7),rand(-16,16)],i*3);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));const m=new THREE.Points(g,new THREE.PointsMaterial({color:0xff7a3a,size:.035,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}));scene.add(m);return m;})();
const mist=[];{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(140,150,190,.5)');r.addColorStop(1,'rgba(140,150,190,0)');g.fillStyle=r;g.fillRect(0,0,128,128);const t=new THREE.CanvasTexture(c);
  for(let i=0;i<26;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,opacity:.16,depthWrite:false}));s.scale.set(rand(5,9),rand(1,1.8),1);s.position.set(rand(-15,15),rand(.2,.7),rand(-15,15));scene.add(s);mist.push(s);}}

// ---------- audio ----------
const AC=new (window.AudioContext||window.webkitAudioContext)(), buffers={}, master=AC.createGain(), comp=AC.createDynamicsCompressor(); master.connect(comp); comp.connect(AC.destination);
const loadAudio=async()=>{ for(const [name,files] of Object.entries(A.audio)){ buffers[name]=[]; for(const f of files){ try{buffers[name].push(await AC.decodeAudioData(b64(f)));}catch(e){console.warn(name,e);} } } };
function play(name,vol=1,rate=1,loop=false){const l=buffers[name]; if(!l||!l.length)return; const s=AC.createBufferSource(), g=AC.createGain(); s.buffer=l[Math.random()*l.length|0]; s.playbackRate.value=rate*(loop?1:rand(.94,1.06)); s.loop=loop; g.gain.value=vol; s.connect(g); g.connect(master); s.start(); return {s,g,stop(t=.3){g.gain.setTargetAtTime(0,AC.currentTime,t/3); s.stop(AC.currentTime+t);}};}

// ---------- blood ----------
const bloodMat=new THREE.MeshStandardMaterial({color:0x5a0306,roughness:.15,metalness:.1,emissive:0x3a0102});
const NB=1800, drops=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),bloodMat,NB); drops.frustumCulled=false; scene.add(drops);
const dp=Array.from({length:NB},()=>({life:0,p:V3(),v:V3(),r:.02})); let di=0;
const zero=new THREE.Matrix4().makeScale(0,0,0); for(let i=0;i<NB;i++)drops.setMatrixAt(i,zero);
function spray(pos,dir,n,speed=3.5,spread=1){for(let i=0;i<n;i++){const d=dp[di=(di+1)%NB];d.life=rand(.6,1.6);d.p.copy(pos);d.v.copy(dir).multiplyScalar(rand(.3,1)*speed).add(V3(rand(-1,1),rand(-.4,1.3),rand(-1,1)).multiplyScalar(spread));d.r=rand(.005,.02);}}
const splats=[0,1,2,3].map(()=>{const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle='#4c0204';
  const blob=(x,y,r)=>{g.beginPath();for(let a=0;a<TAU;a+=.35){const rr=r*rand(.7,1.25);g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);}g.fill();};
  blob(128,128,rand(30,55));for(let i=0;i<60;i++){const a=rand(0,TAU),d=rand(30,115);blob(128+Math.cos(a)*d,128+Math.sin(a)*d,rand(1.5,9)*(1-d/150));}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;});
const decals=[]; let decalY=.004;
function decal(x,z,size,grow=0){const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshStandardMaterial({map:splats[Math.random()*4|0],transparent:true,depthWrite:false,color:0xb0b0b0,roughness:.22,metalness:0,envMapIntensity:.2,polygonOffset:true,polygonOffsetFactor:-2}));
  m.rotation.set(-Math.PI/2,0,rand(0,TAU)); m.position.set(x,decalY+=.00003,z); m.scale.setScalar(grow?size*.2:size); m.receiveShadow=true; scene.add(m); decals.push({m,size,grow}); if(decals.length>160){const o=decals.shift();scene.remove(o.m);}}
function updateBlood(dt){const M=new THREE.Matrix4(),q=Q(),s=V3();
  for(let i=0;i<NB;i++){const d=dp[i];if(d.life<=0)continue;d.life-=dt;d.v.y-=9.8*dt;d.p.addScaledVector(d.v,dt);
    if(d.p.y<.01){if(Math.random()<.11)decal(d.p.x,d.p.z,rand(.15,.6));d.life=0;}
    if(d.life<=0){drops.setMatrixAt(i,zero);continue;}
    const sp=d.v.length(); q.setFromUnitVectors(UP,d.v.clone().normalize()); s.set(d.r,d.r*(1+sp*.3),d.r); M.compose(d.p,q,s); drops.setMatrixAt(i,M);}
  drops.instanceMatrix.needsUpdate=true;
  for(const d of decals)if(d.grow>0){const k=Math.min(d.size,d.m.scale.x+dt*d.size*.22);d.m.scale.setScalar(k);if(k>=d.size)d.grow=0;}}

// ---------- characters ----------
const gltfL=new GLTFLoader();
const parse=k=>new Promise((res,rej)=>gltfL.parse(b64(A[k]),'',res,rej));
class Actor{
  constructor(gltf,clone){ this.root=clone?clone(gltf.scene):gltf.scene; scene.add(this.root); this.bones={};
    this.root.traverse(o=>{ if(o.isBone)this.bones[o.name]=o; if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;
      if(o.material.alphaTest>0){o.material.alphaTest=.38;o.material.alphaToCoverage=true;o.material.side=THREE.DoubleSide;}} });
    this.mixer=new THREE.AnimationMixer(this.root); this.acts={}; for(const c of gltf.animations)this.acts[c.name]=this.mixer.clipAction(c);
    this.cur=null; this.name=''; }
  play(n,{fade=.16,once=false,speed=1,restart=false}={}){ const a=this.acts[n]; if(!a)return; if(this.name===n&&!restart){a.timeScale=speed;return a;}
    a.reset(); a.enabled=true; a.setLoop(once?THREE.LoopOnce:THREE.LoopRepeat,Infinity); a.clampWhenFinished=once; a.timeScale=speed; a.setEffectiveWeight(1); a.fadeIn(fade); a.play();
    if(this.cur&&this.cur!==a)this.cur.fadeOut(fade); this.cur=a; this.name=n; return a; }
  get time(){return this.cur?this.cur.time:0}
  wpos(b){return this.bones[b].getWorldPosition(V3());}
}
// spring-driven coat panels and tabard
class Cloth{
  constructor(actor){ this.a=actor; this.chains=[]; for(let k=0;k<7;k++){const bs=[0,1,2].map(j=>actor.bones[`cloth_${k}_${j}`]); if(!bs[0])continue;
      this.chains.push({bs,rest:bs.map(b=>b.quaternion.clone()),len:[bs[1].position.length(),bs[2].position.length(),bs[2].position.length()],p:null,v:null});} }
  reset(){for(const c of this.chains)c.p=null;}
  update(dt){ const a=this.a; if(!this.chains.length)return; dt=Math.min(dt,1/30);
    for(const c of this.chains)c.bs.forEach((b,i)=>b.quaternion.copy(c.rest[i])); a.root.updateMatrixWorld(true);
    const caps=['l','r'].flatMap(s=>[[a.wpos('thigh_'+s),a.wpos('calf_'+s),.14],[a.wpos('calf_'+s),a.wpos('foot_'+s),.11]]);
    for(const c of this.chains){ const targ=[c.bs[0].getWorldPosition(V3())];
      for(let i=0;i<3;i++){const b=c.bs[i];const w=b.getWorldQuaternion(Q());const d=V3(0,1,0).applyQuaternion(w);targ.push(targ[i].clone().addScaledVector(d,c.len[i]));}
      if(!c.p||c.p[0].distanceTo(targ[0])>.8){c.p=targ.map(t=>t.clone());c.o=targ.map(t=>t.clone());}
      c.p[0].copy(targ[0]);
      for(let i=1;i<4;i++){const p=c.p[i],vel=p.clone().sub(c.o[i]).multiplyScalar(.90);c.o[i].copy(p);p.add(vel);p.y-=4.5*dt*dt;p.lerp(targ[i],.055*(4-i)*.6);}
      for(let it=0;it<3;it++)for(let i=1;i<4;i++){const p=c.p[i];
        for(const [s,e,r] of caps){const ab=e.clone().sub(s);const t=clamp(p.clone().sub(s).dot(ab)/ab.lengthSq(),0,1);const q=s.clone().addScaledVector(ab,t);const d=p.clone().sub(q);const L=d.length();if(L<r&&L>1e-5)p.addScaledVector(d,(r-L)/L);}
        if(p.y<.04)p.y=.04; const d=p.clone().sub(c.p[i-1]).setLength(c.len[i-1]); p.copy(c.p[i-1]).add(d);}
      for(let i=0;i<3;i++){const b=c.bs[i];const pw=b.parent.getWorldQuaternion(Q());const w=pw.clone().multiply(c.rest[i]);const cur=V3(0,1,0).applyQuaternion(w);
        const des=c.p[i+1].clone().sub(c.p[i]).normalize(); const nw=Q().setFromUnitVectors(cur,des).multiply(w); b.quaternion.copy(pw.invert().multiply(nw)); b.updateMatrixWorld(true);} }
  }
}
export {THREE,scene,camera,renderer,Actor,Cloth,parse,play,spray,decal,updateBlood,solids,fires,embers,mist,bell,moon,rim,keyFill,loadAudio,AC,master,ARENA,V3,UP,rand,clamp,TAU,$,ANIM,A,
  EffectComposer,RenderPass,UnrealBloomPass,ShaderPass,OutputPass};
