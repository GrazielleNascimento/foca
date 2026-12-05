-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('pendente', 'em_andamento', 'concluida');

-- CreateEnum
CREATE TYPE "MaterialTipo" AS ENUM ('texto', 'pdf', 'audio');

-- CreateEnum
CREATE TYPE "OrigemTipo" AS ENUM ('resumo', 'material', 'texto');

-- CreateEnum
CREATE TYPE "EstiloAudio" AS ENUM ('calmo', 'animado');

-- CreateEnum
CREATE TYPE "UsoTipo" AS ENUM ('resumo', 'planejador', 'conteudos', 'segundos_transcricao', 'caracteres_tts');

-- CreateEnum
CREATE TYPE "Agente" AS ENUM ('planejador', 'conteudos');

-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('running', 'completed', 'awaiting_confirmation', 'tool_errors', 'max_iterations', 'failed');

-- CreateEnum
CREATE TYPE "ProposalStatus" AS ENUM ('pendente', 'aplicada', 'rejeitada');

-- CreateTable
CREATE TABLE "Subject" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "criadaEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Subject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Task" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "subjectId" TEXT,
    "prazo" TIMESTAMPTZ(3),
    "dataPlanejada" TIMESTAMPTZ(3),
    "duracaoEstimadaMin" INTEGER,
    "status" "TaskStatus" NOT NULL DEFAULT 'pendente',
    "criadaEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadaEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FocusSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "iniciadaEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "encerradaEm" TIMESTAMPTZ(3),
    "segundosEfetivos" INTEGER NOT NULL DEFAULT 0,
    "distracoes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FocusSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Material" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tipo" "MaterialTipo" NOT NULL,
    "titulo" TEXT NOT NULL,
    "subjectId" TEXT,
    "textoCompleto" TEXT NOT NULL,
    "nomeArquivoOriginal" TEXT,
    "paginas" INTEGER,
    "duracaoSeg" INTEGER,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaterialChunk" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "texto" TEXT NOT NULL,
    -- Editado à mão (o Prisma trata tsvector como Unsupported): coluna GERADA pelo banco,
    -- sempre em dia com "texto". O índice GIN abaixo é criado pelo Prisma a partir do schema.
    "tsv" tsvector GENERATED ALWAYS AS (to_tsvector('portuguese', "texto")) STORED,

    CONSTRAINT "MaterialChunk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Summary" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "resumo" TEXT NOT NULL,
    "pontosChave" TEXT[],
    "perguntasRevisao" TEXT[],
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Summary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AudioScript" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "origemTipo" "OrigemTipo" NOT NULL,
    "origemId" TEXT,
    "textoFinal" TEXT NOT NULL,
    "estilo" "EstiloAudio" NOT NULL DEFAULT 'calmo',
    "caracteres" INTEGER NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AudioScript_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoScript" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "origemTipo" "OrigemTipo" NOT NULL,
    "origemId" TEXT,
    "titulo" TEXT NOT NULL,
    "cenas" JSONB NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VideoScript_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiUsage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tipo" "UsoTipo" NOT NULL,
    "dia" DATE NOT NULL,
    "quantidade" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AiUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentRun" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agente" "Agente" NOT NULL,
    "mensagem" TEXT NOT NULL,
    "status" "RunStatus" NOT NULL DEFAULT 'running',
    "iteracoes" INTEGER NOT NULL DEFAULT 0,
    "tokensEntrada" INTEGER NOT NULL DEFAULT 0,
    "tokensSaida" INTEGER NOT NULL DEFAULT 0,
    "latenciaMs" INTEGER NOT NULL DEFAULT 0,
    "custoEstimadoUsd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "modelo" TEXT NOT NULL,
    "versaoPrompt" TEXT NOT NULL,
    "resposta" TEXT,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalizadoEm" TIMESTAMPTZ(3),

    CONSTRAINT "AgentRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ToolCall" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "iteracao" INTEGER NOT NULL,
    "tool" TEXT NOT NULL,
    "argumentos" JSONB NOT NULL,
    "resultado" JSONB,
    "erro" JSONB,
    "duracaoMs" INTEGER NOT NULL DEFAULT 0,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ToolCall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanProposal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "explicacao" TEXT NOT NULL,
    "itens" JSONB NOT NULL,
    "status" "ProposalStatus" NOT NULL DEFAULT 'pendente',
    "criadaEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decididaEm" TIMESTAMPTZ(3),

    CONSTRAINT "PlanProposal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Subject_userId_idx" ON "Subject"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Subject_userId_nome_key" ON "Subject"("userId", "nome");

