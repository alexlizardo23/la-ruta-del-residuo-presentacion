const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 10000;
const root = path.join(__dirname, 'public');
const rooms = new Map();
const questions = [
 ['¿Qué ley dominicana establece el marco para la gestión integral y coprocesamiento de residuos sólidos?',['Ley 225-20','Ley 64-00','Ley 87-01'],0,'La Ley 225-20.'],
 ['¿Dónde debe colocarse una botella plástica limpia para reciclarla?',['Orgánicos','Plásticos/reciclables','Peligrosos'],1,'En el recipiente de reciclables.'],
 ['¿Qué se debe hacer con las pilas usadas?',['Tirarlas al río','Quemarlas','Llevarlas a un punto de recolección especial'],2,'Las pilas requieren manejo especial.'],
 ['¿Qué tipo de residuo son las cáscaras de frutas?',['Orgánico','Vidrio','Metal'],0,'Son residuos orgánicos y pueden compostarse.'],
 ['¿Qué riesgo produce quemar basura?',['Mejora el aire','Libera humo y sustancias contaminantes','Purifica el suelo'],1,'La quema contamina el aire y afecta la salud.'],
 ['¿Qué acción ayuda a reducir residuos?',['Usar desechables siempre','Comprar por impulso','Reutilizar envases'],2,'Reutilizar evita generar nuevos residuos.'],
 ['¿Qué hacer si se observa un vertido ilegal?',['Notificar a las autoridades','Ignorarlo','Cubrirlo con tierra'],0,'Debe reportarse a las autoridades correspondientes.'],
 ['¿Qué residuo puede convertirse en compost?',['Pilas','Restos de comida','Botellas de vidrio'],1,'Los restos orgánicos pueden compostarse.'],
 ['¿Cuál es la primera acción de las 3R?',['Reciclar','Reducir','Reutilizar'],1,'Reducir es la primera prioridad.'],
 ['¿Por qué no se deben arrojar residuos a cañadas y ríos?',['Porque obstruyen cauces y contaminan el agua','Porque alimentan peces','Porque desaparecen solos'],0,'Provocan contaminación e inundaciones.'],
 ['¿Qué significa separar en la fuente?',['Mezclar todos los residuos','Quemar lo que sobra','Clasificar los residuos donde se generan'],2,'Se clasifican desde el lugar donde se producen.'],
 ['¿Qué se recomienda hacer con cartón limpio y seco?',['Reciclarlo','Mojarlo y tirarlo','Mezclarlo con aceite'],0,'El cartón limpio y seco es reciclable.']
];
const colors=['#17a673','#3979d8','#e6a23c','#9b63c7'];
function send(ws,obj){if(ws.readyState===1)ws.send(JSON.stringify(obj));}
function snapshot(r){return {code:r.code,players:r.players.map(p=>({name:p.name,pos:p.pos,score:p.score,color:p.color})),current:r.current,finished:r.finished,question:r.question,awaiting:r.awaiting,canEnd:r.canEnd,winner:r.winner};}
function broadcast(r){r.players.forEach((p,i)=>send(p.ws,{type:'state',state:{...snapshot(r),myIndex:i}}));}
function code(){let s;do{s=Math.random().toString(36).slice(2,8).toUpperCase();}while(rooms.has(s));return s;}
function finishTurn(r){r.awaiting=false;r.canEnd=false;r.question=null;if(r.players.length)r.current=(r.current+1)%r.players.length;broadcast(r);}
function handle(ws,m){
 if(m.type==='create'){if(ws.room)return;const c=code(),r={code:c,players:[],current:0,finished:false,question:null,awaiting:false,canEnd:false};rooms.set(c,r);join(ws,r,m.name);return;}
 if(m.type==='join'){const r=rooms.get(String(m.code||'').toUpperCase());if(!r)return send(ws,{type:'error',message:'No encontramos esa sala. Verifica el código.'});if(r.players.length>=4)return send(ws,{type:'error',message:'La sala ya tiene 4 jugadores.'});if(ws.room)return send(ws,{type:'error',message:'Ya estás dentro de una sala.'});join(ws,r,m.name);return;}
 const r=ws.room;if(!r)return;
 if(m.type==='roll'){if(r.players[r.current]?.ws!==ws||r.awaiting||r.finished)return;const die=1+Math.floor(Math.random()*6),p=r.players[r.current];p.pos=Math.min(29,p.pos+die);r.die=die;r.question=questions[Math.floor(Math.random()*questions.length)];r.awaiting=true;r.canEnd=false;broadcast(r);r.players.forEach(x=>send(x.ws,{type:'roll',name:p.name,die}));return;}
 if(m.type==='answer'){if(r.players[r.current]?.ws!==ws||!r.awaiting||r.canEnd)return;const q=r.question,ok=Number(m.choice)===q[2],p=r.players[r.current];if(ok)p.score+=10;r.canEnd=true;broadcast(r);send(ws,{type:'feedback',ok,explanation:q[3]});return;}
 if(m.type==='end'){if(r.players[r.current]?.ws!==ws||!r.canEnd)return;const p=r.players[r.current];if(p.pos>=29){r.finished=true;r.winner=p.name;broadcast(r);}else finishTurn(r);return;}
 }
function join(ws,r,name){name=String(name||'Jugador').trim().slice(0,18)||'Jugador';const p={ws,name,pos:0,score:0,color:colors[r.players.length]};r.players.push(p);ws.room=r;broadcast(r);}
const server=http.createServer((req,res)=>{let u=decodeURIComponent((req.url||'/').split('?')[0]);if(u==='/')u='/index.html';const f=path.join(root,u);if(!f.startsWith(root)){res.writeHead(403);return res.end();}fs.readFile(f,(e,b)=>{if(e){res.writeHead(404);return res.end('Not found');}const ext=path.extname(f);res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'}[ext]||'application/octet-stream')});res.end(b);});});
const wss=new WebSocketServer({server});wss.on('connection',ws=>{ws.on('message',raw=>{try{handle(ws,JSON.parse(raw));}catch(e){send(ws,{type:'error',message:'No se pudo procesar la acción.'});}});ws.on('close',()=>{const r=ws.room;if(!r)return;const i=r.players.findIndex(p=>p.ws===ws);if(i<0)return;const wasCurrent=i===r.current;r.players.splice(i,1);if(!r.players.length){rooms.delete(r.code);return;}if(i<r.current)r.current--;if(wasCurrent){r.current%=r.players.length;r.awaiting=false;r.canEnd=false;r.question=null;}broadcast(r);});});
server.listen(PORT,'0.0.0.0',()=>console.log(`La Ruta del Residuo lista en puerto ${PORT}`));
