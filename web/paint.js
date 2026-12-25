// Textures brushed in code: stained glass, banners, the court's floor, wood, bronze, stains.
const TAU=Math.PI*2;
let seed=99; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647, rr=(a,b)=>a+rnd()*(b-a);
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')];};
const path=(g,pts)=>{g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();};
const speckle=(g,w,h,n,a,s=4)=>{for(let i=0;i<n;i++){g.fillStyle=`rgba(${rnd()<.55?0:255},${rnd()<.55?0:235},${rnd()<.55?0:220},${rnd()*a})`;g.fillRect(rnd()*w,rnd()*h,rr(1,s),rr(1,s));}};
// the bell mark split by a nail
export function bellMark(g,x,y,s,fill,cut){
  g.save();g.translate(x,y);g.scale(s,s);g.fillStyle=fill;
  g.beginPath();g.moveTo(0,-78);g.bezierCurveTo(-46,-78,-40,30,-78,66);g.lineTo(78,66);g.bezierCurveTo(40,30,46,-78,0,-78);g.fill();
  g.fillRect(-88,62,176,14);g.beginPath();g.arc(0,92,17,0,TAU);g.fill();g.fillRect(-16,-96,32,18);
  g.fillStyle=cut; path(g,[[-9,-112],[9,-112],[4,96],[0,128],[-4,96]]);g.fill(); g.fillRect(-28,-118,56,13);
  g.restore(); }