-- CreateIndex
CREATE INDEX "Task_userId_idx" ON "Task"("userId");

-- CreateIndex
CREATE INDEX "Task_userId_dataPlanejada_idx" ON "Task"("userId", "dataPlanejada");

-- CreateIndex
CREATE INDEX "Task_userId_prazo_idx" ON "Task"("userId", "prazo");

-- CreateIndex
CREATE INDEX "Task_userId_status_idx" ON "Task"("userId", "status");

-- CreateIndex
CREATE INDEX "FocusSession_userId_idx" ON "FocusSession"("userId");

-- CreateIndex
CREATE INDEX "FocusSession_userId_iniciadaEm_idx" ON "FocusSession"("userId", "iniciadaEm");

-- CreateIndex
CREATE INDEX "Material_userId_idx" ON "Material"("userId");

-- CreateIndex
CREATE INDEX "Material_userId_criadoEm_idx" ON "Material"("userId", "criadoEm");

-- CreateIndex
CREATE INDEX "MaterialChunk_userId_idx" ON "MaterialChunk"("userId");

-- CreateIndex
CREATE INDEX "MaterialChunk_tsv_idx" ON "MaterialChunk" USING GIN ("tsv");

-- CreateIndex
CREATE UNIQUE INDEX "MaterialChunk_materialId_ordem_key" ON "MaterialChunk"("materialId", "ordem");

-- CreateIndex
CREATE INDEX "Summary_userId_idx" ON "Summary"("userId");

-- CreateIndex
CREATE INDEX "Summary_userId_materialId_idx" ON "Summary"("userId", "materialId");

-- CreateIndex
CREATE INDEX "AudioScript_userId_idx" ON "AudioScript"("userId");

-- CreateIndex
CREATE INDEX "VideoScript_userId_idx" ON "VideoScript"("userId");

-- CreateIndex
CREATE INDEX "AiUsage_userId_idx" ON "AiUsage"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AiUsage_userId_tipo_dia_key" ON "AiUsage"("userId", "tipo", "dia");

-- CreateIndex
CREATE INDEX "AgentRun_userId_idx" ON "AgentRun"("userId");

-- CreateIndex
CREATE INDEX "AgentRun_userId_criadoEm_idx" ON "AgentRun"("userId", "criadoEm");

-- CreateIndex
CREATE INDEX "AgentRun_criadoEm_idx" ON "AgentRun"("criadoEm");

-- CreateIndex
CREATE INDEX "ToolCall_userId_idx" ON "ToolCall"("userId");

-- CreateIndex
CREATE INDEX "ToolCall_runId_idx" ON "ToolCall"("runId");

-- CreateIndex
CREATE INDEX "PlanProposal_userId_idx" ON "PlanProposal"("userId");

-- CreateIndex
CREATE INDEX "PlanProposal_runId_idx" ON "PlanProposal"("runId");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Material" ADD CONSTRAINT "Material_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialChunk" ADD CONSTRAINT "MaterialChunk_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Summary" ADD CONSTRAINT "Summary_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolCall" ADD CONSTRAINT "ToolCall_runId_fkey" FOREIGN KEY ("runId") REFERENCES "AgentRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanProposal" ADD CONSTRAINT "PlanProposal_runId_fkey" FOREIGN KEY ("runId") REFERENCES "AgentRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

