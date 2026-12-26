// Everything past the cloister: the door under the Mother, two galleries, the ossuary, the foundry and the last door.
// Built with the cloister's own masonry kit, so it is merged and baked the same way.
import * as THREE from 'three';

// where a body may stand. `door` = index of the door that must be open first
export const WALK=[
  {x0:-2.4,x1:2.4,z0:-18.9,z1:-12},                 // under the great bell
  {x0:-1.4,x1:1.4,z0:-28.9,z1:-18.5,door:0},        // first gallery
  {x0:-8.6,x1:8.6,z0:-45.6,z1:-28.5,door:0},        // ossuary
  {x0:-1.4,x1:1.4,z0:-54.9,z1:-45.3,door:1},        // second gallery
  {x0:-10.6,x1:10.6,z0:-73.6,z1:-54.5,door:1},      // foundry
  {x0:-1.4,x1:1.4,z0:-80,z1:-73.3,door:2},          // the way out
];
export const BRAZIERS=[
  {x:-6,z:-32,area:1},{x:6,z:-32,area:1},{x:-6,z:-42.5,area:1},{x:6,z:-42.5,area:1},
  {x:-8,z:-58,area:2},{x:8,z:-58,area:2},{x:-8,z:-70,area:2},{x:8,z:-70,area:2},
];
export const DOOR_Z=[-19.35,-46,-74];

