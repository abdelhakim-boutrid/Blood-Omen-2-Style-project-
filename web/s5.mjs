export default async p=>{ const S=async n=>p.screenshot({path:`../renders/${n}.png`});
 p.on('pageerror',e=>console.log('PAGEERROR',e.message));
 await p.evaluate(()=>{GAME.start(); const h=GAME.hero(); h.root.position.set(0,0,2); GAME.wardens()[0].a.root.position.set(0,0,.5); for(const o of GAME.wardens().slice(1))o.a.root.position.set(10,0,8); GAME.cam(1.5,.12,3.6); GAME.step(20); GAME.attack(); GAME.step(11)}); await S('h1');
 await p.evaluate(()=>{GAME.step(6)}); await S('h2');
 await p.evaluate(()=>{const w=GAME.wardens()[0];w.hp=1;GAME.attack();GAME.step(2);GAME.attack();GAME.step(20);GAME.attack();GAME.step(30)}); await S('h3');
 await p.evaluate(()=>{GAME.step(14)}); await S('h4');
 await p.evaluate(()=>{GAME.step(60);GAME.setViewer(true);GAME.cam(-.55,.05,1.3);GAME.step(40)}); await S('h5'); }
