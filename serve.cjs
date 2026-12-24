const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, 'web');
const files = {'/':'index.html','/index.html':'index.html','/style.css':'style.css','/app.js':'app.js','/map-data.json':'map-data.json'};
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
const port = Number(process.env.PORT || 8000);
http.createServer((req,res)=>{
  const file = files[(req.url || '/').split('?')[0]];
  if(!file){res.writeHead(404);res.end('Not found');return}
  fs.readFile(path.join(root,file),(err,body)=>{
    if(err){res.writeHead(500);res.end('Unable to read file');return}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]});res.end(body);
  });
}).listen(port,'127.0.0.1',()=>console.log('Arar Digital Twin: http://localhost:'+port));
