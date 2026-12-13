import { NoSpeechDetectedError, NotFoundError, ValidationError } from '../../lib/errors.js';
import { extrairTextoDePdf } from '../../lib/pdf.js';
import type { ArquivoEnviado } from '../../middlewares/upload.js';
import type { SttProvider } from '../../providers/stt/index.js';
import type { UsageGate } from '../usage/usage.service.js';
import type { MaterialsRepository } from './materials.repository.js';
import type {
  CriarMaterialAudioInput,
  CriarMaterialPdfInput,
  CriarMaterialTextoInput,
  MaterialCriado,
  MaterialDeAudioCriado,
  MaterialDePdfCriado,
  MaterialDetalhe,
  MaterialResumo,
  TrechoEncontrado,
} from './materials.schemas.js';
import { dividirEmTrechos } from './trechos.js';

/** Regras dos materiais. Não conhece Express nem Prisma. */
/** Dependências do áudio (MAR-03). Sem elas, o service só atende texto. */
export interface AudioDeps {
  stt: SttProvider;
  usage: UsageGate;
}

const MAX_TITULO = 200;

/** Nome do arquivo sem a extensão e sem caracteres de controle; vazio se sobrar nada. */
function semControle(nome: string): string {
  // eslint-disable-next-line no-control-regex -- remover caracteres de controle é o objetivo
  return nome.replace(/[\u0000-\u001f\u007f]/g, '').trim();
}

function tituloDoNome(nome: string): string {
  const limpo = semControle(nome);
  const semExtensao = limpo.replace(/\.[^.]*$/, '').trim();
  return semExtensao.slice(0, MAX_TITULO).trim();
}

function tituloPelaData(prefixo: string, agora = new Date()): string {
  const data = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(agora);
  return `${prefixo} de ${data}`;
}

export class MaterialsService {
  constructor(
    private readonly repository: MaterialsRepository,
    private readonly audio?: AudioDeps,
  ) {}

  async criarDeTexto(userId: string, input: CriarMaterialTextoInput): Promise<MaterialCriado> {
    const subjectId = input.subjectId ?? null;
    // Matéria de outro usuário ou inexistente: 404 antes de gravar qualquer coisa.
    if (subjectId && !(await this.repository.materiaDoUsuarioExiste(userId, subjectId))) {
      throw new NotFoundError('Matéria não encontrada.');
    }
    const material = await this.repository.criarComTrechos(userId, {
      titulo: input.titulo,
      texto: input.texto,
      subjectId,
      trechos: dividirEmTrechos(input.texto),
    });
    // A duração só existe em áudio: a resposta do texto continua com o mesmo formato da MAR-01.
    const { id, tipo, titulo, criadoEm } = material;
    return { id, tipo, titulo, subjectId: material.subjectId, criadoEm, caracteres: input.texto.length };
  }

  /**
   * Ordem (decisão 7 da spec): matéria (404), limite (429), transcrição, gravação. O upload (413/415) e os
   * campos (400) já foram conferidos antes de chegar aqui, então nada é transcrito se algo falhar antes.
   */
  async criarDeAudio(
    userId: string,
    arquivo: ArquivoEnviado,
    input: CriarMaterialAudioInput,
  ): Promise<MaterialDeAudioCriado> {
    if (!this.audio) throw new Error('MaterialsService: transcrição não configurada.');
    const { stt, usage } = this.audio;
    const subjectId = input.subjectId ?? null;
    if (subjectId && !(await this.repository.materiaDoUsuarioExiste(userId, subjectId))) {
      throw new NotFoundError('Matéria não encontrada.');
    }
    await usage.verificar(userId, 'segundos_transcricao');

    const transcricao = await stt.transcribe({
      audio: arquivo.buffer,
      mimeType: arquivo.mimeType,
      nomeArquivo: `audio.${arquivo.formato}`,
    });
    // A Groq já gastou a cota, então os segundos contam mesmo que a transcrição venha vazia ou a gravação falhe.
    const duracaoSeg = Math.ceil(transcricao.durationSec);
    await usage.registrar(userId, 'segundos_transcricao', duracaoSeg);

    const texto = transcricao.text.trim();
    if (!texto) throw new NoSpeechDetectedError();

    const titulo = input.titulo ?? (tituloDoNome(arquivo.nomeOriginal) || tituloPelaData('Áudio'));
    const material = await this.repository.criarComTrechos(userId, {
      tipo: 'audio',
      titulo,
      texto,
      subjectId,
      trechos: dividirEmTrechos(texto),
      duracaoSeg,
      nomeArquivoOriginal: semControle(arquivo.nomeOriginal).slice(0, MAX_TITULO),
    });
    return { ...material, caracteres: texto.length, duracaoSeg };
  }

