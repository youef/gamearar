const fs=require('fs');
const read=p=>fs.readFileSync(p,'utf8');
const html=read('game/index.html').replace('__SCENE__',()=>read('game-scene.json').replace(/</g,'\\u003c'))
  .replace('__GAME__',()=>read('game/game.js').replace(/<\/script/gi,'<\\/script'));
fs.writeFileSync('arar-play.html',html);
console.log('Created arar-play.html');
