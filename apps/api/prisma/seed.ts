import { createPrismaClient } from '../src/lib/prisma.js';

/**
 * Dados de demonstração para ensaio e e2e. Roda com `npm run db:seed`.
 * Não roda em produção e pode ser repetido: apaga e recria só os dados do usuário de demonstração.
 * O usuário de demonstração é uma linha em User (sem senha: para entrar na interface, cadastre uma conta).
 */
export const DEMO_USER_ID = 'usuario-demo';

const DIA = 24 * 60 * 60 * 1000;
const emDias = (dias: number, hora = 14) => {
  const data = new Date(Date.now() + dias * DIA);
  data.setUTCHours(hora, 0, 0, 0);
  return data;
};

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('O seed de demonstração não roda em produção.');
  }
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error('Defina DATABASE_URL (veja .env.example) antes de rodar o seed.');

  const prisma = createPrismaClient(url);
  const userId = DEMO_USER_ID;
  try {
    await prisma.$transaction(async (tx) => {
      // Apaga os dados anteriores do usuário de demonstração (a ordem respeita as chaves estrangeiras).
      await tx.planProposal.deleteMany({ where: { userId } });
      await tx.toolCall.deleteMany({ where: { userId } });
      await tx.agentRun.deleteMany({ where: { userId } });
      await tx.summary.deleteMany({ where: { userId } });
      await tx.materialChunk.deleteMany({ where: { userId } });
      await tx.material.deleteMany({ where: { userId } });
      await tx.audioScript.deleteMany({ where: { userId } });
      await tx.videoScript.deleteMany({ where: { userId } });
      await tx.focusSession.deleteMany({ where: { userId } });
      await tx.task.deleteMany({ where: { userId } });
      await tx.subject.deleteMany({ where: { userId } });
      await tx.aiUsage.deleteMany({ where: { userId } });
      // userId tem chave estrangeira para User: o usuário de demonstração precisa existir.
      await tx.user.upsert({
        where: { id: userId },
        update: {},
        create: { id: userId, name: 'Usuário de demonstração', email: 'demo@foca.example' },
      });

      const [bd, redes, algoritmos] = await Promise.all(
        ['Banco de Dados', 'Redes de Computadores', 'Algoritmos'].map((nome) =>
          tx.subject.create({ data: { userId, nome } }),
        ),
      );

      await tx.task.createMany({
        data: [
          {
            userId,
            titulo: 'Lista de exercícios de normalização',
            subjectId: bd!.id,
            prazo: emDias(2),
            dataPlanejada: emDias(1),
            duracaoEstimadaMin: 90,
          },
          {
            userId,
            titulo: 'Revisar modelo OSI',
            subjectId: redes!.id,
            prazo: emDias(4),
            dataPlanejada: emDias(3),
            duracaoEstimadaMin: 60,
            status: 'em_andamento',
          },
          {
            userId,
            titulo: 'Prova de Banco de Dados',
            subjectId: bd!.id,
            prazo: emDias(6, 19),
            dataPlanejada: emDias(6, 19),
            duracaoEstimadaMin: 120,
          },
          {
            userId,
            titulo: 'Implementar busca binária',
            subjectId: algoritmos!.id,
            prazo: emDias(3),
            duracaoEstimadaMin: 45,
          },
          {
            userId,
            titulo: 'Ler capítulo 2 de Redes',
            subjectId: redes!.id,
            prazo: emDias(-1),
            dataPlanejada: emDias(-1),
            duracaoEstimadaMin: 40,
            status: 'concluida',
          },
          {
            userId,
            titulo: 'Resumo da aula 5 de Algoritmos',
            subjectId: algoritmos!.id,
            dataPlanejada: emDias(2),
            duracaoEstimadaMin: 30,
          },
        ],
      });

      await tx.focusSession.createMany({
        data: [
          { userId, iniciadaEm: emDias(-3, 9), encerradaEm: emDias(-3, 10), segundosEfetivos: 3300, distracoes: 1 },
          { userId, iniciadaEm: emDias(-2, 20), encerradaEm: emDias(-2, 21), segundosEfetivos: 2400, distracoes: 4 },
          { userId, iniciadaEm: emDias(-1, 8), encerradaEm: emDias(-1, 9), segundosEfetivos: 3500, distracoes: 0 },
        ],
      });

      const normalizacao = await tx.material.create({
        data: {
          userId,
          tipo: 'texto',
          titulo: 'Aula 5: normalização',
          subjectId: bd!.id,
          textoCompleto:
            'A normalização organiza as tabelas para reduzir a redundância e evitar anomalias de inserção, atualização e exclusão. A primeira forma normal exige valores atômicos. A segunda forma normal elimina dependências parciais da chave primária. A terceira forma normal elimina dependências transitivas entre atributos não chave.',
        },
      });
      const osi = await tx.material.create({
        data: {
          userId,
          tipo: 'pdf',
          titulo: 'Capítulo 2: modelo OSI',
          subjectId: redes!.id,
          nomeArquivoOriginal: 'capitulo-2-redes.pdf',
          paginas: 12,
          textoCompleto:
            'O modelo OSI divide a comunicação em sete camadas: física, enlace, rede, transporte, sessão, apresentação e aplicação. Cada camada presta serviços à camada acima e usa os serviços da camada abaixo. O modelo TCP/IP simplifica essa divisão em quatro camadas.',
        },
      });
      const transcricao = await tx.material.create({
        data: {
          userId,
          tipo: 'audio',
          titulo: 'Aula gravada: busca binária',
          subjectId: algoritmos!.id,
          nomeArquivoOriginal: 'aula-busca-binaria.mp3',
          duracaoSeg: 1800,
          textoCompleto:
            'A busca binária só funciona em listas ordenadas. A cada passo comparamos o valor procurado com o elemento do meio e descartamos metade da lista. Por isso a complexidade é logarítmica, muito melhor que a busca linear em listas grandes.',
        },
      });

      // Um trecho por material (os textos acima têm menos de 1.500 caracteres). A coluna tsv é gerada pelo banco.
      await tx.materialChunk.createMany({
        data: [normalizacao, osi, transcricao].map((material) => ({
          userId,
          materialId: material.id,
          ordem: 0,
          texto: material.textoCompleto,
        })),
      });

      await tx.summary.create({
        data: {
          userId,
          materialId: normalizacao.id,
          titulo: 'Resumo: normalização',
          resumo: 'A normalização reduz a redundância das tabelas por meio de formas normais sucessivas.',
          pontosChave: [
            '1FN: valores atômicos',
            '2FN: sem dependência parcial da chave',
            '3FN: sem dependência transitiva',
          ],
          perguntasRevisao: ['Qual anomalia a normalização evita?', 'O que diferencia a 2FN da 3FN?'],
        },
      });
    });
    console.log('Seed concluído: 3 matérias, 6 tarefas, 3 sessões de foco, 3 materiais e 1 resumo.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
