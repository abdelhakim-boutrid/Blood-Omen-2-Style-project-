export default async p=>{ const S=async n=>p.screenshot({path:`../renders/${n}.png`});
 await p.evaluate(()=>{GAME.start(); const h=GAME.hero(), w=GAME.wardens()[0]; h.root.position.set(0,0,2); w.a.root.position.set(0,0,.5); for(const o of GAME.wardens().slice(1))o.a.root.position.set(10,0,8); GAME.cam(.9,.12,4); GAME.step(5)});
 await p.evaluate(()=>{GAME.attack(); GAME.step(11)}); await S('g1');
 await p.evaluate(()=>{const w=GAME.wardens()[0];w.hp=1;GAME.attack();GAME.step(2);GAME.attack();GAME.step(16);GAME.attack();GAME.step(34)}); await S('g2');
 await p.evaluate(()=>{GAME.step(30);const h=GAME.hero(), w=GAME.wardens()[1]; h.root.position.set(2,0,3); w.a.root.position.set(2,0,1.7); w.hp=1; w.state='broken';w.t=0; w.a.play('cower'); GAME.step(20); GAME.feed(); GAME.step(60)}); await S('g3');
 await p.evaluate(()=>{GAME.step(25)}); await S('g4');
 await p.evaluate(()=>{GAME.step(60);GAME.cam(.3,.45,5.5);GAME.step(40)}); await S('g5');
 await p.evaluate(()=>{GAME.setViewer(true);GAME.cam(.0,.02,3.6);GAME.step(40)}); await S('g6');
 await p.evaluate(()=>{GAME.cam(0,0,1.2);GAME.step(20)}); await S('g7'); }
