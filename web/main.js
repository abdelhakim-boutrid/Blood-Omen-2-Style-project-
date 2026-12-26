import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';

import {buildWorld} from './world.js';
import {BRAZIERS} from './rooms.js';
import {createFx,Trail,fxSettings,C as FX} from './fx.js';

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
const ARENA=14.5;
const mesh=(g,m,x=0,y=0,z=0,cast=true)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=cast;o.receiveShadow=true;scene.add(o);return o;};
const world=buildWorld(scene,{stoneCol:tex('stone_col',1,1,true),stoneNrm:tex('stone_nrm',1,1),cobbleCol:tex('cobble_col',27,27,true),cobbleNrm:tex('cobble_nrm',27,27),ARENA});
const solids=[...world.solids], bell=world.bell;           // solids: {x,z,r}
// braziers
const fires=[];
const flameTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');const r=g.createRadialGradient(32,36,2,32,32,31);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.35,'rgba(255,190,90,.75)');r.addColorStop(1,'rgba(255,60,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);})();
{ const iron=new THREE.MeshStandardMaterial({color:0x17151a,metalness:.8,roughness:.5});
  for(const {x,z,area=0} of [{x:-7,z:-6},{x:7,z:-6},{x:-7.5,z:7},{x:7.5,z:7},...BRAZIERS]){
    const bowl=mesh(new THREE.LatheGeometry([[0,0],[.25,.02],[.45,.2],[.5,.34],[.44,.34],[.38,.2],[0,.1]].map(p=>new THREE.Vector2(...p)),12),iron,x,1.05,z);
    for(let k=0;k<3;k++){const a=k*TAU/3;const l=mesh(new THREE.CylinderGeometry(.04,.05,1.25,6),iron,x+Math.sin(a)*.28,.55,z+Math.cos(a)*.28);l.rotation.set(-Math.cos(a)*.24,0,Math.sin(a)*.24);}
    let light=null; if(area===0){light=new THREE.PointLight(0xff7022,34,16,1.7); light.position.set(x,1.9,z); scene.add(light);}
    const fl=[]; for(let k=0;k<22;k++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:flameTex,blending:THREE.AdditiveBlending,depthWrite:false,color:0xff8a30}));scene.add(s);fl.push({s,t:k/22,dx:rand(-.2,.2),dz:rand(-.2,.2),v:rand(.7,1.2)});}
    fires.push({x,z,area,light,fl}); solids.push({x,z,r:.55}); } }
// only four real fire lamps exist: they move to whichever hall the headsman is in, so no new shader cost
const lamps=fires.filter(f=>f.light).map(f=>f.light);
function lightArea(area){ const here=fires.filter(f=>f.area===area); here.forEach((f,i)=>{if(lamps[i])lamps[i].position.set(f.x,1.9,f.z);}); for(const f of fires){f.light=null; const on=f.area===area||f.area===area+1; for(const k of f.fl)k.s.visible=on;} here.forEach((f,i)=>f.light=lamps[i]); }
lightArea(0);
// drifting embers and low mist
const embers=(()=>{const n=300,p=new Float32Array(n*3);for(let i=0;i<n;i++)p.set([rand(-16,16),rand(0,7),rand(-16,16)],i*3);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));const m=new THREE.Points(g,new THREE.PointsMaterial({color:0xff7a3a,size:.035,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}));scene.add(m);return m;})();
const mist=[];{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(140,150,190,.5)');r.addColorStop(1,'rgba(140,150,190,0)');g.fillStyle=r;g.fillRect(0,0,128,128);const t=new THREE.CanvasTexture(c);
  for(let i=0;i<26;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,opacity:.16,depthWrite:false}));s.scale.set(rand(5,9),rand(1,1.8),1);s.position.set(rand(-15,15),rand(.2,.7),rand(-15,15));scene.add(s);mist.push(s);}}

// ---------- audio ----------
const AC=new (window.AudioContext||window.webkitAudioContext)(), buffers={}, master=AC.createGain(), comp=AC.createDynamicsCompressor(); master.connect(comp); comp.connect(AC.destination);
const loadAudio=async()=>{ for(const [name,files] of Object.entries(A.audio)){ buffers[name]=[]; for(const f of files){ try{buffers[name].push(await AC.decodeAudioData(b64(f)));}catch(e){console.warn(name,e);} } } };
function play(name,vol=1,rate=1,loop=false){const l=buffers[name]; if(!l||!l.length)return; const s=AC.createBufferSource(), g=AC.createGain(); s.buffer=l[Math.random()*l.length|0]; s.playbackRate.value=rate*(loop?1:rand(.94,1.06)); s.loop=loop; g.gain.value=vol; s.connect(g); g.connect(master); s.start(); return {s,g,stop(t=.3){g.gain.setTargetAtTime(0,AC.currentTime,t/3); s.stop(AC.currentTime+t);}};}

// ---------- blood, sparks, candle flames ----------
const fx=createFx(scene), {spray,decal}=fx;
let flicker=0;
function updateBlood(dt){ fx.update(dt); flicker+=dt;
  for(const c of world.candles){ const f=1+.16*Math.sin(flicker*13+c.p)+.09*Math.sin(flicker*31+c.p*3); fx.add.push(c.x,c.y+.01,c.z,.055,.13*f,2.6,1.2,.3,1,FX.FLAME); fx.add.push(c.x,c.y,c.z,.34,.34,.3,.11,.02,.55*f,FX.GLOW); }
  fx.flush(); }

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
export {world,lightArea,fx,Trail,fxSettings,THREE,scene,camera,renderer,Actor,Cloth,parse,play,spray,decal,updateBlood,solids,fires,embers,mist,bell,moon,rim,keyFill,loadAudio,AC,master,ARENA,V3,UP,rand,clamp,TAU,$,ANIM,A,
  EffectComposer,RenderPass,UnrealBloomPass,ShaderPass,OutputPass};
