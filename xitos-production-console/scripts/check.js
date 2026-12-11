import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
for (const f of ['src/main.js','server/index.js','server/scenes.json','.devcontainer/devcontainer.json']) if (!fs.existsSync(f)) throw new Error(`Arquivo ausente: ${f}`);
for (const f of ['server/index.js','scripts/check-media-tools.js']) execFileSync(process.execPath,['--check',f],{stdio:'inherit'});
JSON.parse(fs.readFileSync('server/scenes.json','utf8'));
console.log('Verificação estrutural concluída. Isso não substitui npm run build nem os testes no Codespace.');