export function buildRooms(k,scene){
  const {put,mat4,at,world,lamp,rod,chain,candleCluster,rubble,banner,tomb,bearer,cage,spandrel,tube,lathe,BOX,SPH,SPHL,CYL,CONE,woodT}=k;
  const solids=[], V=(x,y,z)=>new THREE.Vector3(x,y,z), PI=Math.PI;
  const flat={cast:false,ao:0};

  // a wall seen only from inside (+z of its frame)
  function wall(cx,cz,ry,len,h,{pil=true}={}){
    const F=mat4(cx,0,cz,0,ry,0);
    put('stone',new THREE.PlaneGeometry(len,h,Math.max(2,Math.round(len*2)),Math.round(h*2.4)),at(F,0,h/2,0),0x8d8690,{cast:false});
    put('stone',BOX,at(F,0,.25,.12,0,0,0,len,.5,.24),0x9a9096,{cast:false});
    put('stone',BOX,at(F,0,h,.08,0,0,0,len+.1,.24,.36),0x968c90,flat);
    for(let i=0,n=Math.floor(len/1.1);i<n;i++)put('stone',BOX,at(F,-len/2+(i+.5)*len/n,h-.3,.1,0,0,0,.16,.26,.22),0x726a70,flat);
    if(pil){const n=Math.max(1,Math.round(len/3.8)); for(let i=0;i<=n;i++){const x=-len/2+.25+(len-.5)*i/n;
      put('carve',CYL(.17,.2,h-.3,8),at(F,x,(h-.3)/2,.14),0xa49a94,flat); put('carve',CYL(.3,.18,.3,8),at(F,x,h-.5,.14),0xaca29a,flat); put('stone',BOX,at(F,x,.18,.16,0,0,0,.56,.36,.4),0xa09690,flat);}}
  }
  // end wall of a room with a pointed doorway in the middle
  function doorWall(z,ry,half,h){
    const seg=half-1.8; for(const s of[-1,1])wall(s*(1.8+seg/2),z,ry,seg,h);
    spandrel(mat4(0,0,z,0,ry,0),3.6,3.4,.8,2.4,h,.5,0x9e9490);
  }
  function gallery(z0,z1,h=5.4){           // z0 > z1
    const len=z0-z1, mid=(z0+z1)/2;
    wall(-1.8,mid,PI/2,len,h,{pil:false}); wall(1.8,mid,-PI/2,len,h,{pil:false});
    for(let z=z0-2.2;z>z1+1.2;z-=2.9){ spandrel(mat4(0,0,z),3.6,3.3,.8,2.4,h,.36,0x8e8486);
      for(const s of[-1,1])put('carve',CYL(.12,.14,2.4,8),mat4(s*1.66,1.2,z),0xa49a94,flat); }
    for(let z=z0-1,i=0;z>z1+.5;z-=2.9,i++){ const s=i%2?1:-1; candleCluster(V(s*1.52,0,z),5,.18); lamp(V(0,3.2,z-1.4),i%2?0x40508c:0x8c4a28,3.2,4.2); }
  }
  function skull(F,s=1){ const c=0xb3a68a,o={cast:false,moss:.3,ao:0};
    put('carve',SPHL,at(F,0,0,0,0,0,0,.14*s,.15*s,.15*s),c,o); put('carve',BOX,at(F,0,-.13*s,.05*s,0,0,0,.12*s,.07*s,.09*s),c,o);
    for(const e of[-1,1])put('carve',SPHL,at(F,e*.055*s,-.01*s,.13*s,0,0,0,.034*s,.04*s,.016*s),0x0e0a0a,o); }
  // shelves of the dead set into a wall
  function niches(cx,cz,ry,len){ const F=mat4(cx,0,cz,0,ry,0);
    for(const y of[1.25,2.15,3.05]){ put('stone',BOX,at(F,0,y-.22,.2,0,0,0,len,.12,.4),0x8a8084,flat);
      for(let x=-len/2+.25,i=0;x<len/2-.2;x+=.36,i++){ if((i*7+Math.round(y*3))%11===0)continue; skull(at(F,x,y,.2,0,((i*13)%5-2)*.14,((i*5)%3-1)*.08),.9+((i*3)%4)*.05); } } }
  function bones(c,n,r){ for(let i=0;i<n;i++){const a=i*2.4,d=r*Math.sqrt((i+.5)/n),x=c.x+Math.cos(a)*d,z=c.z+Math.sin(a)*d,b=a*3.1,y=.05+(1-d/r)*.22*((i%3)/2);
      rod('carve',V(x,y,z),V(x+Math.cos(b)*.36,y+.04,z+Math.sin(b)*.36),.028,0xa89a7e,{cast:false,moss:0,ao:0},5); if(i%6===0)skull(mat4(x,y+.12,z,.2,b,.3),.85);} }
  function smallBell(x,y,z,s,hang){ put('carve',lathe([[0,0],[.42,-.02],[.66,-.12],[.86,-.55],[.99,-1.45],[1.28,-2.35],[1.7,-2.82],[1.66,-3.05],[1.5,-2.95]],24),mat4(x,y,z,0,0,0,s),0x8a6a3a,{cast:false,moss:.4,ao:0});
    for(const o of[-1,1])chain(V(x+o*.2*s,y+.1,z),V(x+o*.2*s,hang,z),0,.09); }

  // ---------- gallery under the bell ----------
  gallery(-19.6,-28);
  // ---------- II. the ossuary ----------
  doorWall(-28,PI,9,6.6); doorWall(-46,0,9,6.6);
  wall(-9,-37,PI/2,18,6.6); wall(9,-37,-PI/2,18,6.6);
  for(const s of[-1,1]){ for(const z of[-31.6,-37.3,-43])niches(s*8.95,z,-s*PI/2,3.1);
    for(const z of[-34.4,-40.2]){ tomb(mat4(s*7.6,0,z,0,-s*PI/2,0)); solids.push({x:s*7.6,z:z+.6,r:.65},{x:s*7.6,z:z-.6,r:.65});
      candleCluster(V(s*7.2,0,z+1.7),8,.24); }
    banner(mat4(s*4.6,0,-45.8),4.4,1.3,3.4); bearer(mat4(s*2.9,0,-45.1),.92); solids.push({x:s*2.9,z:-45.1,r:.65});
    bones(V(s*7.8,0,-29.6),46,1.1); bones(V(s*8,0,-44.6),40,1);
    lamp(V(s*7,3,-37),0x3e58b0,3.4,6.5); lamp(V(s*3,3.5,-45),0x8c2840,3.6,5); lamp(V(s*4,3,-29),0x9a4a20,3,5); }
  for(let x=-7;x<=7;x+=3.5){ chain(V(x,6.4,-28.3),V(x,6.4,-45.7),.5,.11); }
  cage(mat4(-4.2,0,-37),3.6,6.5); cage(mat4(4.2,0,-37,0,1.3,0),4.1,6.5);
  // ---------- second gallery ----------
  gallery(-46.2,-54);
  // ---------- III. the foundry of saints ----------
  doorWall(-54,PI,11,8); doorWall(-74,0,11,8);
  wall(-11,-64,PI/2,20,8); wall(11,-64,-PI/2,20,8);
  for(const s of[-1,1]){
    for(const z of[-60,-68]){ put('stone',CYL(.55,.62,5.4,8),mat4(s*7.4,2.7,z),0x9c928e,{cast:false}); put('stone',CYL(.8,.55,.5,8),mat4(s*7.4,5.6,z),0xb0a6a0,flat); solids.push({x:s*7.4,z,r:.7});
      chain(V(s*7.4,5.2,z),V(s*4,7.6,z),.6,.1); }
    smallBell(s*5,6.6,-64,.75,8.4); smallBell(s*9,5.4,-55.8,.55,8); smallBell(s*9,4.9,-72,.6,8);
    // furnace mouths
    const F=mat4(s*10.95,0,-64,0,-s*PI/2,0);
    put('stone',BOX,at(F,0,1.3,.35,0,0,0,3.4,2.6,.7),0x5a4a46,{cast:false});
    put('carve',SPH,at(F,0,.95,.68,0,0,0,.95,.9,.12),0x140806,flat);
    for(let i=-3;i<=3;i++)put('iron',BOX,at(F,i*.25,.95,.82,0,0,0,.05,1.6,.05),0x2a2226,flat);
    for(let i=0;i<9;i++)candleCluster(world(F,-1.1+i*.27,.0,.95),3,.1,false);
    lamp(world(F,0,1.1,1.2),0xff5a14,11,7.5);
    banner(mat4(s*5.2,0,-73.8),5.2,1.6,4.4); bearer(mat4(s*3,0,-73),1.1); solids.push({x:s*3,z:-73,r:.8});
    lamp(V(s*6,4,-55),0x7a50c8,3.6,7); lamp(V(s*4,4.5,-73),0x4a68c8,4,7);
    rubble(world(mat4(s*9,0,-55.5),0,0,0),26,1.3,.22); }
  // the great mould in the floor
  for(const r of[3.6,2.7])put('carve',new THREE.TorusGeometry(r,.07,6,64),mat4(0,.05,-64,PI/2),0x8a6a34,{cast:false,moss:0,ao:0});
  // ---------- the way out ----------
  gallery(-74.2,-81,5.4); wall(0,-81,0,3.6,5.4,{pil:false}); lamp(V(0,2.5,-80),0x9ab4ff,8,6);

  // ---------- doors ----------
  const wood=new THREE.MeshStandardMaterial({map:woodT,color:0xe8b898,roughness:.75,emissive:0x8a5030,emissiveMap:woodT});
  const iron=new THREE.MeshStandardMaterial({color:0x8a7258,metalness:.8,roughness:.4,emissive:0x1c120a});
  const archY=(x,w,q=.8)=>{const r=w*q,h=w/2;return Math.sqrt(Math.max(0,r*r-(Math.min(Math.abs(x),h)+r-h)**2));};
  function door(z){
    const leaves=[];
    for(const s of[-1,1]){
      const hinge=new THREE.Group(); hinge.position.set(s*1.7,0,z); scene.add(hinge);
      const sh=new THREE.Shape(); sh.moveTo(0,0); sh.lineTo(-s*1.69,0); for(let i=12;i>=0;i--){const u=1.69*i/12; sh.lineTo(-s*u,2.4+archY(s*(1.7-u),3.4));} sh.lineTo(0,0);
      const add=(g,m,x=0,y=0,zz=0)=>{const o=new THREE.Mesh(g,m); o.position.set(x,y,zz); o.castShadow=false; o.receiveShadow=true; hinge.add(o); return o;};
      add(new THREE.ExtrudeGeometry(sh,{depth:.18,bevelEnabled:false}),wood,0,0,-.09);
      for(const y of[.45,1.5,2.6]){ add(new THREE.BoxGeometry(1.66,.13,.24),iron,-s*.85,y,0);
        for(let i=0;i<5;i++)add(new THREE.SphereGeometry(.045,8,6),iron,-s*(.16+i*.36),y,.13); }
      add(new THREE.TorusGeometry(.15,.03,6,18),iron,-s*1.4,1.95,.15);
      leaves.push({hinge,s});
    }
    const seal=new THREE.Group(); const sm=new THREE.MeshBasicMaterial({color:new THREE.Color(2.2,.08,.04),transparent:true,depthWrite:false});
    seal.add(new THREE.Mesh(new THREE.TorusGeometry(.5,.025,6,40),sm)); const nail=new THREE.Mesh(new THREE.BoxGeometry(.035,1.3,.02),sm); nail.rotation.z=.35; seal.add(nail);
    seal.add(new THREE.Mesh(new THREE.TorusGeometry(.22,.022,6,3,Math.PI*2),sm)); seal.position.set(0,2.35,z+.17); scene.add(seal);
    const d={z,open:false,t:0,
      unlock(){d.open=true;},
      update(dt,time){ if(!d.open){sm.opacity=.6+.3*Math.sin(time*2.2);return;} if(d.t>=1)return; d.t=Math.min(1,d.t+dt/2.6); const e=d.t*d.t*(3-2*d.t);
        for(const l of leaves)l.hinge.rotation.y=-l.s*1.52*e; sm.opacity=Math.max(0,1-d.t*2.5); seal.visible=sm.opacity>0; } };
    return d;
  }
  return {solids,doors:DOOR_Z.map(door)};
}
