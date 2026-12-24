const fs = require('fs');
const read = f => fs.readFileSync(f,'utf8');
let html = read('web/index.html');
html = html.replace('<link rel="stylesheet" href="style.css">','<style>\n'+read('web/style.css')+'\n</style>');
const app = read('web/app.js').replace("fetch('map-data.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()})","Promise.resolve(JSON.parse(document.getElementById('mapData').textContent))");
const json = read('web/map-data.json').replace(/</g,'\\u003c');
html = html.replace('<script src="app.js"></script>','<script id="mapData" type="application/json">'+json+'</script>\n<script>\n'+app.replace(/<\/script/gi,'<\\/script')+'\n</script>');
fs.writeFileSync('arar-simulator.html',html);
console.log('Created arar-simulator.html');
