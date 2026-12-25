export default async p=>{ const S=async n=>p.screenshot({path:`../renders/${n}.png`});
 p.on('pageerror',e=>console.log('PAGEERROR',e.message));
 await p.evaluate(()=>{GAME.start(); const h=GAME.hero(); h.root.position.set(0,0,2); GAME.wardens()[0].a.root.position.set(0,0,.5); for(const o of GAME.wardens().slice(1))o.a.root.position.set(10,0,8); GAME.cam(.35,.2,5.5); GAME.step(30)}); await S('w1');
 console.log('info',JSON.stringify(await p.evaluate(()=>GAME.info())));
 await p.evaluate(()=>{GAME.cam(1.5,.12,3.8); GAME.step(20); GAME.attack(); GAME.step(12)}); await S('w2');
 await p.evaluate(()=>{const w=GAME.wardens()[0];w.hp=1;GAME.attack();GAME.step(2);GAME.attack();GAME.step(20);GAME.attack();GAME.step(19)}); await S('w3');
 await p.evaluate(()=>{GAME.step(40);GAME.cam(2.4,.35,7.5);GAME.step(30)}); await S('w4');
 await p.evaluate(()=>{GAME.cam(3.14,.1,6);GAME.step(40)}); await S('w5'); }
