import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const $ = s => document.querySelector(s);
$('#app').innerHTML = `
<header><div class="logo">X</div><div><b>XITOS PRODUCTION</b><small>Central audiovisual · Episódio 01</small></div><span id="status" class="pill">Verificando…</span></header>
<main>
<section class="hero"><div><small>PROJETO ATIVO</small><h1>Os Renegados<br>da Xitos</h1><p>Three.js · GLTF · FFmpeg · FFprobe</p></div><strong class="duration">55<small>SEGUNDOS</small></strong></section>
<section class="stats"><div><small>CENAS</small><b>06</b></div><div><small>FPS ALVO</small><b>30</b></div><div><small>QUADROS ALVO</small><b>1.650</b></div><div><small>FORMATO</small><b>9:16</b></div></section>
<section class="panel"><h2>Roteiro oficial A</h2><p class="muted">Estrutura de tempo registrada no projeto. Os títulos e tempos não substituem o roteiro completo nem inventam falas.</p><div id="scenes"></div></section>
<section class="panel"><h2>Estado do ambiente</h2><p class="muted">Leitura real da API do Codespace. Ferramentas são verificadas no servidor.</p><button id="health" class="secondary">Atualizar diagnóstico</button><pre id="health-out">Consultando…</pre></section>
<section class="panel"><h2>Assets do projeto</h2><p class="muted">Os arquivos são considerados presentes somente se existirem no diretório indicado.</p><button id="check" class="secondary">Verificar arquivos</button><div id="asset-list">Ainda não verificado.</div></section>
<section class="panel"><h2>Character Agent</h2><p class="muted">Fichas persistentes dos dez personagens. Preencha as descrições e registre as referências visuais. O sistema prepara briefings; geração 3D ainda depende de um provedor externo.</p><div class="character-tools"><select id="character-select" aria-label="Selecionar personagem"></select><button id="character-load" class="secondary">Carregar ficha</button></div><div id="character-editor"><p class="muted">Carregando catálogo…</p></div><div class="actions"><button id="character-save">Salvar ficha</button><button id="character-brief" class="secondary">Gerar briefing</button></div><pre id="character-output">Selecione um personagem.</pre></section>
<section class="panel"><h2>Enviar assets</h2><p class="muted">Envie somente arquivos finais autorizados. Nomes aceitos: os dez personagens .glb, mix.wav e scene-01.mp4 até scene-06.mp4. Limite de 1 GB por arquivo.</p><input id="asset-files" type="file" multiple accept=".glb,.wav,.mp4"><div class="actions"><button id="upload-assets">Enviar arquivos</button></div><pre id="upload-out">Nenhum envio realizado.</pre></section>
<section class="panel"><h2>Visualizador 3D</h2><p class="muted">Selecione um GLB encontrado. Arraste para orbitar e use a roda para aproximar.</p><select id="model-select"><option value="">Nenhum modelo validado</option></select><div id="viewer" class="viewer"><span>Valide os assets para listar modelos disponíveis.</span></div><p id="viewer-status" class="muted">Nenhum modelo carregado.</p></section>
<section class="panel"><h2>Renderização MP4</h2><p class="muted">O renderizador concatena seis vídeos de cena já preparados, aplica saída 1080 × 1920 / 30 FPS e combina o áudio mix.wav. Os arquivos de origem precisam existir.</p><button id="render">Verificar e renderizar MP4</button><pre id="render-out">Renderização não iniciada.</pre></section>
<section class="panel"><h2>Registro de missão</h2><p class="muted">Registra uma solicitação na memória do servidor. Não é um agente de IA e não executa comandos.</p><textarea id="task" rows="3" maxlength="4000" placeholder="Descreva uma tarefa…"></textarea><div class="actions"><button id="send">Registrar missão</button></div><pre id="mission-out">Nenhuma missão enviada.</pre></section>
<footer>Projeto independente. Nenhuma alteração é feita no repositório DemonMs/android-agent.</footer>
</main>`;
const escapeHtml = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(url,opts={}) { const r=await fetch('/api'+url,{headers:{'Content-Type':'application/json'},...opts}); const d=await r.json(); if(!r.ok) throw Object.assign(new Error(d.error||`HTTP ${r.status}`),{data:d}); return d; }
function show(id,data){$(id).textContent=typeof data==='string'?data:JSON.stringify(data,null,2);}
async function health(){try{const d=await api('/health');$('#status').textContent=d.renderAvailable?'Ferramentas disponíveis':'Ferramentas incompletas';$('#status').className='pill '+(d.renderAvailable?'green':'amber');show('#health-out',d);}catch(e){$('#status').textContent='API indisponível';show('#health-out',e.message);}}
let renderer,world,camera,controls,model;
const loader=new GLTFLoader();
function initViewer(){const host=$('#viewer');if(renderer)return true;try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(host.clientWidth,360);host.replaceChildren(renderer.domElement);world=new THREE.Scene();world.add(new THREE.HemisphereLight(0xffffff,0x49365c,2));const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(3,5,4);world.add(light);camera=new THREE.PerspectiveCamera(40,host.clientWidth/360,.01,1000);camera.position.set(2.8,1.8,3.2);controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;world.add(new THREE.GridHelper(6,12,0x76558d,0x382b45));const animate=()=>{requestAnimationFrame(animate);controls.update();renderer.render(world,camera)};animate();new ResizeObserver(()=>{if(!renderer)return;const w=host.clientWidth;renderer.setSize(w,360);camera.aspect=w/360;camera.updateProjectionMatrix()}).observe(host);return true;}catch(e){host.textContent='WebGL indisponível: '+e.message;return false;}}
async function loadModel(name){if(!name||!initViewer())return;$('#viewer-status').textContent=`Carregando ${name}.glb…`;try{const gltf=await loader.loadAsync(`/models/${encodeURIComponent(name)}.glb`);if(model){world.remove(model);model.traverse(o=>{if(o.geometry)o.geometry.dispose();});}model=gltf.scene;const bounds=new THREE.Box3().setFromObject(model);const size=bounds.getSize(new THREE.Vector3());const center=bounds.getCenter(new THREE.Vector3());model.position.sub(center);model.scale.setScalar(2/(Math.max(size.x,size.y,size.z)||1));world.add(model);controls.target.set(0,0,0);controls.update();$('#viewer-status').textContent=`GLB carregado: ${name}.glb`; }catch(e){$('#viewer-status').textContent=`Falha ao carregar ${name}.glb: ${e.message}`;}}
$('#model-select').onchange=e=>loadModel(e.target.value);
$('#upload-assets').onclick=async()=>{const input=$('#asset-files');if(!input.files.length){show('#upload-out','Selecione pelo menos um arquivo.');return;}const data=new FormData();for(const file of input.files)data.append('assets',file,file.name);const b=$('#upload-assets');b.disabled=true;show('#upload-out','Enviando arquivos…');try{const r=await fetch('/api/assets/upload',{method:'POST',body:data});const d=await r.json();if(!r.ok)throw Object.assign(new Error(d.error||`HTTP ${r.status}`),{data:d});show('#upload-out',d);input.value='';}catch(e){show('#upload-out',{error:e.message,details:e.data||null});}finally{b.disabled=false;}};

