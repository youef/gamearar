const fs=require('fs'),zlib=require('zlib'),vm=require('vm'),assert=require('assert');
const raw=zlib.gunzipSync(fs.readFileSync('game-hd.gz'));
const buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
const noop=()=>{};
const gl=new Proxy({}, {get:(_,k)=>{
  if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;
  if(k==='getUniformLocation'||String(k).startsWith('create'))return ()=>({});
  return noop;
}});
const ctx2=new Proxy({}, {get:()=>noop,set:()=>true});
const elements=new Map();
function element(id){
  if(!elements.has(id))elements.set(id,{style:{},width:800,height:600,
    getContext:kind=>kind==='webgl2'?gl:ctx2,addEventListener:noop,focus:noop,
    getBoundingClientRect:()=>({width:800,height:600,left:0,top:0})});
  return elements.get(id);
}
const sandbox={document:{getElementById:element,querySelectorAll:()=>[]},
  addEventListener:noop,requestAnimationFrame:noop,innerWidth:800,innerHeight:600,
  devicePixelRatio:1,console,Math,Float32Array,Uint32Array,Uint8Array,TextDecoder,Map,Set,JSON,Infinity,buffer};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('game-hd/game.js','utf8').replace(/\nboot\(\);\s*$/,'\n'),sandbox);
const run=s=>vm.runInContext(s,sandbox);
run('initScene(unpack(buffer))');
assert(run('scene.objects.filter(o=>o[4]==="villa").length')===74236);
assert(run('!blocked(pos[0],pos[1],pos[2])'));
const before=run('pos.slice()');
run('keys.KeyW=true;for(let i=0;i<30;i++)update(.016);keys.KeyW=false');
const after=run('pos.slice()');
assert(Math.hypot(after[0]-before[0],after[1]-before[1])>.1);
run('keys.Space=true;update(.016);render()');
assert(run('vy>0'));
run('firstPerson=true;render()');
console.log('HD scene, movement, jump and both cameras passed. Spawn:',before);