export function paintGlass(){
  const [c,g]=canvas(1024,1024); g.fillStyle='#050307'; g.fillRect(0,0,1024,1024);
  const lead='#0a070a';
  const pane=(pts,col,glow=0)=>{path(g,pts);g.fillStyle=col;g.fill();g.save();g.clip();
    const x=pts.reduce((a,p)=>a+p[0],0)/pts.length,y=pts.reduce((a,p)=>a+p[1],0)/pts.length;
    const gr=g.createRadialGradient(x+rr(-9,9),y+rr(-9,9),1,x,y,46);gr.addColorStop(0,`rgba(255,235,200,${.12+glow+rnd()*.16})`);gr.addColorStop(1,'rgba(0,0,0,.34)');g.fillStyle=gr;g.fillRect(x-70,y-70,140,140);g.restore();
    path(g,pts);g.strokeStyle=lead;g.lineWidth=4;g.stroke();};
  const pick=l=>l[rnd()*l.length|0];
  // a figure built of many leaded pieces inside an outline
  const pieces=(outline,cols,step=26)=>{g.save();path(g,outline);g.clip();const xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
    const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);const nx=Math.ceil((x1-x0)/step)+1,ny=Math.ceil((y1-y0)/(step*1.5))+1;
    const P=[];for(let j=0;j<=ny;j++){P[j]=[];for(let i=0;i<=nx;i++)P[j][i]=[x0+i*step+rr(-7,7),y0+j*step*1.5+rr(-10,10)];}
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)pane([P[j][i],P[j][i+1],P[j+1][i+1],P[j+1][i]],pick(cols));
    g.restore();path(g,outline);g.strokeStyle=lead;g.lineWidth=8;g.stroke();};
  const circle=(x,y,r,n=20)=>Array.from({length:n},(_,i)=>[x+Math.cos(i/n*TAU)*r,y+Math.sin(i/n*TAU)*r]);
  const designs=[
    {bg:['#14225e','#1d3280','#101a48','#27428e'],border:['#8a1c16','#b07a1c','#5e1210']},
    {bg:['#7a3608','#a85a10','#5a2204','#8c4c14'],border:['#1d3070','#2a5a3c','#101a40']},
    {bg:['#5a0c14','#7e1620','#3a060e','#621032'],border:['#b0841e','#8a6414','#1d2c62']},
    {bg:['#0c3a38','#14544c','#08282c','#1c4a62'],border:['#7a1a20','#a8741c','#3a1048']}];
  designs.forEach((d,k)=>{ g.save();g.translate(k*256,0);g.beginPath();g.rect(0,0,256,640);g.clip();
    // diamond quarries behind, jewelled border
    for(let j=-1;j<19;j++)for(let i=-1;i<6;i++){const x=i*50+(j%2?25:0),y=j*38;pane([[x,y-38],[x+25,y],[x,y+38],[x-25,y]],pick(d.bg));}
    for(let j=0;j<20;j++)for(const x of[0,230])pane([[x,j*32],[x+26,j*32],[x+26,j*32+32],[x,j*32+32]],pick(d.border));
    for(let i=0;i<8;i++)pane([[26+i*25.5,614],[26+(i+1)*25.5,614],[26+(i+1)*25.5,640],[26+i*25.5,640]],pick(d.border));
    // head of the lancet: a medallion with the mark
    pieces(circle(128,120,62),['#c89428','#e0b040','#a87418'],24); bellMark(g,128,118,.42,'#2a0a08','#e8d8a0');
    if(k===0){ // the Mother inside her bell
      pieces([[128,208],[176,240],[196,400],[226,486],[30,486],[60,400],[80,240]],['#8a621c','#a87c24','#6e4a12'],28);
      pieces(circle(128,270,34),['#d8d0c0','#c8b8a8'],20); pieces([[128,296],[158,322],[170,470],[86,470],[98,322]],['#d8dce8','#aab4d0','#e8e4da'],22);
      pieces([[94,262],[80,330],[96,348],[108,286]],['#1a0c14','#2a1018'],16); pieces([[162,262],[176,330],[160,348],[148,286]],['#1a0c14','#2a1018'],16);
      pieces(circle(128,356,13),['#c81414','#e02818'],12);
    } else if(k===1){ // the headsman with Mercy
      pieces([[128,218],[164,250],[196,300],[180,520],[76,520],[60,300],[92,250]],['#1c1418','#2c1c22','#3a0c10'],26);
      pieces(circle(128,252,30),['#8a8a92','#a4a0a4'],18); pieces([[118,236],[124,252],[110,250]],['#e8a020'],10);
      pieces([[112,300],[144,300],[140,560],[116,560]],['#b8c4d8','#8c9ab8','#d0d8e8'],18); pieces([[82,336],[174,336],[174,356],[82,356]],['#b08428','#c89c34'],18); pieces(circle(128,318,18),['#c8a890','#b89880'],13);
    } else if(k===2){ // the cup of the Tithe
      pieces([[58,250],[198,250],[182,330],[144,358],[140,430],[178,462],[78,462],[116,430],[112,358],[74,330]],['#c89428','#e0b448','#a87418'],24);
      pieces([[68,250],[188,250],[176,286],[80,286]],['#c01410','#a00c0c','#e02a1c'],20);
      for(let i=0;i<5;i++)pieces(circle(80+i*24,200+Math.abs(i-2)*10,11),['#c81a14','#e83828'],11);
    } else { // the child with the nail
      pieces([[128,268],[160,300],[176,500],[80,500],[96,300]],['#2c5a3a','#3c7048','#1c4230'],22); pieces(circle(128,268,27),['#d8b498','#c8a088'],16);
      pieces([[100,252],[128,232],[158,250],[154,292],[142,262],[114,262],[102,292]],['#5a3414','#6e4018'],15);
      pieces([[164,240],[174,240],[172,368],[169,386],[166,368]],['#c8d0dc','#9aa4b8'],14); pieces([[154,236],[184,236],[184,248],[154,248]],['#c8d0dc'],14); pieces(circle(168,340,12),['#d8b498'],10);
    }
    pieces([[34,540],[222,540],[222,602],[34,602]],['#b8a47c','#a8946c','#c8b48c'],30);
    g.fillStyle='#1a0e08';g.font='600 27px Cinzel,serif';g.textAlign='center';g.fillText(['YSOLDE','MISERICORDIA','DECIMA','SURDA'][k],128,580,176);
    g.restore(); });
  // rose window: the bell at the heart, twelve petals of the faithful
  { g.save(); g.translate(0,640); const cx=192,cy=192,R=190; g.beginPath();g.arc(cx,cy,R,0,TAU);g.clip();
    const ring=(r0,r1,n,cols,off=0)=>{for(let i=0;i<n;i++){const a=i/n*TAU+off,b=(i+1)/n*TAU+off,m=(a+b)/2;const P=(r,t)=>[cx+Math.cos(t)*r,cy+Math.sin(t)*r];pane([P(r0,a),P(r1,a),P(r1,m),P(r1,b),P(r0,b),P(r0,m)],pick(cols));}};
    ring(164,190,48,['#14225e','#27428e','#101a48']); ring(132,164,24,['#7e1620','#a8201c','#5a0c14'],.06); ring(96,132,24,['#c89428','#a86818','#1d3280']);
    ring(72,96,12,['#14544c','#27428e','#5a1048']); ring(50,72,12,['#8a1c16','#b83020'],TAU/24); ring(20,50,8,['#c89428','#e0b448']);
    for(let i=0;i<12;i++){const a=(i+.5)/12*TAU,x=cx+Math.cos(a)*163,y=cy+Math.sin(a)*163;pieces(circle(x,y,20,12),['#d8a830','#b87818','#8a1c16'],14);}
    pieces(circle(cx,cy,48),['#d8b048','#b88a28'],20); bellMark(g,cx,cy-4,.34,'#3a0608','#f0e0b0'); g.restore(); }
  // centuries of soot, broken and patched panes
  for(let i=0;i<240;i++){const x=rnd()*1024,y=rnd()*1024,r=rr(10,70);const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,`rgba(8,6,8,${rr(.1,.42)})`);gr.addColorStop(1,'rgba(8,6,8,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);}
  speckle(g,1024,1024,14000,.22,3);
  return c; }