$('#health').onclick=health;
async function loadScenes(){try{const d=await api('/scenes');$('#scenes').innerHTML=d.scenes.map(s=>`<div class="scene"><b>${escapeHtml(s.id)}</b><span>${escapeHtml(s.title)}</span><small>${s.start}–${s.end}s</small></div>`).join('');}catch(e){$('#scenes').textContent='Não foi possível carregar a timeline: '+e.message;}}
loadScenes();
$('#check').onclick=async()=>{try{const d=await api('/assets/check');const list=$('#asset-list');list.innerHTML='<h3>Modelos 3D</h3>'+d.models.map(m=>`<div class="asset-row"><span>${escapeHtml(m.path)}</span><b class="${m.present?'present':'missing'}">${m.present?'Encontrado':'Ausente'}</b></div>`).join('')+`<div class="asset-row"><span>${escapeHtml(d.audio.path)}</span><b class="${d.audio.present?'present':'missing'}">${d.audio.present?'Encontrado':'Ausente'}</b></div><h3>Vídeos de cena</h3>`+d.sceneSources.map(s=>`<div class="asset-row"><span>${escapeHtml(s.path)}</span><b class="${s.present?'present':'missing'}">${s.present?'Encontrado':'Ausente'}</b></div>`).join('');const available=d.models.filter(m=>m.present);$('#model-select').innerHTML='<option value="">Selecione um modelo</option>'+available.map(m=>`<option value="${m.name}">${m.name}</option>`).join('');if(available.length){$('#model-select').value=available[0].name;loadModel(available[0].name);}else{$('#viewer').innerHTML='<span>Nenhum GLB encontrado em public/models.</span>';$('#viewer-status').textContent='Adicione os modelos autorizados e valide novamente.';} }catch(e){$('#asset-list').textContent=e.message;}};
$('#render').onclick=async()=>{const b=$('#render');b.disabled=true;show('#render-out','Verificando pré-requisitos e iniciando renderização…');try{const d=await api('/render',{method:'POST',body:'{}'});show('#render-out',d);if(d.file){const a=document.createElement('a');a.href=d.file;a.textContent='Abrir MP4 gerado';a.target='_blank';$('#render-out').after(a);}}catch(e){show('#render-out',{error:e.message,details:e.data||null});}finally{b.disabled=false;}};
$('#send').onclick=async()=>{const text=$('#task').value.trim();if(!text)return;try{const d=await api('/missions',{method:'POST',body:JSON.stringify({text})});show('#mission-out',d);$('#task').value='';}catch(e){show('#mission-out',e.message);}};

