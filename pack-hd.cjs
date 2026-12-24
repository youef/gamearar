const fs=require('fs'),zlib=require('zlib');
const scene=JSON.parse(fs.readFileSync('game-scene-hd.json','utf8'));
const kinds=['villa','terrain','land','tree','road','lamp'];
const roads=Buffer.from(JSON.stringify(scene.roads));
const size=16+scene.meshes.length*4+scene.meshes.reduce((s,m)=>s+m.length*4,0)+scene.objects.length*96+Math.ceil(roads.length/4)*4;
const b=Buffer.alloc(size);let p=0;
function uint(n){b.writeUInt32LE(n,p);p+=4}
function float(n){b.writeFloatLE(n,p);p+=4}
uint(0x31334448);uint(scene.meshes.length);uint(scene.objects.length);uint(roads.length);
for(const m of scene.meshes){uint(m.length);for(const n of m)float(n)}
for(const [id,m,a,c,kind] of scene.objects){
  uint(id);uint(kinds.indexOf(kind));
  for(const n of [...m,...a,...c])float(n);
}
roads.copy(b,p);p+=Math.ceil(roads.length/4)*4;
if(p!==size)throw Error('Incorrect packed size '+p+' '+size);
fs.writeFileSync('game-hd.gz',zlib.gzipSync(b,{level:9}));
console.log('Packed',size,'to',fs.statSync('game-hd.gz').size);
