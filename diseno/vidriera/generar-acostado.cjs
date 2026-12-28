const fs=require('fs'),QR=require('qrcode'),{chromium}=require('playwright'),jsQR=require('jsqr'),{PNG}=require('pngjs'),cp=require('child_process');
const out='/home/user/claujuli-peluqueria/diseno/vidriera/acostado';fs.mkdirSync(out,{recursive:true});
const font=(p,n,w)=>`@font-face{font-family:'${n}';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync('node_modules/@fontsource/'+p).toString('base64')})}`;
const css=font('great-vibes/files/great-vibes-latin-400-normal.woff2','GV',400)+[500,700].map(w=>font(`montserrat/files/montserrat-latin-${w}-normal.woff2`,'M',w)).join('');
const T=(y,t,size,fill,w=700,f='M',x=365,e='')=>`<text x="${x}" y="${y}" font-family="${f}" font-weight="${w}" font-size="${size}" fill="${fill}" text-anchor="middle" ${e}>${t}</text>`;
(async()=>{const qr=await QR.toString('https://qr.agenciasunsky.store/#/reservar',{type:'svg',errorCorrectionLevel:'Q',margin:0,color:{dark:'#0f2a3d',light:'#ffffff'}});
const V={'1-azul':['#1d5f93','#ffffff','#bfe3f5'],'2-celeste':['#cfeaf7','#0f2a3d','#1d5f93'],'3-noche':['#0f2a3d','#ffffff','#7cc8ec']};
const b=await chromium.launch(),p=await b.newPage({viewport:{width:1890,height:945},deviceScaleFactor:1});
for(const [v,[bg,tx,ac]] of Object.entries(V)){
 const svg=`<rect width="500" height="250" fill="${bg}"/><rect x="15" y="15" width="220" height="220" rx="14" fill="#fff"/><g transform="translate(35 35)">${qr.replace('<svg','<svg width="180" height="180"')}</g>`+
 T(75,'Reservá',50,tx)+T(125,'tu turno',50,tx)+T(158,'Escaneá el código',21,ac,500)+`<path d="M285 174H445" stroke="${ac}" stroke-width="3"/>`+T(214,'PELUQUERÍA',30,tx,700,'M',366,'letter-spacing="2"');
 await p.setContent(`<meta charset=utf-8><style>${css}@page{size:500mm 250mm;margin:0}body{margin:0;-webkit-print-color-adjust:exact}svg{display:block;width:500mm;height:250mm}</style><svg viewBox="0 0 500 250">${svg}</svg>`);
 await p.evaluate(()=>document.fonts.ready);
 const f=`${out}/${v}-50x25cm`;await p.pdf({path:f+'.pdf',width:'500mm',height:'250mm',printBackground:true});cp.execFileSync('pdftocairo',['-svg',f+'.pdf',f+'.svg']);
 const s=await p.screenshot();fs.writeFileSync(v+'.png',s);const m=PNG.sync.read(s);console.log(v,jsQR(new Uint8ClampedArray(m.data),m.width,m.height)?.data)}
await b.close()})();
