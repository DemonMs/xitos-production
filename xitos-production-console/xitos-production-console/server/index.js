import express from 'express';import {execFile} from 'node:child_process';import {promisify} from 'node:util';import fs from 'node:fs';import path from 'node:path';
const run=promisify(execFile),app=express(),root=process.cwd(),missions=[];
app.use(express.json({limit:'16kb'}));
app.get('/api/health',async(_q,s)=>{let tools={node:process.version};for(const b of ['ffmpeg','ffprobe'])try{tools[b]=(await run(b,['-version'])).stdout.split('\n')[0]}catch{tools[b]='not installed'}s.json({ok:true,service:'xitos-console',tools,missions:missions.length})});
app.post('/api/missions',(q,s)=>{const text=String(q.body?.text||'').trim();if(!text)return s.status(400).json({error:'Missão vazia'});if(text.length>4000)return s.status(413).json({error:'Limite de 4000 caracteres'});const m={id:crypto.randomUUID(),text,createdAt:new Date().toISOString(),status:'received',note:'Registrada. Execução de shell desabilitada por segurança.'};missions.push(m);s.status(202).json(m)});
app.get('/api/assets/check',(_q,s)=>{const names=['hiago','digo','julia','luiza','emilly','gabs','ravy','gui','ft','bia'];const models=names.map(name=>({name,present:fs.existsSync(path.join(root,'public','models',name+'.glb'))}));const audio=fs.existsSync('public/audio/mix.wav');s.json({models,missing:models.filter(x=>!x.present).map(x=>x.name),audio,ready:models.every(x=>x.present)&&audio})});
app.use(express.static(path.join(root,'dist')));app.get('/{*splat}',(_q,s)=>s.sendFile(path.join(root,'dist','index.html')));
app.listen(4173,'0.0.0.0',()=>console.log('Xitos Console on :4173'));
