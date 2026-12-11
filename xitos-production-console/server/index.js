import express from 'express';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';

const run = promisify(execFile);
const app = express();
const root = process.cwd();
const publicDir = path.join(root, 'public');
const rendersDir = path.join(root, 'renders');
const missions = [];
const scenes = JSON.parse(fs.readFileSync(path.join(root, 'server/scenes.json'), 'utf8'));
const charactersDir = path.join(root, 'server', 'characters');
const characterIds = ['hiago','digo','julia','luiza','emilly','gabs','ravy','gui','ft','bia'];
const readCharacter = id => {
  if (!characterIds.includes(id)) return null;
  const file = path.join(charactersDir, `${id}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
};
const writeCharacter = character => fs.writeFileSync(
  path.join(charactersDir, `${character.id}.json`),
  JSON.stringify(character, null, 2) + '\n', 'utf8'
);
const validateCharacter = c => {
  const errors = [];
  for (const key of ['body','face','hair','skin','wardrobe','footwear','accessories']) {
    if (!String(c.description?.[key] || '').trim()) errors.push(`Descrição pendente: ${key}`);
  }
  if (!Array.isArray(c.references)) errors.push('Referências devem ser uma lista.');
  return { valid: errors.length === 0, errors };
};

app.use(express.json({ limit: '16kb' }));
const allowedModels = new Set(['hiago','digo','julia','luiza','emilly','gabs','ravy','gui','ft','bia']);
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req,file,cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const base = path.basename(file.originalname, ext).toLowerCase();
      let destination;
      if (ext === '.glb' && allowedModels.has(base)) destination = path.join(publicDir,'models');
      else if (base === 'mix' && ext === '.wav') destination = path.join(publicDir,'audio');
      const scene = /^scene-0[1-6]$/.test(base);
      if (scene && ext === '.mp4') destination = path.join(publicDir,'scenes');
      if (!destination) return cb(new Error('Arquivo não permitido. Use os nomes previstos para GLB, mix.wav ou scene-01.mp4 até scene-06.mp4.'));
      fs.mkdir(destination, { recursive: true }, error => cb(error, destination));
    },
    filename: (_req,file,cb) => cb(null, path.basename(file.originalname).toLowerCase())
  }),
  limits: { fileSize: 1024 * 1024 * 1024, files: 17 }
});


async function toolVersion(bin) {
  try { const { stdout } = await run(bin, ['-version'], { timeout: 5000, maxBuffer: 1024 * 1024 }); return { installed: true, version: stdout.split('\n')[0] }; }
  catch (error) { return { installed: false, error: error.code || error.message }; }
}
const exists = p => fs.existsSync(p) && fs.statSync(p).isFile();

app.get('/api/health', async (_req, res) => {
  const [ffmpeg, ffprobe] = await Promise.all([toolVersion('ffmpeg'), toolVersion('ffprobe')]);
  res.json({ ok: true, service: 'xitos-production-console', node: process.version, tools: { ffmpeg, ffprobe }, renderAvailable: ffmpeg.installed && ffprobe.installed });
});
app.get('/api/scenes', (_req, res) => res.json({ scenes, totalDuration: scenes.at(-1)?.end ?? 0, fps: 30, width: 1080, height: 1920 }));
app.get('/api/assets/check', (_req, res) => {
  const names = ['hiago','digo','julia','luiza','emilly','gabs','ravy','gui','ft','bia'];
  const models = names.map(name => ({ name, path: `models/${name}.glb`, present: exists(path.join(publicDir,'models',`${name}.glb`)) }));
  const audio = exists(path.join(publicDir,'audio','mix.wav'));
  const sceneSources = scenes.map(s => ({ id:s.id, path:`scenes/scene-${s.id}.mp4`, present:exists(path.join(publicDir,'scenes',`scene-${s.id}.mp4`)) }));
  res.json({ checkedAt:new Date().toISOString(), models, audio:{path:'audio/mix.wav',present:audio}, sceneSources, missingModels:models.filter(x=>!x.present).map(x=>x.name), readyForRender:sceneSources.every(x=>x.present)&&audio });
});
app.post('/api/assets/upload', (req,res) => {
  upload.array('assets',17)(req,res,err => {
    if (err) return res.status(400).json({error:err.message});
    const files = (req.files || []).map(f => ({name:f.filename, bytes:f.size, path:path.relative(publicDir,f.path).replaceAll('\\\\','/')}));
    res.status(201).json({ok:true,uploaded:files,warning:'Upload recebido. Execute novamente a verificação de assets.'});
  });
});

// Character Agent: fichas e briefing. A geração 3D permanece desabilitada até configurar um provedor real.
app.get('/api/characters', (_req,res) => res.json(characterIds.map(id => {
  const c = readCharacter(id);
  return { id:c.id, displayName:c.displayName, visualStyle:c.visualStyle,
    qualityTarget:c.qualityTarget, validation:validateCharacter(c),
    approval:c.approval, generation:c.generation };
})));
app.get('/api/characters/:id', (req,res) => {
  const c = readCharacter(req.params.id);
  if (!c) return res.status(404).json({error:'Personagem não encontrado.'});
  res.json(c);
});
app.put('/api/characters/:id', (req,res) => {
  const current = readCharacter(req.params.id);
  if (!current) return res.status(404).json({error:'Personagem não encontrado.'});
  const incoming = req.body || {};
  const updated = { ...current,
    displayName: String(incoming.displayName ?? current.displayName).slice(0,80),
    description: { ...current.description, ...(incoming.description || {}) },
    references: Array.isArray(incoming.references) ? incoming.references.slice(0,30) : current.references,
    constraints: { ...current.constraints, ...(incoming.constraints || {}) },
    approval: { ...current.approval, briefApproved:false, conceptApproved:false, modelApproved:false }
  };
  writeCharacter(updated);
  res.json({ok:true, character:updated, validation:validateCharacter(updated)});
});
app.post('/api/characters/:id/brief', (req,res) => {
  const c = readCharacter(req.params.id);
  if (!c) return res.status(404).json({error:'Personagem não encontrado.'});
  const validation = validateCharacter(c);
  res.json({ characterId:c.id, title:`Reconstrução 3D — ${c.displayName}`,
    style:'3D estilizado', quality:'Cinematográfico',
    description:c.description, references:c.references, constraints:c.constraints,
    validation, approvalRequired:true,
    generationProvider:'not-configured',
    nextStep: validation.valid ? 'Brief pronto para revisão humana. Geração 3D ainda não configurada.' : 'Complete os campos pendentes antes de aprovar o briefing.'
  });
});

app.get('/api/missions', (_req,res) => res.json(missions));
app.post('/api/missions', (req,res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error:'Missão vazia.' });
  if (text.length > 4000) return res.status(413).json({ error:'Limite de 4000 caracteres.' });
  const mission = { id:crypto.randomUUID(), text, createdAt:new Date().toISOString(), status:'received', note:'Registrada em memória; não executa comandos nem chama um modelo de IA.' };
  missions.push(mission); res.status(202).json(mission);
});
app.post('/api/render', async (_req,res) => {
  const [ffmpeg,ffprobe] = await Promise.all([toolVersion('ffmpeg'),toolVersion('ffprobe')]);
  if (!ffmpeg.installed || !ffprobe.installed) return res.status(503).json({error:'FFmpeg e/ou FFprobe não estão instalados.',tools:{ffmpeg,ffprobe}});
  const audioPath = path.join(publicDir,'audio','mix.wav');
  const inputs = scenes.map(s => path.join(publicDir,'scenes',`scene-${s.id}.mp4`));
  const missing = [...inputs.filter(p=>!exists(p)), ...(!exists(audioPath)?[audioPath]:[])];
  if (missing.length) return res.status(409).json({error:'Arquivos de origem ausentes. A renderização não foi iniciada.',missing:missing.map(p=>path.relative(publicDir,p))});
  const id = `${new Date().toISOString().replace(/[:.]/g,'-')}-${crypto.randomBytes(3).toString('hex')}`;
  const listPath = path.join(rendersDir,`${id}.txt`);
  const outputPath = path.join(rendersDir,`${id}.mp4`);
  const concat = inputs.map(p => `file '${p.replaceAll("'","'\\''")}'`).join('\n')+'\n';
  fs.writeFileSync(listPath,concat);
  try {
    await run('ffmpeg',['-y','-hide_banner','-f','concat','-safe','0','-i',listPath,'-i',audioPath,'-map','0:v:0','-map','1:a:0','-vf','scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p','-c:v','libx264','-preset','medium','-crf','20','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',outputPath],{timeout:1000*60*30,maxBuffer:5*1024*1024});
    const probe = await run('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_type,width,height,r_frame_rate','-of','json',outputPath],{timeout:15000});
    res.json({ok:true,file:`/renders/${path.basename(outputPath)}`,probe:JSON.parse(probe.stdout)});
  } catch(error) {
    res.status(500).json({error:'Falha durante a renderização.',details:String(error.stderr||error.message).slice(-3000)});
  } finally { fs.rmSync(listPath,{force:true}); }
});
app.use('/renders',express.static(rendersDir));
app.use(express.static(path.join(root,'dist')));
app.get('/{*splat}',(_req,res)=>res.sendFile(path.join(root,'dist','index.html')));
const port = Number(process.env.PORT || 4173);
app.listen(port,'0.0.0.0',()=>console.log(`Xitos Production Console on :${port}`));
