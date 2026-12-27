const fs=require('fs'),QR=require('qrcode'),{chromium}=require('playwright'),jsQR=require('jsqr'),{PNG}=require('pngjs'),cp=require('child_process');
const URL_QR='https://qr.agenciasunsky.store/#/reservar',out='/home/user/claujuli-peluqueria/diseno/vidriera/estilos';fs.mkdirSync(out,{recursive:true});
const font=(p,n,w)=>`@font-face{font-family:'${n}';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync('node_modules/@fontsource/'+p).toString('base64')})}`;
const css=font('great-vibes/files/great-vibes-latin-400-normal.woff2','GV',400)+[500,600,700].map(w=>font(`montserrat/files/montserrat-latin-${w}-normal.woff2`,'M',w)).join('')+[500,600].map(w=>font(`cormorant-garamond/files/cormorant-garamond-latin-${w}-normal.woff2`,'C',w)).join('');
const N='#0f2a3d',A='#1d5f93',C='#1f7db0',S='#bfe3f5',E='#eaf5fb',W='#fff';
const T=(x,y,t,size,fill,f='M',w=600,extra='',anchor='middle')=>`<text x="${x}" y="${y}" font-family="${f}" font-weight="${w}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" ${extra}>${t}</text>`;
const bg=c=>`<rect width="750" height="1500" fill="${c}"/>`;
const serv=(y,fill,f='M',s=42,step=68)=>['Corte','Color &amp; Balayage','Alisado · Keratina','Depilación con cera'].map((t,i)=>T(375,y+i*step,t,s,fill,f,500)).join('');
(async()=>{
const qr=await QR.toString(URL_QR,{type:'svg',errorCorrectionLevel:'Q',margin:0,color:{dark:N,light:W}});
const Q=(x,y,s,rx=30)=>{const m=s*.12;return`<rect x="${x-m}" y="${y-m}" width="${s+2*m}" height="${s+2*m}" rx="${rx}" fill="${W}"/><g transform="translate(${x} ${y})">${qr.replace('<svg',`<svg width="${s}" height="${s}"`)}</g>`};
const waves=(y)=>[[C,0],[A,90],[N,190]].map(([c,d])=>`<path fill="${c}" d="M0 ${y+d}C130 ${y+d-80} 260 ${y+d-60} 375 ${y+d}S620 ${y+d+80} 750 ${y+d-20}V1500H0Z"/>`).join('');
const strands=(dx,dy,sx=1)=>Array.from({length:9},(_,i)=>`<path fill="none" stroke="${i%3?S:'#7cc8ec'}" stroke-width="${i%3?4:7}" stroke-linecap="round" d="M${-20+i*4} ${dy+i*26}C${180+i*10} ${dy-110+i*30} ${330-i*6} ${dy+190+i*14} ${520+i*4} ${dy+80+i*24}S${700} ${dy-20+i*30} 790 ${dy+40+i*26}"/>`).join('');
const D={
'e-olas':[bg(E)+T(375,170,'PELUQUERÍA',46,A,'M',600,'letter-spacing="14"')+T(375,390,'Clau',230,N,'GV',400)+T(375,520,'&amp;',110,C,'GV',400)+T(375,680,'Juli',230,N,'GV',400)+T(375,845,'Estilismo &amp; Belleza',44,A)+waves(930)+serv(1195,W,'M',40,70),
 bg(E)+T(375,210,'Reservá',120,N,'M',700)+T(375,335,'tu turno',120,N,'M',700)+Q(155,470,440)+T(375,1055,'Escaneá y elegí',48,A)+T(375,1115,'tu horario',48,A)+waves(1170)+T(375,1420,'11 6171 8772',48,W)],
'f-monograma':[bg(N)+`<circle cx="375" cy="470" r="300" fill="none" stroke="${S}" stroke-width="6"/><circle cx="375" cy="470" r="272" fill="none" stroke="${S}" stroke-width="3"/>`+T(375,535,'C&amp;J',185,W,'GV',400)+T(375,930,'Clau &amp; Juli',130,W,'GV',400)+T(375,1030,'PELUQUERÍA',48,S,'C',600,'letter-spacing="20"')+`<path d="M235 1085H515" stroke="${S}" stroke-width="4"/>`+serv(1175,W,'C',52,72),
 bg(N)+`<circle cx="375" cy="650" r="345" fill="${W}"/>`+T(375,170,'Reservá tu turno',115,W,'GV',400)+T(375,250,'ONLINE',42,S,'C',600,'letter-spacing="22"')+Q(185,460,380,0)+T(375,1110,'Escaneá con tu celular',48,W,'C')+T(375,1270,'Con y sin turno',90,S,'GV',400)+T(375,1400,'WhatsApp 11 6171 8772',44,W,'C')],
'g-moderno':[bg(A)+`<rect y="1000" width="750" height="500" fill="${S}"/>`+T(70,150,'PELUQUERÍA',48,S,'M',600,'letter-spacing="10"','start')+T(60,420,'CLAU',220,W,'M',700,'','start')+T(60,640,'&amp; JULI',190,W,'M',700,'','start')+`<rect x="70" y="710" width="180" height="14" fill="${S}"/>`+T(70,820,'Tu pelo,',74,W,'M',500,'','start')+T(70,910,'tu estilo.',74,W,'M',500,'','start')+['CORTE','COLOR','ALISADO','DEPILACIÓN'].map((t,i)=>T(70,1110+i*105,t,62,N,'M',700,'','start')).join(''),
 bg(S)+`<rect width="750" height="470" fill="${A}"/>`+T(70,210,'RESERVÁ',122,W,'M',700,'','start')+T(70,370,'TU TURNO',112,W,'M',700,'','start')+Q(130,610,490,24)+T(375,1260,'Escaneá el código',54,N,'M',700)+T(375,1340,'Con y sin turno',42,A)+T(375,1420,'11 6171 8772',48,A,'M',700)],
'h-cabello':[bg(A)+strands(0,90)+T(375,650,'Clau &amp; Juli',150,W,'GV',400)+T(375,750,'PELUQUERÍA',46,S,'C',600,'letter-spacing="22"')+serv(870,W,'C',54,76)+strands(0,1220),
 bg(A)+strands(0,70)+T(375,520,'Reservá tu turno',105,W,'GV',400)+Q(160,640,430)+T(375,1190,'Escaneá con tu celular',50,W,'C')+strands(0,1250)+`<rect x="185" y="1405" width="380" height="70" rx="35" fill="${N}"/>`+T(375,1453,'11 6171 8772',42,W)]};
const b=await chromium.launch(),p=await b.newPage({viewport:{width:2835,height:5669},deviceScaleFactor:.3});
for(const [v,ps] of Object.entries(D))for(let i=0;i<2;i++){
 await p.setContent(`<meta charset=utf-8><style>${css}@page{size:750mm 1500mm;margin:0}body{margin:0;-webkit-print-color-adjust:exact}svg{display:block}</style><svg width="2835" height="5669" style="width:750mm;height:1500mm" viewBox="0 0 750 1500">${ps[i]}</svg>`);
 await p.evaluate(()=>document.fonts.ready);
 const f=`${out}/${v}-${i?'2-qr':'1-marca'}-75x150cm`;
 await p.pdf({path:f+'.pdf',width:'750mm',height:'1500mm',printBackground:true});cp.execFileSync('pdftocairo',['-svg',f+'.pdf',f+'.svg']);
 const shot=await p.screenshot();fs.writeFileSync(`${v}-${i}.png`,shot);
 if(i){const m=PNG.sync.read(shot);console.log(v,jsQR(new Uint8ClampedArray(m.data),m.width,m.height)?.data)}}
await b.close()})();
