// Exercise movement and world queries with a mock graphics context.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const scene=fs.readFileSync('game-scene.json','utf8');
const noop=()=>{};
const gl=new Proxy({}, {get:(_,k)=>{
  if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;
  if(k==='getUniformLocation'||String(k).startsWith('create'))return ()=>({});
  return noop;
}});
const ctx2=new Proxy({}, {get:()=>noop,set:()=>true});
const elements=new Map();
function element(id){
  if(!elements.has(id))elements.set(id,{
    textContent:id==='sceneData'?scene:'',style:{},width:800,height:600,
    getContext:kind=>kind==='webgl2'?gl:ctx2,addEventListener:noop,
    getBoundingClientRect:()=>({width:800,height:600,left:0,top:0}),focus:noop
  });
  return elements.get(id);
}
const sandbox={document:{getElementById:element,querySelectorAll:()=>[]},
  addEventListener:noop,requestAnimationFrame:noop,innerWidth:800,innerHeight:600,
  devicePixelRatio:1,console,Math,Float32Array,Map,Set,JSON,Infinity};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('game/game.js','utf8'),sandbox);
const run=s=>vm.runInContext(s,sandbox);
assert(run('!!scene && groups.length > 0'),'scene failed to initialize');
assert(run('!blocked(pos[0],pos[1],pos[2])'),'spawn is inside a building');
const before=run('pos.slice()');
run('keys.KeyW=true; for(let i=0;i<30;i++)update(0.016); keys.KeyW=false');
const after=run('pos.slice()');
assert(Math.hypot(after[0]-before[0],after[1]-before[1])>0.1,'movement failed');
run('keys.Space=true;update(0.016)');
assert(run('vy>0'),'jump failed');
run('render()');
console.log('World initialized, movement and jump passed. Spawn:',before);
