# Xitos Production Console
Painel web independente inspirado no padrão de missões do `DemonMs/android-agent`. O repositório original não é alterado nem copiado integralmente.

## Codespaces
1. Crie um repositório novo `xitos-production-console`.
2. Envie estes arquivos para a raiz.
3. Abra Code > Codespaces > Create codespace.
4. Aguarde a instalação de Node.js, FFmpeg e npm.
5. No terminal: `npm install && npm run build && npm start`.
6. Abra a porta 4173 na aba Ports. Mantenha a visibilidade Private.

## Integração
O painel e API rodam no mesmo Codespace. O navegador Android acessa a URL encaminhada pela porta 4173. Não coloque PAT do GitHub no frontend.

## Segurança
A API registra missões em memória, consulta versões de ferramentas e verifica assets. Não executa comandos arbitrários, não controla GitHub e não inicia renderização. A integração com jobs Three.js/FFmpeg será uma etapa posterior, com lista de comandos permitidos e confirmação antes de consumir recursos.

## Roteiro
A interface contém seis marcos com tempos de 55 segundos. Não contém o texto integral das falas, modelos 3D, vozes ou trilha. Esses materiais devem ser integrados a partir dos arquivos aprovados.