export function paintBanner(){
  const [c,g]=canvas(256,768);
  path(g,[[0,0],[256,0],[256,752],[222,700],[196,736],[158,676],[128,710],[96,668],[66,744],[40,696],[0,768]]);
  const gr=g.createLinearGradient(0,0,0,768);gr.addColorStop(0,'#5a0e12');gr.addColorStop(.6,'#420a0e');gr.addColorStop(1,'#220608');g.fillStyle=gr;g.fill();g.save();g.clip();
  for(let x=0;x<256;x+=3){g.fillStyle=`rgba(${rnd()<.5?0:140},10,10,${rnd()*.16})`;g.fillRect(x,0,2,768);}
  for(let i=0;i<700;i++){g.fillStyle=`rgba(0,0,0,${rnd()*.14})`;g.fillRect(rnd()*256,rnd()*768,rr(2,7),rr(8,80));}
  for(const x of[34,100,170,226]){const s=g.createLinearGradient(x-26,0,x+26,0);s.addColorStop(0,'rgba(0,0,0,0)');s.addColorStop(.5,x%2?'rgba(255,190,150,.09)':'rgba(0,0,0,.34)');s.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=s;g.fillRect(x-26,0,52,768);}
  g.strokeStyle='#a8843c';g.lineWidth=9;g.strokeRect(17,17,222,640);g.lineWidth=2;g.strokeRect(31,31,194,612);
  for(let y=44;y<640;y+=28)for(const x of[24,232]){g.fillStyle='#c8a050';path(g,[[x,y-7],[x+6,y],[x,y+7],[x-6,y]]);g.fill();}
  bellMark(g,128,290,1.02,'#b08c42','#1a0404');
  g.fillStyle='#b08c42';g.textAlign='center';g.font='600 27px Cinzel,serif';g.fillText('MATER',128,505);g.fillText('AVDIT',128,542);
  g.restore(); speckle(g,256,768,2600,.14,3);
  g.globalCompositeOperation='destination-out';for(let i=0;i<9;i++){g.beginPath();const x=rnd()*256,y=rr(380,700);g.ellipse(x,y,rr(2,8),rr(5,22),rnd(),0,TAU);g.fill();}
  return c; }

export function paintStain(){
  const [c,g]=canvas(128,256);
  for(let i=0;i<26;i++){const x=64+rr(-44,44)*rnd(),y=rr(4,50),len=rr(20,190)*(1-Math.abs(x-64)/90),w=rr(1.5,5);
    const gr=g.createLinearGradient(0,y,0,y+len);gr.addColorStop(0,'rgba(48,4,4,0)');gr.addColorStop(.25,'rgba(52,4,4,.75)');gr.addColorStop(1,'rgba(70,6,4,.45)');g.strokeStyle=gr;g.lineWidth=w;g.lineCap='round';
    g.beginPath();g.moveTo(x,y);for(let k=1;k<=6;k++)g.lineTo(x+Math.sin(k*1.7+i)*1.6,y+len*k/6);g.stroke();g.fillStyle='rgba(60,4,4,.6)';g.beginPath();g.arc(x+Math.sin(6*1.7+i)*1.6,y+len,w*.7,0,TAU);g.fill();}
  for(let i=0;i<30;i++){const x=64+rr(-40,40),y=rr(10,70),r=rr(3,14);const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(50,3,3,.55)');gr.addColorStop(1,'rgba(50,3,3,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);}
  return c; }

