export default async p=>{ await p.waitForTimeout(1500); await p.screenshot({path:'../renders/g0.png'});
 await p.evaluate(()=>{GAME.start();GAME.cam(0,.14,4.2);GAME.step(20)}); await p.screenshot({path:'../renders/g1.png'});
 await p.evaluate(()=>{GAME.cam(Math.PI-.5,.08,3.6);GAME.step(30)}); await p.screenshot({path:'../renders/g2.png'}); }
