const fs=require('fs'),QR=require('qrcode'),{chromium}=require('playwright'),jsQR=require('jsqr'),{PNG}=require('pngjs');
const URL_QR='https://qr.agenciasunsky.store/#/reservar';
const out='/home/user/claujuli-peluqueria/diseno/vidriera';
const font=(p,n,w)=>`@font-face{font-family:'${n}';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync('node_modules/@fontsource/'+p).toString('base64')})}`;
(async()=>{
const qr=await QR.toString(URL_QR,{type:'svg',errorCorrectionLevel:'Q',margin:0,color:{dark:'#0f2a3d',light:'#ffffff'}});
const css=`<meta charset=utf-8><style>${font('great-vibes/files/great-vibes-latin-400-normal.woff2','GV',400)}${[500,600,700].map(w=>font(`montserrat/files/montserrat-latin-${w}-normal.woff2`,'M',w)).join('')}
@page{size:750mm 1500mm;margin:0}*{margin:0;padding:0;box-sizing:border-box}
body{width:750mm;height:1500mm;overflow:hidden;color:#fff;font-family:M;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;-webkit-print-color-adjust:exact}
</style>`;
const F=[500,600].map(w=>font(`cormorant-garamond/files/cormorant-garamond-latin-${w}-normal.woff2`,'C',w)).join('');
const T=(y,t,size,o='')=>`<text x="375" y="${y}" font-size="${size}" text-anchor="middle" ${o}>${t}</text>`;
const sp=(y,t,size,ls,o='')=>`<text x="${375+ls/2}" y="${y}" font-size="${size}" letter-spacing="${ls}" text-anchor="middle" ${o}>${t}</text>`;
const arch=`<g fill="none" stroke="#fff"><path stroke-width="7" d="M45 1455V375A330 330 0 0 1 705 375V1455Z"/><path stroke-width="3.5" d="M67 1433V375A308 308 0 0 1 683 375V1433Z"/></g>`;
const orn=y=>`<g stroke="#fff" stroke-width="4" fill="none"><path d="M210 ${y}H345M405 ${y}H540"/></g><path fill="#fff" d="M375 ${y-18}L389 ${y}L375 ${y+18}L361 ${y}Z"/>`;
const scissors=`<g transform="translate(375 225)" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"><circle cx="-42" cy="62" r="27"/><circle cx="42" cy="62" r="27"/><path d="M-26 40L46 -82M26 40L-46 -82"/><circle r="5"/></g>`;
const wrap=inner=>`<svg style="display:block;width:750mm;height:1500mm" viewBox="0 0 750 1500" fill="#fff" font-family="C" font-weight="600">${arch}${inner}</svg><style>${F}</style>`;
const serv=['Corte','Color &amp; Balayage','Alisado · Keratina','Depilación con cera'].map((t,i)=>T(1055+i*76,t,58)).join('');
const panels={
'elegante-1-marca':wrap(scissors+sp(430,'PELUQUERÍA',48,18)+
 `<g font-family="GV" font-weight="400">${T(622,'Clau',210)}${T(722,'&amp;',95)}</g><g font-family="GV" font-weight="400">${T(866,'Juli',210)}</g>`+
 orn(965)+serv+orn(1335)+sp(1395,'CON Y SIN TURNO',34,9)),
'elegante-2-qr':wrap(sp(235,'TU MOMENTO',38,14)+
 `<g font-family="GV" font-weight="400">${T(390,'Reservá',175)}</g>`+sp(480,'TU TURNO',68,22)+orn(530)+
 `<path d="M105 1200V770A270 190 0 0 1 645 770V1200Z"/><g transform="translate(155 715)">${qr.replace('<svg','<svg width="440" height="440"')}</g>`+
 T(1260,'Escaneá con la cámara',56)+T(1318,'de tu celular',56)+orn(1352)+sp(1412,'11 6171 8772',48,6))};
const V={'a-azul-mar':['#1d5f93','#ffffff','#bfe3f5'],'b-celeste':['#cfeaf7','#0f2a3d','#1d5f93'],
'c-azul-noche':['#0f2a3d','#ffffff','#7cc8ec'],'d-transparente-celeste':[null,'#bfe3f5','#7cc8ec']};
const b=await chromium.launch(),p=await b.newPage({viewport:{width:2835,height:5669},deviceScaleFactor:.3});
for(const [v,[bg,tx,ac]] of Object.entries(V)){for(const [n,h] of Object.entries(panels)){
 const html=css+h.replaceAll('stroke="#fff"',`stroke="${ac}"`).replace(/<path fill="#fff"/g,`<path fill="${ac}"`).replace('fill="#fff" font-family',`fill="${tx}" font-family`).replace('<path d="M105','<path fill="#fff" d="M105')+(bg?`<style>body{background:${bg}}</style>`:'');
 await p.setContent(html);await p.evaluate(()=>document.fonts.ready);
 const f=`${out}/colores/${v}-${n.slice(9)}-75x150cm`;
 await p.pdf({path:f+'.pdf',width:'750mm',height:'1500mm',printBackground:true});
 require('child_process').execFileSync('pdftocairo',['-svg',f+'.pdf',f+'.svg']);
 const shot=await p.screenshot({omitBackground:true});fs.writeFileSync(`${v}-${n.slice(9)}.png`,shot);
 if(n.endsWith('qr')){const i=PNG.sync.read(shot);console.log(v,jsQR(new Uint8ClampedArray(i.data),i.width,i.height)?.data);}
}}
await b.close()})();