export function paintWood(){
  const [c,g]=canvas(256,256); g.fillStyle='#4a3224';g.fillRect(0,0,256,256);
  for(let i=0;i<420;i++){const x=rnd()*256,w=rr(1,4),l=rr(30,200),y=rnd()*256;g.strokeStyle=rnd()<.6?`rgba(12,6,2,${rr(.15,.6)})`:`rgba(150,110,80,${rr(.05,.25)})`;g.lineWidth=w;
    for(const dy of[0,-256]){g.beginPath();g.moveTo(x,y+dy);g.bezierCurveTo(x+rr(-6,6),y+dy+l*.3,x+rr(-6,6),y+dy+l*.7,x+rr(-3,3),y+dy+l);g.stroke();}}
  for(let i=0;i<7;i++){const x=rnd()*256,y=rnd()*256;g.strokeStyle='rgba(16,8,4,.7)';for(let k=1;k<5;k++){g.lineWidth=1.5;g.beginPath();g.ellipse(x,y,k*2.4,k*6,0,0,TAU);g.stroke();}}
  for(const x of[0,85,170]){g.fillStyle='rgba(0,0,0,.65)';g.fillRect(x,0,3,256);}
  speckle(g,256,256,2500,.2,3); return c; }

export function paintBronze(){
  // lathe UVs: u runs round the bell, v down the profile (v=0 at the crown)
  const [c,g]=canvas(2048,512); g.fillStyle='#8a6530';g.fillRect(0,0,2048,512);
  for(let i=0;i<900;i++){const x=rnd()*2048,y=rnd()*512,r=rr(8,70);const gr=g.createRadialGradient(x,y,0,x,y,r);const col=rnd()<.42?'58,112,92':rnd()<.6?'40,22,8':'190,146,80';gr.addColorStop(0,`rgba(${col},${rr(.12,.45)})`);gr.addColorStop(1,`rgba(${col},0)`);g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);}
  for(let i=0;i<260;i++){const x=rnd()*2048,y=rr(60,420),l=rr(20,190);const gr=g.createLinearGradient(0,y,0,y+l);gr.addColorStop(0,'rgba(62,128,104,.5)');gr.addColorStop(1,'rgba(62,128,104,0)');g.fillStyle=gr;g.fillRect(x,y,rr(2,7),l);}
  const v=t=>512*(1-t); // canvas is flipped onto the lathe
  const band=(t,h,txt,size)=>{const y=v(t);g.fillStyle='rgba(30,16,4,.6)';g.fillRect(0,y-h/2,2048,h);g.fillStyle='#d0a85c';g.fillRect(0,y-h/2,2048,3);g.fillRect(0,y+h/2-3,2048,3);
    g.font=`600 ${size}px Cinzel,serif`;g.textBaseline='middle';g.textAlign='center';for(let k=0;k<4;k++)g.fillText(txt,256+k*512,y+2,490);};
  band(.31,42,'✠ MATER HOLLINI ✠ NEMO ME PVLSAT',27); band(.66,30,'DECIMAM DEBES · DECIMAM DEBES · ',20);
  for(let k=0;k<4;k++)bellMark(g,256+k*512,v(.48),.42,'#d4ae62','#2a1606');
  for(let k=0;k<48;k++){const x=k*2048/48+21;g.strokeStyle='#c09a50';g.lineWidth=4;g.beginPath();g.moveTo(x-18,v(.72));g.quadraticCurveTo(x,v(.83),x+18,v(.72));g.stroke();}
  speckle(g,2048,512,16000,.2,3); return c; }

