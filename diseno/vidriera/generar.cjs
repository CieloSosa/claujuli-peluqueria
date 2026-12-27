const fs=require('fs'),QR=require('qrcode'),{chromium}=require('playwright'),jsQR=require('jsqr'),{PNG}=require('pngjs');
const URL_QR='https://qr.agenciasunsky.store/#/reservar';
const out='/home/user/claujuli-peluqueria/diseno/vidriera';
const font=(p,n,w)=>`@font-face{font-family:'${n}';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync('node_modules/@fontsource/'+p).toString('base64')})}`;
(async()=>{
const qr=await QR.toString(URL_QR,{type:'svg',errorCorrectionLevel:'Q',margin:0,color:{dark:'#0f2a3d',light:'#ffffff'}});
const css=`<meta charset=utf-8><style>${font('great-vibes/files/great-vibes-latin-400-normal.woff2','GV',400)}${[500,600,700].map(w=>font(`montserrat/files/montserrat-latin-${w}-normal.woff2`,'M',w)).join('')}
@page{size:750mm 1500mm;margin:0}*{margin:0;padding:0;box-sizing:border-box}
body{width:750mm;height:1500mm;overflow:hidden;background:#1d5f93;color:#fff;font-family:M;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;-webkit-print-color-adjust:exact}
</style>`;
const panels={
'hoja-1-marca':`<div style="font-size:47mm;font-weight:600;letter-spacing:.3em;text-indent:.3em;color:#bfe3f5">PELUQUERÍA</div>
<div style="font-family:GV;font-size:250mm;line-height:1.1;margin:60mm 0 40mm">Clau<br>&amp;<br>Juli</div>
<div style="font-size:45mm;font-weight:500">Estilismo &amp; Belleza</div>
<div style="font-size:40mm;font-weight:500;line-height:1.6;margin-top:120mm">Atendemos<br>con y sin turno</div>`,
'hoja-2-qr':`<div style="font-size:120mm;font-weight:700;line-height:1.15">Reservá<br>tu turno</div>
<div style="width:580mm;height:580mm;background:#fff;padding:45mm;border-radius:25mm;margin:90mm 0 70mm">${qr.replace('<svg','<svg style="display:block;width:100%;height:100%"')}</div>
<div style="font-size:48mm;font-weight:600;line-height:1.4">Escaneá con la<br>cámara del celular</div>
<div style="font-size:43mm;font-weight:500;line-height:1.6;margin-top:90mm">WhatsApp<br>11 6171 8772</div>`};
const b=await chromium.launch(),p=await b.newPage({viewport:{width:2835,height:5669},deviceScaleFactor:.3});
const png={};
for(const [n,h] of Object.entries(panels)){await p.setContent(css+h);await p.evaluate(()=>document.fonts.ready);
 console.log(n,await p.evaluate(()=>[...document.body.children].at(-1).getBoundingClientRect().bottom));
 await p.pdf({path:`${out}/${n}-75x150cm.pdf`,width:'750mm',height:'1500mm',printBackground:true});png[n]=await p.screenshot();}
const i=PNG.sync.read(png['hoja-2-qr']);console.log(jsQR(new Uint8ClampedArray(i.data),i.width,i.height)?.data);
await b.close()})();
