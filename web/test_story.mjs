// attack rules and the three-hall story, checked in the running game
export default async p=>{ const S=async n=>p.screenshot({path:`../renders/${n}.png`}); const E=(f,a)=>p.evaluate(f,a); const log=(k,v)=>console.log(k,JSON.stringify(v));
 p.on('pageerror',e=>console.log('PAGEERROR',e.message));
 const setup=()=>E(()=>{const G=GAME,h=G.hero(),w=G.wardens(); h.root.position.set(0,0,2); [[0,.4],[-1.1,.8],[1.1,.8],[10,8]].forEach(([x,z],i)=>{w[i].a.root.position.set(x,0,z);w[i].hp=6;w[i].state='hurt';w[i].t=-99;}); });
 await E(()=>{GAME.start(); GAME.cam(0,.32,5.2); GAME.step(10)});
 await setup(); await E(()=>{GAME.step(3);GAME.attack();GAME.step(12)}); await S('a1'); log('after horizontal',await E(()=>GAME.wardens().map(w=>w.hp)));
 await E(()=>GAME.step(40)); await setup(); await E(()=>{GAME.step(3);GAME.heavy();GAME.step(20)}); await S('a2'); log('after vertical',await E(()=>GAME.wardens().map(w=>w.hp)));
 const killAll=()=>E(()=>{for(let n=0;n<60;n++){const w=GAME.wardens().filter(w=>!w.dead).concat(GAME.props().filter(w=>!w.dead))[0]; if(!w)break; const h=GAME.hero(), q=w.a.root.position; h.root.position.set(q.x,0,q.z+1.3); w.hp=1; GAME.step(2); GAME.heavy(); GAME.step(48); } GAME.step(120)});
 const go=(x,z,yaw=0,pitch=.2,d=5)=>E(([x,z,yaw,pitch,d])=>{GAME.hero().root.position.set(x,0,z);GAME.cam(yaw,pitch,d);GAME.step(45)},[x,z,yaw,pitch,d]);
 await killAll(); log('story1',await E(()=>GAME.story())); await go(0,-11,0,.16,6.5); await S('b1'); await go(.0,-17,0,.14,5); await S('b2');
 await go(0,-25); await S('b3'); await go(0,-31.5,0,.3,6); log('story2',await E(()=>GAME.story())); await S('b4');
 await go(0,-34,.9,.45,7); await S('b5');
 await killAll(); log('story3',await E(()=>GAME.story())); await go(0,-42,0,.18,5.5); await S('b6');
 await go(0,-50); await S('b7'); await go(0,-58,0,.25,6.5); log('story4',await E(()=>GAME.story())); await S('b8'); log('info',await E(()=>GAME.info()));
 await go(0,-63,.8,.3,6); await S('b9');
 await killAll(); await killAll(); log('story5',await E(()=>GAME.story())); await go(0,-70,0,.18,5.5); await S('c1'); await go(0,-78); await S('c2');
}
