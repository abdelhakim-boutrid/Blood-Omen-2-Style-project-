export default async p=>{ const S=async n=>p.screenshot({path:`../renders/${n}.png`});
 await p.evaluate(()=>{GAME.start(); const h=GAME.hero(), w=GAME.wardens()[0]; h.root.position.set(0,0,2); w.a.root.position.set(0,0,.6); w.hp=1; for(const o of GAME.wardens().slice(1))o.a.root.position.set(10,0,8); GAME.cam(1.45,.14,3.6); GAME.step(3); GAME.attack();GAME.step(2);w.hp=9;GAME.attack();GAME.step(24);GAME.attack();GAME.step(20);w.hp=1;GAME.step(3)});
 await S('g1'); await p.evaluate(()=>{GAME.step(8)}); await S('g2'); await p.evaluate(()=>{GAME.step(60)}); await S('g3');
 await p.evaluate(()=>{GAME.step(30);const h=GAME.hero();h.root.position.set(-3,0,3);GAME.cam(1.57,.1,4);GAME.key('KeyD',true);GAME.step(40)}); await S('g4'); }