  /**
   * PDF (MAT-02, MAT-03). Ordem: matéria (404), extração (400 se ilegível ou sem texto, 413 se passar de 30
   * páginas), gravação. O tamanho (413) e a assinatura %PDF (415) já foram conferidos pelo upload. O arquivo só
   * existe em memória durante a requisição; o que vai ao banco é o texto.
   */
  async criarDePdf(
    userId: string,
    arquivo: ArquivoEnviado,
    input: CriarMaterialPdfInput,
  ): Promise<MaterialDePdfCriado> {
    const subjectId = input.subjectId ?? null;
    if (subjectId && !(await this.repository.materiaDoUsuarioExiste(userId, subjectId))) {
      throw new NotFoundError('Matéria não encontrada.');
    }
    const { texto, paginas } = await extrairTextoDePdf(arquivo.buffer);

    const titulo = input.titulo ?? (tituloDoNome(arquivo.nomeOriginal) || tituloPelaData('PDF'));
    const material = await this.repository.criarComTrechos(userId, {
      tipo: 'pdf',
      titulo,
      texto,
      subjectId,
      trechos: dividirEmTrechos(texto),
      paginas,
      nomeArquivoOriginal: semControle(arquivo.nomeOriginal).slice(0, MAX_TITULO),
    });
    const { id, tipo, titulo: tituloSalvo, criadoEm } = material;
    return {
      id,
      tipo,
      titulo: tituloSalvo,
      subjectId: material.subjectId,
      criadoEm,
      caracteres: texto.length,
      paginas,
    };
  }

  listar(userId: string): Promise<MaterialResumo[]> {
    return this.repository.listar(userId);
  }

  async buscar(userId: string, id: string): Promise<MaterialDetalhe> {
    const material = await this.repository.buscarPorId(userId, id);
    // Material de outro usuário também cai aqui: 404, para não revelar que ele existe.
    if (!material) throw new NotFoundError('Material não encontrado.');
    return { ...material, caracteres: material.textoCompleto.length };
  }

  async apagar(userId: string, id: string): Promise<void> {
    if (!(await this.repository.apagar(userId, id))) throw new NotFoundError('Material não encontrado.');
  }

  /** Para a tool `listar_materiais`. `inicio` e `fim` já são instantes (fim exclusivo). */
  listarParaAgente(
    userId: string,
    filtro: { inicio?: Date; fim?: Date; tipo?: MaterialResumo['tipo']; materia?: string },
    limite: number,
  ) {
    return this.repository.listarParaAgente(userId, filtro, limite);
  }

  /** Para a tool `ler_material`: a parte `parte` (a partir de 1) do texto, em partes de `tamanhoDaParte` caracteres. */
  async lerParte(userId: string, id: string, parte: number, tamanhoDaParte: number) {
    const inicio = (parte - 1) * tamanhoDaParte + 1;
    const fatia = await this.repository.lerFatia(userId, id, inicio, tamanhoDaParte);
    // Material de outro usuário também cai aqui: NOT_FOUND.
    if (!fatia) throw new NotFoundError('Material não encontrado.');
    const totalDePartes = Math.max(1, Math.ceil(fatia.total / tamanhoDaParte));
    if (parte > totalDePartes) {
      throw new ValidationError(`O material tem ${totalDePartes} parte(s); a parte ${parte} não existe.`);
    }
    return { titulo: fatia.titulo, tipo: fatia.tipo, parte, totalDePartes, texto: fatia.texto };
  }

  /** Para a tool `buscar_nos_materiais`. Com `materialId`, o material precisa ser do usuário (senão 404). */
  async buscarTrechos(
    userId: string,
    consulta: string,
    materialId: string | undefined,
    limite: number,
  ): Promise<TrechoEncontrado[]> {
    if (materialId && !(await this.repository.existe(userId, materialId))) {
      throw new NotFoundError('Material não encontrado.');
    }
    return this.repository.buscarTrechos(userId, consulta, materialId, limite);
  }
}
