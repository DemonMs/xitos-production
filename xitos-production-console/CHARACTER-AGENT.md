# Character Agent integrado — v0.6 + módulo de fichas

## Implementado nesta integração
- Catálogo persistente em `server/characters/*.json` para hiago, digo, julia, luiza, emilly, gabs, ravy, gui, ft e bia.
- Nova seção Character Agent no painel.
- Edição/salvamento de descrições, restrições e metadados de referências.
- Endpoint de briefing e validação de campos obrigatórios.
- Salvamento reinicia estados de aprovação para impedir uso de brief antigo.
- FT mantém os atributos visuais aprovados e as restrições de anonimato.

## Endpoints
- `GET /api/characters`
- `GET /api/characters/:id`
- `PUT /api/characters/:id`
- `POST /api/characters/:id/brief`

## Limitações explícitas
- Referências são registradas como metadados; o upload/visão computacional de imagens ainda não foi integrado.
- Não há geração de concept nem de malha 3D.
- O endpoint de briefing não chama um modelo de IA.
- Não há provedor 3D configurado, rigging, texturização ou animação.
- O GLB continua sendo carregado pelo visualizador existente quando enviado pelos mecanismos atuais.

## Teste
Execute `npm install`, `npm run check`, `npm run check:media`, `npm run build` e `npm start`. Depois abra a seção Character Agent, selecione um personagem, preencha os campos e salve. A ficha é persistida em `server/characters` no disco do ambiente.