let activeCharacter = null;
const characterFields = [
  ['body','Biotipo e proporções'],['face','Rosto'],['hair','Cabelo'],
  ['skin','Pele'],['wardrobe','Vestuário'],['footwear','Calçados'],
  ['accessories','Acessórios']
];
async function loadCharacterCatalog(){
  try {
    const list = await api('/characters');
    $('#character-select').innerHTML = list.map(c=>`<option value="${escapeHtml(c.id)}">${escapeHtml(c.displayName)}</option>`).join('');
    await loadCharacter();
  } catch(e) { $('#character-editor').textContent='Falha ao carregar personagens: '+e.message; }
}
async function loadCharacter(){
  const id=$('#character-select').value;
  if(!id)return;
  try {
    activeCharacter=await api(`/characters/${encodeURIComponent(id)}`);
    $('#character-editor').innerHTML=characterFields.map(([key,label])=>`<label class="character-field"><span>${label}</span><textarea data-character-field="${key}" rows="2" maxlength="3000" placeholder="Descreva apenas características confirmadas…">${escapeHtml(activeCharacter.description[key]||'')}</textarea></label>`).join('')+
      `<label class="character-field"><span>Elementos obrigatórios</span><textarea id="character-preserve" rows="2">${escapeHtml((activeCharacter.constraints.mustPreserve||[]).join('\n'))}</textarea></label>`+
      `<label class="character-field"><span>Não inventar</span><textarea id="character-noinvent" rows="2">${escapeHtml((activeCharacter.constraints.mustNotInvent||[]).join('\n'))}</textarea></label>`+
      `<label class="character-field"><span>Referências visuais (uma por linha: caminho | vista | observações)</span><textarea id="character-refs" rows="3" placeholder="refs/hiago-frente.png | front | referência principal">${escapeHtml((activeCharacter.references||[]).map(x=>[x.path,x.view,x.notes||''].join(' | ')).join('\n'))}</textarea></label>`;
    show('#character-output',{id:activeCharacter.id,status:activeCharacter.generation.status,validation:validateLocal(activeCharacter)});
  } catch(e) { show('#character-output',e.message); }
}
function validateLocal(c){
 const missing=characterFields.filter(([k])=>!String(c.description?.[k]||'').trim()).map(([k])=>k);
 return {valid:missing.length===0,missing};
}
$('#character-load').onclick=loadCharacter;
$('#character-select').onchange=loadCharacter;
$('#character-save').onclick=async()=>{
 if(!activeCharacter)return;
 const description={};
 for(const [key] of characterFields)description[key]=$(`[data-character-field="${key}"]`).value.trim();
 const parseLines=id=>$(id).value.split('\n').map(x=>x.trim()).filter(Boolean);
 const references=$('#character-refs').value.split('\n').map(line=>{
   const [path,view='unknown',...notes]=line.split('|').map(x=>x.trim());
   return path?{path,view:['front','three-quarter','side','back','detail','unknown'].includes(view)?view:'unknown',status:'pending-review',notes:notes.join(' | ')}:null;
 }).filter(Boolean);
 try {
   const result=await api(`/characters/${activeCharacter.id}`,{method:'PUT',body:JSON.stringify({
     description,references,constraints:{mustPreserve:parseLines('#character-preserve'),mustNotInvent:parseLines('#character-noinvent')}
   })});
   activeCharacter=result.character;show('#character-output',{saved:result.ok,validation:result.validation,notice:'Salvar alterações reinicia as aprovações.'});
 } catch(e){show('#character-output',{error:e.message,details:e.data||null});}
};
$('#character-brief').onclick=async()=>{
 if(!activeCharacter)return;
 try { const brief=await api(`/characters/${activeCharacter.id}/brief`,{method:'POST',body:'{}'});show('#character-output',brief); }
 catch(e){show('#character-output',{error:e.message,details:e.data||null});}
};
loadCharacterCatalog();

health();
