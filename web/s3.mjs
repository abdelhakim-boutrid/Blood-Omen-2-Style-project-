export default async p=>{ const S=async n=>p.screenshot({path:`../renders/${n}.png`});
 await p.evaluate(()=>{GAME.start(); const h=GAME.hero(), w=GAME.wardens()[0]; h.root.position.set(0,0,2); w.a.root.position.set(0,0,.5); w.hp=1; for(const o of GAME.wardens().slice(1))o.a.root.position.set(10,0,8); GAME.cam(.9,.22,4.2); GAME.step(3)});
 await p.evaluate(()=>{GAME.attack();GAME.step(2);GAME.attack();GAME.step(14);GAME.attack();GAME.step(2);const x=GAME.wardens()[0];}); 
 await p.evaluate(()=>{const x=GAME.wardens()[1];x.a.root.position.set(0,0,0.2);GAME.step(34)}); await S('g1');
 await p.evaluate(()=>{GAME.step(8)}); await S('g2');
 await p.evaluate(()=>{GAME.step(70)}); await S('g3');
 await p.evaluate(()=>{GAME.step(30);const h=GAME.hero(), w=GAME.wardens()[2]; h.root.position.set(3,0,3); w.a.root.position.set(3,0,1.7); w.hp=1; w.state='broken';w.t=0; GAME.step(20); GAME.feed(); GAME.step(64)}); await S('g4'); }
