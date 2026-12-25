import {fx,Trail,fxSettings,THREE,scene,camera,renderer,Actor,Cloth,parse,play,spray,decal,updateBlood,solids,fires,embers,mist,bell,moon,rim,keyFill,loadAudio,AC,ARENA,V3,UP,rand,clamp,TAU,$,ANIM,
  EffectComposer,RenderPass,UnrealBloomPass,ShaderPass,OutputPass} from './main.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';

const composer=new EffectComposer(renderer); composer.addPass(new RenderPass(scene,camera));
const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.55,.55,.82); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade=new ShaderPass({uniforms:{tDiffuse:{value:null},hurt:{value:0},feed:{value:0},toll:{value:0},time:{value:0}},
 vertexShader:'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse; uniform float hurt,feed,toll,time; varying vec2 u;
 void main(){ vec2 c=u-.5; float r=dot(c,c); float ab=(toll*.012+feed*.003)*r*4.;
  vec3 k=vec3(texture2D(tDiffuse,u+c*ab).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-c*ab).b);
  float l=dot(k,vec3(.3,.59,.11)); k=mix(vec3(l),k,1.06-toll*.7); k*=mix(vec3(.93,.97,1.08),vec3(1.07,1.,.93),smoothstep(.1,.7,l));
  k*=1.-smoothstep(.12,.62,r)*(.62+feed*.3);
  k=mix(k,vec3(.35,.0,.01),(hurt*.8+feed*.35)*smoothstep(.08,.5,r));
  k+=(fract(sin(dot(u*vec2(1234.,877.)+time,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;
  gl_FragColor=vec4(k,1.);}`});
composer.addPass(grade);

const keys={}, mouse={yaw:Math.PI,pitch:.16,dist:4.6};
let trail,hero,cloth,wardens=[],heads=[],orbs=[],state='idle',stateT=0,combo=0,queued=false,victim=null,hp=100,blood=60,kills=0,hitstop=0,shake=0,started=false,viewer=false,tollT=45,vel=V3(),facing=0,lastFoot={l:0,r:0},feedSnd=null,hitSet=new Set(),gltfW,time=0;
const timers=[]; const later=(sec,fn)=>timers.push({t:sec,fn});
const forward=a=>V3(Math.sin(a),0,Math.cos(a));
const angDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
function msg(t,d=2.5){const m=$('msg');m.textContent=t;m.style.opacity=1;clearTimeout(msg.h);msg.h=setTimeout(()=>m.style.opacity=0,d*1000);}

// ---------- wardens ----------
function spawnWarden(x,z){ const a=new Actor(gltfW,clone); a.root.position.set(x,0,z);
  // SkeletonUtils clones share geometry and materials, which is what we want
  a.play('idle'); a.mixer.update(rand(0,4));
  wardens.push({a,hp:3,state:'idle',t:0,cool:rand(1,3),face:rand(0,TAU),dead:false}); }
function spawnWave(){ const n=4; for(let i=0;i<n;i++){ const a=(i/n)*TAU+rand(-.3,.3)+.4; spawnWarden(Math.sin(a)*rand(6.5,10),Math.cos(a)*rand(6.5,10)); } }
function setW(w,s){w.state=s;w.t=0;}
function headParts(w,re=/^(headmesh|headgear|eyes|teeth)$/){const l=[];w.a.root.traverse(o=>{if(o.isSkinnedMesh){let p=o;while(p&&!re.test(p.name))p=p.parent;if(p)l.push(o);}});return l;}
function behead(w,dir,re){ w.a.root.updateMatrixWorld(true); const g=new THREE.Group(); const c=w.a.wpos('head').add(V3(0,.06,0)); g.position.copy(c);
  const parts=headParts(w,re).filter(m=>m.visible); if(!parts.length)return; for(const m of parts){ const src=m.geometry, geo=src.clone(); const pos=geo.attributes.position; const v=V3();
    for(let i=0;i<pos.count;i++){v.fromBufferAttribute(src.attributes.position,i); m.applyBoneTransform(i,v); v.applyMatrix4(m.matrixWorld).sub(c); pos.setXYZ(i,v.x,v.y,v.z);}
    geo.deleteAttribute('skinIndex');geo.deleteAttribute('skinWeight');geo.computeVertexNormals();
    const s=new THREE.Mesh(geo,m.material);s.castShadow=true;g.add(s); m.visible=false; }
  scene.add(g); heads.push({g,v:dir.clone().multiplyScalar(rand(1.6,2.8)).add(V3(0,rand(2.6,3.6),0)),w:V3(rand(-9,9),rand(-5,5),rand(-9,9)),t:0});
  if(!re)w.neck=2.2; }
function kill(w,dir,decap){ if(w.dead)return; w.dead=true; setW(w,'dead'); w.a.play('die',{once:true,fade:.08,speed:decap?1.0:1.15}); kills++;
  play('death',.9); play('gore_splat',1); const n=w.a.wpos('neck_01');
  if(decap){fx.splash(n,dir,1.6); behead(w,dir); play('bone_crack',1); spray(n,V3(0,1,0),240,4.6,1.1); shake=.3; hitstop=.11;} else spray(n,dir,60,3,1);
  later(.7,()=>{const p=w.a.root.position;decal(p.x-dir.x*.5,p.z-dir.z*.5,rand(2.0,2.8),1);decal(p.x+dir.x*.4,p.z+dir.z*.4,rand(.8,1.4),1);});
  if(wardens.every(x=>x.dead))later(4,()=>{msg('The bell calls more of the faithful',4);tollBell();later(2.5,()=>{wardens.forEach(x=>scene.remove(x.a.root));wardens=[];spawnWave();});}); }
function damage(w,dmg,dir,heavy){ if(w.dead||w.state==='held')return; w.hp-=dmg; const c=w.a.wpos('spine_03');
  spray(c,dir,heavy?110:55,heavy?4.8:3.4,.9); fx.splash(c,dir,heavy?1.25:.85); fx.sparkBurst(c,dir,heavy?26:10,heavy); fx.flash(c,heavy?1.1:.65,2.4,1.5,1.1); decal(c.x+dir.x*.9,c.z+dir.z*.9,rand(.7,1.3)); play('hit_flesh',1); shake=Math.max(shake,heavy?.25:.12); hitstop=heavy?.1:.065;
  w.a.root.position.addScaledVector(dir,heavy?.5:.22);
  if(w.hp<=0){ kill(w,dir,heavy||Math.random()<.35); return; }
  play('victim_scream',.7); if(w.hp===1){setW(w,'broken');w.a.play('cower',{fade:.1});} else {setW(w,'hurt');w.a.play('hit',{once:true,fade:.06,restart:true});} }
function updateWarden(w,dt){ const a=w.a, p=a.root.position; w.t+=dt; a.mixer.update(dt);
  if(w.neck>0){w.neck-=dt; const n=a.wpos('neck_01'); if(Math.random()<w.neck*.5)spray(n,V3(0,1,0).applyQuaternion(a.bones.neck_01.getWorldQuaternion(new THREE.Quaternion())),5,2.4*w.neck/2,.3);}
  if(w.dead||w.state==='held')return;
  const to=hero.root.position.clone().sub(p); const d=to.length(); const ang=Math.atan2(to.x,to.z);
  const turn=(s)=>{w.face+=clamp(angDiff(ang,w.face),-s*dt,s*dt); a.root.rotation.y=w.face;};
  if(w.state==='hurt'){ if(w.t>.5)setW(w,'chase'); }
  else if(w.state==='broken'){ turn(2); if(w.t>7){w.hp=2;setW(w,'chase');} }
  else if(w.state==='idle'){ a.play('idle'); if(d<6.5||w.t>rand(5,9)){setW(w,'chase'); if(Math.random()<.5)play('victim_gasp',.5);} }
  else if(w.state==='chase'){ turn(4); if(d>1.45){const run=d>5; a.play(run?'run':'walk',{speed:run?.85:.8}); p.addScaledVector(forward(w.face),(run?ANIM.speed.run*.85:ANIM.speed.walk*.8)*dt);} else {a.play('idle'); w.cool-=dt; if(w.cool<=0){setW(w,'attack');a.play('attack1',{once:true,restart:true,speed:.72,fade:.12});w.hit=false;}} }
  else if(w.state==='attack'){ if(w.t<.4)turn(3); if(!w.hit&&w.t>.5){w.hit=true;play('whoosh_heavy',.6); if(d<1.9&&Math.abs(angDiff(ang,w.face))<1&&state!=='dash'&&state!=='feed'){hurt(9);}} if(w.t>1.35){w.cool=rand(1.2,2.6);setW(w,'chase');} }
  for(const o of wardens)if(o!==w&&!o.dead){const dd=p.clone().sub(o.a.root.position);const L=dd.length();if(L<.8&&L>1e-3)p.addScaledVector(dd,(.8-L)/L*.5);}
  collide(p,.35); }
function hurt(n){ hp=Math.max(0,hp-n); grade.uniforms.hurt.value=1; play('hit_flesh',.8,.85); shake=.22; spray(hero.wpos('spine_03'),forward(facing).negate(),14,2,.7);
  if(state!=='attack'&&state!=='cast'){state='hit';stateT=0;hero.play('hit',{once:true,fade:.06,restart:true});}
  if(hp<=0){state='dead';stateT=0;hero.play('die',{once:true,fade:.1});msg('The hunger takes you. Press R to rise again.',60);} }
function collide(p,r){ for(const s of solids){const dx=p.x-s.x,dz=p.z-s.z,L=Math.hypot(dx,dz);if(L<r+s.r&&L>1e-4){p.x+=dx/L*(r+s.r-L);p.z+=dz/L*(r+s.r-L);}}
  const R=Math.hypot(p.x,p.z); if(R>ARENA){p.x*=ARENA/R;p.z*=ARENA/R;} }

// ---------- hero actions ----------
const nearest=(maxD,arc,filter=()=>true)=>{let best=null,bd=1e9;for(const w of wardens){if(w.dead||!filter(w))continue;const to=w.a.root.position.clone().sub(hero.root.position);const d=to.length();const da=Math.abs(angDiff(Math.atan2(to.x,to.z),facing));if(d<maxD&&da<arc){const s=d+da*.8;if(s<bd){bd=s;best=w;}}}return best;};
const aimAt=w=>{const to=w.a.root.position.clone().sub(hero.root.position);facing=Math.atan2(to.x,to.z);};
const ATT=[{n:'attack1',dur:.82,hit:.36,win:.5,dmg:1,snd:'whoosh_light'},{n:'attack2',dur:.78,hit:.29,win:.45,dmg:1,snd:'whoosh_light'},{n:'attack3',dur:1.38,hit:.58,win:9,dmg:3,snd:'whoosh_heavy'}];
function attack(i){ const t=nearest(3.2,1.9); if(t)aimAt(t); state='attack';stateT=0;combo=i;queued=false;hitSet=new Set(); hero.play(ATT[i].n,{once:true,restart:true,fade:.09}); if(i===2)play('sword_scrape',.6); }
function dash(){ if(state==='dead'||state==='feed'||state==='dash')return; const m=moveDir(); if(m.lengthSq()>0)facing=Math.atan2(m.x,m.z); state='dash';stateT=0;hero.play('dash',{once:true,restart:true,fade:.06});play('dash',.8); }
function feed(){ if(!['idle','walk','run'].includes(state))return; const w=nearest(2.4,2.4,w=>w.state==='broken')||nearest(1.9,1.6); if(!w){msg('No throat within reach');return;}
  aimAt(w); victim=w; behead(w,forward(facing),/^headgear$/); play('footstep',.8,.6); setW(w,'held'); w.a.play('held',{once:true,fade:.2}); state='feed';stateT=0; hero.play('feed',{once:true,restart:true,fade:.14}); play('victim_scream',.9); w.bit=false; }
function cast(){ if(!['idle','walk','run','attack'].includes(state))return; if(blood<18){msg('Too little blood to spend');return;} const t=nearest(14,1.5); if(t)aimAt(t); blood-=18; state='cast';stateT=0;hero.play('cast',{once:true,restart:true,fade:.12});play('magic_charge',.8); hitSet=new Set(); }
function lance(){ const from=hero.wpos('hand_l'); const t=nearest(16,1.2); const dir=t?t.a.wpos('spine_03').sub(from).normalize():forward(facing);
  const g=new THREE.Group(); const core=new THREE.Mesh(new THREE.ConeGeometry(.09,.9,7),new THREE.MeshBasicMaterial({color:new THREE.Color(3.5,.12,.05)}));core.rotation.x=Math.PI/2;g.add(core);
  const l=new THREE.PointLight(0xff1808,14,7,1.8);g.add(l); g.position.copy(from); g.lookAt(from.clone().add(dir)); scene.add(g); orbs.push({g,dir,t:0,hit:new Set()}); play('magic_blast',1); shake=.18; }
function tollBell(){ play('bell_toll',1); bell.userData.swing=1; grade.uniforms.toll.value=1; shake=.3; }

function moveDir(){ const f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0), s=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
  const cf=V3(-Math.sin(mouse.yaw),0,-Math.cos(mouse.yaw)), cr=V3().crossVectors(cf,UP); return cf.multiplyScalar(f).addScaledVector(cr,s).normalize(); }

function updateHero(dt){ const p=hero.root.position; stateT+=dt; const m=moveDir(); const walkKey=keys.ShiftLeft||keys.ShiftRight;
  if(['idle','walk','run'].includes(state)){ const want=m.lengthSq()>0?(walkKey?ANIM.speed.walk:ANIM.speed.run):0;
    vel.lerp(m.clone().multiplyScalar(want),1-Math.exp(-dt*11)); const sp=vel.length();
    if(m.lengthSq()>0)facing+=angDiff(Math.atan2(m.x,m.z),facing)*(1-Math.exp(-dt*13));
    if(sp<.25){state='idle';hero.play('idle',{fade:.22});}
    else if(sp<2.8){state='walk';hero.play('walk',{speed:clamp(sp/ANIM.speed.walk,.6,1.35),fade:.2});}
    else{state='run';hero.play('run',{speed:sp/ANIM.speed.run,fade:.2});}
    p.addScaledVector(vel,dt);
  } else { vel.multiplyScalar(Math.exp(-dt*9)); p.addScaledVector(vel,dt); }
  if(state==='attack'){ const a=ATT[combo]; const lunge=combo===2?[.45,.62,3.4]:[.2,.42,2.6]; if(stateT>lunge[0]&&stateT<lunge[1]&&!nearest(1.1,1.4))p.addScaledVector(forward(facing),lunge[2]*dt);
    if(stateT>=a.hit-.12&&!a.played){play(a.snd,.85);a.played=true;}
    if(stateT>=a.hit&&stateT<a.hit+.12){ for(const w of wardens){ if(w.dead||hitSet.has(w))continue; const to=w.a.root.position.clone().sub(p); const d=to.length(); if(d<(combo===2?2.3:2.05)&&Math.abs(angDiff(Math.atan2(to.x,to.z),facing))<(combo===2?.7:1.35)){hitSet.add(w);damage(w,a.dmg,to.normalize(),combo===2);blood=Math.min(100,blood+3);} } if(combo===2&&!a.thud){a.thud=true;play('bone_crack',.5,.7);shake=Math.max(shake,.16);} }
    if(queued&&stateT>a.win&&combo<2){a.played=false;attack(combo+1);} else if(stateT>a.dur){a.played=false;a.thud=false;state='idle';} }
  else if(state==='dash'){ if(stateT<.36){p.addScaledVector(forward(facing),11*(1-stateT/.5)*dt); if(Math.random()<.9){const c=hero.wpos('spine_02');spawnSmoke(c);}} if(stateT>.5)state='idle'; }
  else if(state==='cast'){ if(stateT>.52&&!hitSet.has('c')){hitSet.add('c');lance();} else if(stateT<.5&&Math.random()<.8){const h=hero.wpos('hand_l');spray(h,V3(0,.2,0),1,.6,.35);} if(stateT>1.2)state='idle'; }
  else if(state==='hit'){ if(stateT>.4)state='idle'; }
  else if(state==='feed'){ const w=victim; const local=V3(ANIM.mouth[0],ANIM.mouth[2],-ANIM.mouth[1]); const mouth=local.applyAxisAngle(UP,facing).add(p);
    if(stateT<3.55){ w.face=facing+Math.PI+.25; w.a.root.rotation.y=w.face; w.a.root.updateMatrixWorld(true); const neck=w.a.wpos('neck_01').add(V3(0,.04,0)); const d=mouth.sub(neck).addScaledVector(forward(facing),.05);
      const k=1-Math.exp(-dt*(stateT<.4?7:18)); w.a.root.position.addScaledVector(d,k); w.a.root.position.y=clamp(w.a.root.position.y,-.05,.22); }
    if(stateT>1.02&&!w.bit){w.bit=true;play('bite',1);feedSnd=play('feed_loop',.9,1,true);shake=.16;spray(w.a.wpos('neck_01'),forward(facing).negate(),26,1.8,.8);}
    if(stateT>1.02&&stateT<3.45){grade.uniforms.feed.value=Math.min(1,grade.uniforms.feed.value+dt*2.5)*(.85+.15*Math.sin(stateT*7)); blood=Math.min(100,blood+22*dt);hp=Math.min(100,hp+16*dt); if(Math.random()<.12)spray(w.a.wpos('neck_01'),V3(0,-1,0),2,.6,.25);}
    if(stateT>3.55&&!w.dead){ if(feedSnd){feedSnd.stop(.25);feedSnd=null;} w.a.root.position.y=0; kill(w,forward(facing),false); play('heartbeat',.8); }
    if(stateT>4.25){state='idle';victim=null;} }
  if(state==='dead')return;
  collide(p,.35); hero.root.rotation.y=facing;
  // footsteps from the feet themselves
  if(state==='walk'||state==='run')for(const s of['l','r']){const y=hero.wpos('foot_'+s).y; const down=y<.125; if(down&&!lastFoot[s])play('footstep',state==='run'?.55:.32); lastFoot[s]=down;} }

const smokeTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(10,4,14,.85)');r.addColorStop(1,'rgba(10,4,14,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);})();
const smokes=[]; function spawnSmoke(c){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,transparent:true,depthWrite:false}));s.position.copy(c).add(V3(rand(-.3,.3),rand(-.8,.5),rand(-.3,.3)));s.scale.setScalar(rand(.35,.8));scene.add(s);smokes.push({s,l:.55});}

function updateWorld(dt){
  for(const f of fires){ f.light.intensity=30+Math.sin(time*11+f.x)*4+Math.sin(time*23+f.z)*3+rand(-2,2);
    for(const k of f.fl){k.t+=dt*k.v*1.3;if(k.t>1)k.t-=1;k.s.position.set(f.x+k.dx*(1-k.t),1.3+k.t*.85,f.z+k.dz*(1-k.t));k.s.scale.setScalar(.42*(1-k.t)+.05);k.s.material.opacity=(1-k.t)*.85;} }
  const ep=embers.geometry.attributes.position; for(let i=0;i<ep.count;i++){let y=ep.getY(i)+dt*.35; if(y>7)y=0; ep.setY(i,y); ep.setX(i,ep.getX(i)+Math.sin(time+i)*dt*.2);} ep.needsUpdate=true;
  for(const s of mist){s.position.x+=dt*.25; if(s.position.x>16)s.position.x=-16;}
  for(let i=smokes.length-1;i>=0;i--){const s=smokes[i];s.l-=dt;s.s.material.opacity=s.l/.55;s.s.scale.multiplyScalar(1+dt);s.s.position.y+=dt*.4;if(s.l<=0){scene.remove(s.s);smokes.splice(i,1);}}
  for(const h of heads){ if(h.t>4)continue; h.t+=dt; h.v.y-=9.8*dt; h.g.position.addScaledVector(h.v,dt); h.g.rotation.x+=h.w.x*dt;h.g.rotation.y+=h.w.y*dt;h.g.rotation.z+=h.w.z*dt;
    if(h.g.position.y<.15){h.g.position.y=.15; if(Math.abs(h.v.y)>1){play('gore_splat',.6);decal(h.g.position.x,h.g.position.z,rand(.5,1));} h.v.y*=-.28; h.v.x*=.55;h.v.z*=.55;h.w.multiplyScalar(.5);} 
    if(h.t<1.5&&Math.random()<.4)spray(h.g.position,V3(0,-1,0),2,1,.4); }
  while(heads.length>10)scene.remove(heads.shift().g);
  for(let i=orbs.length-1;i>=0;i--){const o=orbs[i];o.t+=dt;o.g.position.addScaledVector(o.dir,18*dt);spray(o.g.position,o.dir,4,2,.5);
    for(const w of wardens){if(w.dead||o.hit.has(w))continue;if(w.a.wpos('spine_03').distanceTo(o.g.position)<.75){o.hit.add(w);damage(w,2,o.dir.clone().setY(0).normalize(),false);hp=Math.min(100,hp+6);}}
    if(o.t>1.1){scene.remove(o.g);orbs.splice(i,1);}}
  const sw=bell.userData.swing||0; bell.rotation.z=Math.sin(time*2.6)*.28*sw+Math.sin(time*.6)*.012; bell.userData.swing=sw*Math.exp(-dt*.35);
  tollT-=dt; if(tollT<0&&started&&!viewer){tollT=rand(55,80);tollBell();msg('The Mother tolls');}
}

// ---------- camera ----------
const camPos=V3(), camTgt=V3(0,1.3,0);
function updateCamera(dt){ let tgt=hero.root.position.clone().add(V3(0,1.32,0)); let dist=mouse.dist, pitch=mouse.pitch, yaw=mouse.yaw;
  if(state==='feed'&&!viewer){ tgt.add(forward(facing).multiplyScalar(.35)).y+=.18; dist=2.5; yaw=facing+Math.PI*.40; pitch=.06; }
  camTgt.lerp(tgt,1-Math.exp(-dt*12));
  const want=V3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(dist).add(camTgt);
  const R=Math.hypot(want.x,want.z); if(R>ARENA+.4){want.x*=(ARENA+.4)/R;want.z*=(ARENA+.4)/R;} want.y=Math.max(.25,want.y);
  camPos.lerp(want,1-Math.exp(-dt*(state==='feed'?4:16))); camera.position.copy(camPos);
  if(shake>0){camera.position.x+=rand(-1,1)*shake*.12;camera.position.y+=rand(-1,1)*shake*.12;shake=Math.max(0,shake-dt*1.3);}
  camera.lookAt(camTgt);
  const h=hero.root.position; moon.position.set(h.x-7,13,h.z+6); moon.target.position.copy(h);
  rim.position.set(h.x-Math.sin(yaw)*5+2,3,h.z-Math.cos(yaw)*5); rim.target.position.copy(h);
  keyFill.position.set(h.x+Math.sin(yaw+.7)*2.2,2.6,h.z+Math.cos(yaw+.7)*2.2); }

// ---------- viewer (inspect the model) ----------
const CLIPS=['idle','walk','run','attack1','attack2','attack3','dash','cast','feed','hit','die'];
let vi=0;
function setViewer(on){ viewer=on; document.body.classList.toggle('viewer',on); for(const w of wardens)w.a.root.visible=!on; if(on){state='idle';hero.root.position.set(0,0,2);facing=0;mouse.yaw=.45;mouse.dist=4.2;mouse.pitch=.06;cloth.reset();hero.play(CLIPS[vi],{restart:true});} else mouse.dist=4.6; $('clip').textContent=CLIPS[vi]; }

// ---------- input ----------
addEventListener('keydown',e=>{ if(!started)return; keys[e.code]=true; if(e.repeat)return;
  if(e.code==='KeyV'){setViewer(!viewer);return;}
  if(viewer){ if(e.code==='ArrowRight'||e.code==='ArrowLeft'){vi=(vi+(e.code==='ArrowRight'?1:CLIPS.length-1))%CLIPS.length;hero.play(CLIPS[vi],{restart:true});$('clip').textContent=CLIPS[vi];} return; }
  if(state==='dead'){ if(e.code==='KeyR'){hp=100;blood=60;state='idle';hero.play('idle',{restart:true});$('msg').style.opacity=0;} return; }
  if(e.code==='Space'){e.preventDefault();dash();} if(e.code==='KeyF'||e.code==='KeyE')feed(); if(e.code==='KeyQ')cast(); if(e.code==='KeyJ')clickAttack(); if(e.code==='KeyB')tollBell(); });
addEventListener('keyup',e=>keys[e.code]=false); addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
function clickAttack(){ if(['idle','walk','run'].includes(state))attack(0); else if(state==='attack')queued=true; }
let drag=false;
renderer.domElement.addEventListener('mousedown',e=>{ if(!started)return; if(viewer){drag=true;return;} if(document.pointerLockElement!==renderer.domElement){renderer.domElement.requestPointerLock?.();drag=true;} if(e.button===0&&state!=='dead')clickAttack(); if(e.button===2)cast(); });
addEventListener('mouseup',()=>drag=false); addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('mousemove',e=>{ if(document.pointerLockElement!==renderer.domElement&&!drag)return; mouse.yaw-=e.movementX*.0032; mouse.pitch=clamp(mouse.pitch+e.movementY*.0028,-.12,1.1); });
addEventListener('wheel',e=>{mouse.dist=clamp(mouse.dist*(1+Math.sign(e.deltaY)*.1),.8,9);});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);});

// ---------- graphics quality (P) and frame counter (O) ----------
const QUALITY=[{n:'Low',ratio:.75,shadow:0,bloom:false,fx:.4},{n:'Medium',ratio:1,shadow:1024,bloom:true,fx:.75},{n:'High',ratio:1.5,shadow:2048,bloom:true,fx:1}];
let quality=2, showFps=false, frames=0, fpsAt=performance.now(); try{const q=localStorage.getItem('mb-quality'); if(q!==null&&QUALITY[+q])quality=+q;}catch{}
const fpsBox=document.createElement('div'); fpsBox.style.cssText='position:fixed;top:8px;left:10px;color:#d8c9a0;font:13px monospace;z-index:20;display:none;text-shadow:0 1px 2px #000'; document.body.appendChild(fpsBox);
function applyQuality(){ const q=QUALITY[quality]; const ratio=Math.min(devicePixelRatio,q.ratio)*(q.ratio<1?q.ratio:1); renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio); renderer.setSize(innerWidth,innerHeight); composer.setSize(innerWidth,innerHeight);
  bloom.enabled=q.bloom; fxSettings.particles=q.fx; const sun=scene.children.find(o=>o.isDirectionalLight&&(o.userData.sun||o.castShadow)); if(sun){sun.userData.sun=true; sun.castShadow=q.shadow>0; if(q.shadow){sun.shadow.mapSize.set(q.shadow,q.shadow); sun.shadow.map?.dispose(); sun.shadow.map=null;}} }
function countFrame(){ frames++; const now=performance.now(); if(now-fpsAt<500)return; if(showFps)fpsBox.textContent=`${Math.round(frames*1000/(now-fpsAt))} img/s · ${QUALITY[quality].n} · ${renderer.info.render.calls} calls · ${(renderer.info.render.triangles/1000|0)}k tris`; frames=0; fpsAt=now; }
renderer.info.autoReset=false;
addEventListener('keydown',e=>{ if(e.repeat)return; if(e.code==='KeyO'){showFps=!showFps; fpsBox.style.display=showFps?'block':'none';}
  if(e.code==='KeyP'){quality=(quality+1)%QUALITY.length; applyQuality(); try{localStorage.setItem('mb-quality',quality);}catch{} msg('Graphics: '+QUALITY[quality].n,1.5);} });

// ---------- loop ----------
function step(dt){ time+=dt;
  for(let i=timers.length-1;i>=0;i--){timers[i].t-=dt;if(timers[i].t<=0){const f=timers[i].fn;timers.splice(i,1);f();}}
  if(hitstop>0){hitstop-=dt;dt*=.08;}
  if(viewer){ hero.mixer.update(dt); const a=hero.cur; if(a&&a.loop===THREE.LoopOnce&&a.time>=a.getClip().duration-.001){a.reset().play();} hero.root.rotation.y=facing; }
  else { if(started)updateHero(dt); hero.mixer.update(dt); for(const w of wardens)updateWarden(w,dt); }
  cloth.update(dt);
  { const c=state==='attack'&&!viewer?[[.24,.50],[.17,.42],[.48,.66]][combo]:null; let on=!!c&&stateT>c[0]&&stateT<c[1];
    if(viewer&&/^attack/.test(hero.name))on=hero.time>.25&&hero.time<.7;
    trail.update(dt,on,combo===2?1:.85); }
  updateWorld(dt); updateBlood(dt); updateCamera(dt);
  grade.uniforms.hurt.value*=Math.exp(-dt*3); if(state!=='feed')grade.uniforms.feed.value*=Math.exp(-dt*3); grade.uniforms.toll.value*=Math.exp(-dt*.8); grade.uniforms.time.value=time%10;
  $('hp').style.width=hp+'%'; $('bl').style.width=blood+'%'; $('kills').textContent=kills;
  const c=started&&!viewer&&['idle','walk','run'].includes(state)&&nearest(2.4,2.4,w=>w.state==='broken'); $('prompt').style.opacity=c?1:0; }
let last=performance.now(), manual=false;
function frame(now){ requestAnimationFrame(frame); if(manual)return; const dt=Math.min((now-last)/1000,1/20); last=now; step(dt); renderer.info.reset(); composer.render(); countFrame(); }
(async()=>{ const [h,w]=await Promise.all([parse('sevran'),parse('warden')]); gltfW=w; hero=new Actor(h); hero.root.position.set(0,0,2); facing=Math.PI; hero.play('idle'); cloth=new Cloth(hero); trail=new Trail(scene,hero); spawnWave(); applyQuality();
  camPos.set(2,2,7); $('start').textContent='Click to wake'; $('title').classList.add('ready');
  $('title').addEventListener('click',async()=>{ if(started)return; started=true; $('title').style.opacity=0; setTimeout(()=>$('title').remove(),1200); facing=Math.PI; mouse.yaw=0;
    await AC.resume(); await loadAudio(); play('ambience_loop',.55,1,true); play('music_loop',.42,1,true); tollBell(); msg('Pull the city\'s teeth, Headsman.',4); });
  requestAnimationFrame(frame);
  window.GAME={ step:(n,dt=1/30)=>{manual=true;for(let i=0;i<n;i++)step(dt);renderer.info.reset();composer.render();}, info:()=>({calls:renderer.info.render.calls,tris:renderer.info.render.triangles}), quality:q=>{quality=q;applyQuality();}, start:()=>{started=true;$('title')?.remove();mouse.yaw=0;}, key:(c,v)=>keys[c]=v, feed, cast, dash, attack:clickAttack, setViewer, hero:()=>hero, wardens:()=>wardens, cam:(y,p,d)=>{mouse.yaw=y;mouse.pitch=p;mouse.dist=d;}, state:()=>state };
})();

// ---------- show the keys printed on the player's own keyboard (the bindings are physical, so AZERTY already works) ----------
(async()=>{ let azerty=(navigator.language||'').startsWith('fr');
  try{ const m=await navigator.keyboard?.getLayoutMap(); if(m)azerty=m.get('KeyW')==='z'; }catch{}
  if(!azerty)return; const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT); let n;
  while((n=walk.nextNode())){ if(n.parentElement.tagName!=='SCRIPT')n.nodeValue=n.nodeValue.replace('WASD','ZQSD').replace(/\bQ (or|\/) /,'A $1 ').replace(/\bQ or right/,'A or right'); } })();
