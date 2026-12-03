# ADR 0006: Vídeo ilustrativo montado no navegador

- Status: aceita (funcionalidade condicional, ver decisão 31)
- Data: 02/12/2026
- Decisões relacionadas: 30 e 31 (decisoes.md)

## Contexto
A dor inclui revisar conteúdo de formas diferentes de ler. Um vídeo curto com tópicos, ícones e narração ajuda a revisar. O projeto tem custo zero e roda em planos gratuitos com pouca CPU no servidor.

## Decisão
- O Agente de Conteúdos chama gerar_roteiro_video, que produz por structured output um roteiro de 3 a 8 cenas: título, até 4 tópicos, um ícone de uma lista fechada (ícones Lucide, já usados pelo shadcn/ui) e o texto de narração.
- A narração completa é gerada uma vez pelo Gemini TTS (WAV). O tempo de cada cena é proporcional ao tamanho da sua narração.
- O front desenha as cenas num canvas 1280x720 e toca a narração em sincronia (modo apresentação).
- Exportar: canvas.captureStream() mais o áudio por Web Audio vão para um MediaRecorder, que gera um arquivo WebM no próprio navegador. A gravação acontece em tempo real (um vídeo de 2 minutos leva 2 minutos).
- Sem TTS disponível, o vídeo é exportado sem narração e com a narração como legenda.

## Alternativas consideradas
- Veo ou outro gerador de vídeo por IA: sem plano gratuito na API.
- Imagens geradas por IA para cada cena: geração de imagem não está disponível no plano gratuito da API do Gemini.
- ffmpeg ou Remotion no servidor: o plano gratuito do Render tem pouca memória e CPU, e renderizar bloquearia a API.

## Consequências
- Positivas: custo zero, nada processado nem armazenado no servidor, funciona offline depois de gerado o áudio.
- Negativas: ilustração limitada a ícones e tipografia; exportação em tempo real; WebM nem sempre abre em todos os players (no Chrome e no VLC abre; para MP4 seria preciso converter fora do app).
- Depende de MediaRecorder e captureStream: o botão Exportar só aparece onde o navegador suporta.