// ground paint over the cobbles, 44 m square: r = moss, g = old blood, b = standing water
export function paintGroundMask(solids,ARENA){
  const S=1024, [c,g]=canvas(S,S), px=m=>(m/44+.5)*S, k=S/44;
  g.fillStyle='#000';g.fillRect(0,0,S,S); g.globalCompositeOperation='lighter';
  const blot=(x,z,r,col,a,n=14)=>{for(let i=0;i<n;i++){const bx=px(x+rr(-r,r)*.7),by=px(z+rr(-r,r)*.7),br=r*k*rr(.2,.6);const gr=g.createRadialGradient(bx,by,0,bx,by,br);gr.addColorStop(0,`rgba(${col},${a})`);gr.addColorStop(.6,`rgba(${col},${a*.5})`);gr.addColorStop(1,`rgba(${col},0)`);g.fillStyle=gr;g.fillRect(bx-br,by-br,br*2,br*2);}};
  for(let i=0;i<150;i++){const a=rnd()*TAU,r=ARENA+1-rnd()*rnd()*6;blot(Math.sin(a)*r,Math.cos(a)*r,rr(.4,1.5),'255,0,0',rr(.2,.6),9);}
  for(const s of solids)blot(s.x,s.z,s.r*1.8,'255,0,0',.4,12);
  for(let i=0;i<30;i++)blot(rr(-12,12),rr(-12,12),rr(.3,1),'255,0,0',.3,8);
  for(let i=0;i<16;i++){const a=rnd()*TAU,r=rr(3,13);blot(Math.sin(a)*r,Math.cos(a)*r,rr(.4,1.4),'0,255,0',rr(.2,.55),12);}
  for(let i=0;i<34;i++){const a=rnd()*TAU,r=rr(6.5,14);blot(Math.sin(a)*r,Math.cos(a)*r,rr(.5,1.7),'0,0,255',rr(.3,.7),16);}
  return c; }

