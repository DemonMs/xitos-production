# Xitos Production Console v0.6

Projeto independente. Não modifica `DemonMs/android-agent`.

## O que esta versão implementa
- Interface de painel e timeline de seis cenas conforme os marcos fornecidos.
- API de diagnóstico real para Node, FFmpeg e FFprobe.
- Upload validado de assets pela interface, com limite por arquivo e nomes permitidos.
- Verificação dos dez modelos GLB, `public/audio/mix.wav` e seis fontes de vídeo.
- Visualizador GLB com Three.js, GLTFLoader e controles orbitais.
- Endpoint de renderização restrito a arquivos de origem predefinidos; não aceita comandos enviados pelo navegador.
- Renderização MP4 H.264/AAC em 1080x1920, 30 FPS, usando FFmpeg, quando os arquivos-fonte exigidos existirem.
- Character Agent com fichas persistentes para dez personagens, edição de descrições, referências e restrições. Não chama um modelo de IA nem gera modelos 3D.
- Registro de missões em memória, sem alegar que existe agente de IA.

Consulte [CHARACTER-AGENT.md](./CHARACTER-AGENT.md) para os endpoints e limitações do módulo.

## Requisitos
Node.js 22, npm, FFmpeg e FFprobe. No Dev Container, o pacote Debian `ffmpeg` é instalado no `postCreateCommand`.

## Aplicar em um Codespace já existente
No terminal:
```bash
sudo apt-get update
sudo apt-get install -y --no-install-recommends ffmpeg
command -v ffmpeg
command -v ffprobe
npm install
npm run check
npm run check:media
npm run build
```
Para iniciar:
```bash
npm start
```
Abra a porta 4173.

Se mudar `.devcontainer/devcontainer.json`, use **Codespaces: Rebuild Container** para executar novamente `postCreateCommand`. Salve/commit suas alterações antes de reconstruir.

## Arquivos necessários para testar o renderizador
Adicione ao repositório (se forem os arquivos finais aprovados):
- `public/scenes/scene-01.mp4` até `public/scenes/scene-06.mp4`
- `public/audio/mix.wav`
- `public/models/hiago.glb`, `digo.glb`, `julia.glb`, `luiza.glb`, `emilly.glb`, `gabs.glb`, `ravy.glb`, `gui.glb`, `ft.glb`, `bia.glb`

Os seis MP4s são os segmentos de vídeo de cada cena. O renderizador concatena esses segmentos, ajusta a imagem para 9:16 e combina a faixa de áudio. Não gera animação 3D automaticamente a partir dos GLBs. Essa etapa exigiria dados de atuação, câmera, posicionamento, iluminação e sincronização que não estão presentes neste repositório.

## Enviar assets pela interface
A seção **Enviar assets** aceita os nomes previstos para os dez GLBs, `mix.wav` e os seis MP4s de cena. Limite: 1 GB por arquivo, até 17 arquivos por envio. O servidor rejeita nomes/extensões fora da lista. Após o envio, clique em **Verificar arquivos**. Os uploads ficam no disco do Codespace; não são adicionados automaticamente ao Git.

## Renderizar
Com os seis vídeos e o áudio presentes, clique em **Verificar e renderizar MP4**. A API rejeita a operação se faltar algum arquivo ou se FFmpeg/FFprobe não estiverem instalados. O arquivo gerado aparece em `/renders/`.

## Limitações conhecidas
- O roteiro detalhado, falas, animações, câmera e montagem final não foram fornecidos neste pacote; não são inventados aqui.
- GLBs são visualizados, não animados em uma timeline de produção.
- Missões apenas são registradas em memória; não existe integração com IA.
- A verificação estrutural e a sintaxe do código não substituem o build e os testes no Codespace.
- `renders/` não é versionado; os MP4s finais devem ser baixados antes de descartar o Codespace.

## Fluxo de commit único
1. Extraia o conteúdo deste ZIP sobre a raiz do repositório do painel, substituindo os arquivos do starter.
2. Preserve os assets originais, se já existirem; coloque os assets finais nos caminhos documentados.
3. Faça um único commit com as alterações.
4. Depois do commit, execute os comandos de validação acima e testaremos os resultados.
