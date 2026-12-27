const fs=require('fs'),QR=require('qrcode'),{chromium}=require('playwright'),jsQR=require('jsqr'),{PNG}=require('pngjs');
const URL_QR='https://qr.agenciasunsky.store/#/reservar';
const out='/home/user/claujuli-peluqueria/diseno/vidriera';fs.mkdirSync(out,{recursive:true});
const font=(p,n,w)=>`@font-face{font-family:'${n}';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync('node_modules/@fontsource/'+p).toString('base64')})}`;
(async()=>{
const qr=await QR.toString(URL_QR,{type:'svg',errorCorrectionLevel:'Q',margin:0,color:{dark:'#0f2a3d',light:'#ffffff'}});
const html=`<meta charset=utf-8><style>
${font('great-vibes/files/great-vibes-latin-400-normal.woff2','GV',400)}
${[500,600,700].map(w=>font(`montserrat/files/montserrat-latin-${w}-normal.woff2`,'M',w)).join('')}
@page{size:600mm 900mm;margin:0}*{margin:0;padding:0;box-sizing:border-box}
body{width:600mm;height:900mm;overflow:hidden;background:#1d5f93;color:#fff;font-family:M;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:50mm 30mm;text-align:center;-webkit-print-color-adjust:exact}
.pre{font-size:30mm;letter-spacing:.3em;font-weight:600;color:#bfe3f5;text-indent:.3em}
.marca{font-family:GV;font-size:135mm;line-height:1.15}
.baj{font-size:23mm;font-weight:500}
h1{font-size:58mm;font-weight:700;line-height:1.1}
.qr{width:340mm;height:340mm;background:#fff;padding:28mm;border-radius:14mm}.qr svg{display:block;width:100%;height:100%}
.es{font-size:24mm;font-weight:600}
.pie{font-size:21mm;font-weight:500;line-height:1.6}
</style><body>
<div><div class=pre>PELUQUERÍA</div><div class=marca>Clau&amp;Juli</div><div class=baj>Estilismo &amp; Belleza</div></div>
<h1>Reservá tu turno</h1>
<div class=qr>${qr}</div>
<div class=es>Escaneá con la cámara del celular</div>
<div class=pie>Atendemos con y sin turno<br>WhatsApp 11 6171 8772</div>`;
const b=await chromium.launch(),p=await b.newPage({viewport:{width:2268,height:3402}});
await p.setContent(html);await p.evaluate(()=>document.fonts.ready);
console.log('alto contenido',await p.evaluate(()=>[document.body.scrollHeight,document.body.scrollWidth]));
await p.pdf({path:out+'/vidriera-60x90cm.pdf',width:'600mm',height:'900mm',printBackground:true});
await p.screenshot({path:out+'/vista-previa.png'});
const img=PNG.sync.read(fs.readFileSync(out+'/vista-previa.png'));
console.log('QR leído:',jsQR(new Uint8ClampedArray(img.data),img.width,img.height)?.data);
await b.close();})();