// the court's centre: ringed flagstones round the mark, with a height map turned into normals
export function paintMedallion(){
  const S=1536, C=S/2, U=S/2/6.4;               // pixels per metre
  const [col,g]=canvas(S,S), [hgt,h]=canvas(S,S);
  h.fillStyle='#000';h.fillRect(0,0,S,S);
  const P=(r,a)=>[C+Math.cos(a)*r*U,C+Math.sin(a)*r*U];
  g.fillStyle='#100c0e';g.beginPath();g.arc(C,C,6.12*U,0,TAU);g.fill();
  const slab=(pts,base,tone)=>{path(g,pts);const v=base.map(b=>Math.round(b*tone));g.fillStyle=`rgb(${v})`;g.fill();
    g.save();g.clip(); const x=pts.reduce((a,p)=>a+p[0],0)/pts.length,y=pts.reduce((a,p)=>a+p[1],0)/pts.length;
    for(let i=0;i<34;i++){const bx=x+rr(-90,90),by=y+rr(-90,90),br=rr(6,46);const gr=g.createRadialGradient(bx,by,0,bx,by,br);const w=rnd()<.62?'0,0,0':rnd()<.5?'190,170,150':'70,80,60';gr.addColorStop(0,`rgba(${w},${rr(.08,.28)})`);gr.addColorStop(1,`rgba(${w},0)`);g.fillStyle=gr;g.fillRect(bx-br,by-br,br*2,br*2);}
    g.lineWidth=7;g.strokeStyle='rgba(0,0,0,.45)';path(g,pts);g.stroke();g.lineWidth=2;g.strokeStyle='rgba(220,205,190,.16)';g.translate(1.5,2);path(g,pts);g.stroke();g.restore();
    h.save();path(h,pts);h.clip();h.fillStyle=`rgb(${[0,1,2].map(()=>Math.round(150*(.9+tone*.12)))})`;h.fill();h.lineWidth=14;h.strokeStyle='rgb(80,80,80)';path(h,pts);h.stroke();h.lineWidth=6;h.strokeStyle='#000';path(h,pts);h.stroke();h.restore(); };
  const ring=(r0,r1,n,base,off=0,gap=.025)=>{for(let i=0;i<n;i++){const a=i/n*TAU+off,b=(i+1)/n*TAU+off,pts=[];
      for(let k=0;k<=6;k++)pts.push(P(r1-gap,a+gap/r1+(b-a-2*gap/r1)*k/6)); for(let k=6;k>=0;k--)pts.push(P(r0+gap,a+gap/r0+(b-a-2*gap/r0)*k/6));
      slab(pts,base,rr(.75,1.22));}};
  ring(.04,1.55,8,[70,62,62],TAU/16); ring(1.55,2.05,16,[46,40,44]); ring(2.05,3.35,16,[78,70,68],TAU/32); ring(3.35,3.75,32,[74,34,32]); ring(3.75,4.95,28,[72,66,68],.07); ring(4.95,5.5,36,[52,46,50]);
  // broken outer course, giving way to cobbles
  for(let i=0;i<46;i++){if(rnd()<.3)continue;const a=i/46*TAU,b=a+TAU/46*rr(.8,.98),r1=rr(5.85,6.3);slab([P(5.52,a),P(r1,a+.008),P(r1*rr(.97,1),b),P(5.52,b)],[62,56,58],rr(.7,1.15));}
  // eight rays toward the piers, the mark, the inscription and brass rings
  for(let i=0;i<8;i++){const a=i/8*TAU+TAU/16;const pts=[P(2.1,a-.085),P(4.9,a),P(2.1,a+.085)];path(g,pts);g.fillStyle='rgba(84,20,20,.62)';g.fill();g.lineWidth=4;g.strokeStyle='#6c5830';g.stroke();path(h,pts);h.lineWidth=7;h.strokeStyle='#202020';h.stroke();}
  for(const r of[1.55,2.05,3.35,3.75,4.95]){g.lineWidth=.05*U;g.strokeStyle='#5c4a28';g.beginPath();g.arc(C,C,r*U,0,TAU);g.stroke();g.lineWidth=2;g.strokeStyle='rgba(230,200,130,.35)';g.beginPath();g.arc(C,C,r*U-4,0,TAU);g.stroke();}
  bellMark(g,C,C-6,1.35,'#80683a','#1c0507'); bellMark(h,C,C-6,1.35,'#505050','#101010');
  const text='· SEPTIMA NOCTE POCVLVM · MATER AVDIT · SVRDI TOLLANTVR · SANGVIS DEBITVS ';
  g.fillStyle='#b09458';h.fillStyle='#303030';
  for(const t of[g,h]){t.font=`600 ${Math.round(.25*U)}px Cinzel,Georgia,serif`;t.textAlign='center';t.textBaseline='middle';
    const n=text.length;for(let i=0;i<n;i++){const a=i/n*TAU-TAU/4;const [x,y]=P(1.8,a);t.save();t.translate(x,y);t.rotate(a+TAU/4);t.fillText(text[i],0,0);t.restore();}}
  // cracks, chips
  for(let i=0;i<60;i++){let a=rnd()*TAU,[x,y]=P(Math.sqrt(rnd())*5.8,rnd()*TAU);const pts=[[x,y]];for(let k=0;k<9;k++){a+=rr(-.7,.7);x+=Math.cos(a)*rr(8,22);y+=Math.sin(a)*rr(8,22);pts.push([x,y]);}
    for(const [t,w,s] of[[g,2,'rgba(6,3,4,.75)'],[h,4,'#101010']]){t.strokeStyle=s;t.lineWidth=w;t.beginPath();pts.forEach((p,k)=>k?t.lineTo(...p):t.moveTo(...p));t.stroke();}}
  // two centuries of the Tithe: dried blood in the joints, moss at the rim
  const blot=(x,y,r,c,a,n)=>{for(let i=0;i<n;i++){const bx=x+rr(-r,r),by=y+rr(-r,r),br=rr(r*.12,r*.55);g.fillStyle=`rgba(${c},${rr(a*.4,a)})`;g.beginPath();for(let t=0;t<TAU;t+=.5){const q=br*rr(.55,1.2);g.lineTo(bx+Math.cos(t)*q,by+Math.sin(t)*q);}g.fill();}};
  for(let i=0;i<9;i++){const [x,y]=P(rr(.4,5),rnd()*TAU);blot(x,y,rr(20,80),'52,4,3',.34,16);}
  for(let i=0;i<70;i++){const [x,y]=P(rr(4.9,6.2),rnd()*TAU);blot(x,y,rr(8,34),'52,70,30',.36,12);}
  speckle(g,S,S,42000,.2,3);
  // height -> normals
  const src=h.getImageData(0,0,S,S).data, [nrm,n]=canvas(S,S), out=n.createImageData(S,S), d=out.data;
  const H=(x,y)=>src[((y*S)+x)*4]/255;
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const x0=x?x-1:x,x1=x<S-1?x+1:x,y0=y?y-1:y,y1=y<S-1?y+1:y;
    const gr=(src[((y*S)+x)*4]>0)?1:0; const dx=(H(x1,y)-H(x0,y))*2.2, dy=(H(x,y0)-H(x,y1))*2.2, l=Math.hypot(dx,dy,1), o=(y*S+x)*4, j=gr*(rnd()-.5)*.12;
    d[o]=((-dx/l+j)*.5+.5)*255; d[o+1]=((-dy/l+j)*.5+.5)*255; d[o+2]=(1/l*.5+.5)*255; d[o+3]=255; }
  n.putImageData(out,0,0);
  return {color:col,normal:nrm}; }
