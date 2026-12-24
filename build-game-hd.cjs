const fs=require('fs');
const html=fs.readFileSync('game-hd/index.html','utf8')
  .replace('__SCENE__',()=>fs.readFileSync('game-hd.gz').toString('base64'))
  .replace('__GAME__',()=>fs.readFileSync('game-hd/game.js','utf8').replace(/<\/script/gi,'<\\/script'));
if(fs.existsSync('arar-play.html')&&!fs.existsSync('arar-play-classic.html'))
  fs.copyFileSync('arar-play.html','arar-play-classic.html');
fs.writeFileSync('arar-play.html',html);
console.log('Updated arar-play.html');
