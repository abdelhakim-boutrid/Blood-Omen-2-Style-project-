import {chromium} from 'playwright-core';
const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage({viewport:{width:960,height:540}}); const errs=[];
p.on('console',m=>{if(['error','warning'].includes(m.type()))errs.push(m.text().slice(0,200))}); p.on('pageerror',e=>errs.push('PAGE '+e.message));
await p.goto(new URL('../dist/Marrowbell.html',import.meta.url).href); await p.waitForFunction('window.GAME',null,{timeout:120000});
const script=(await import(process.argv[2])).default; await script(p); console.log(errs.slice(0,8).join('\n')); await b.close();
