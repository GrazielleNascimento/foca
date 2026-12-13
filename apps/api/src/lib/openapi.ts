import { z } from 'zod';

type Metodo = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface RespostaDoc {
  descricao: string;
  /** Schema Zod do corpo da resposta (opcional: ex. 204 não tem corpo). */
  schema?: z.ZodType;
  /** Tipo de um corpo binário, no lugar do schema (ex.: 'audio/wav'). */
  binario?: string;
}

export interface RotaDoc {
  metodo: Metodo;
  /** Caminho como no Express, sem o prefixo /api/v1 (ex.: '/tasks/:id'). */
  caminho: string;
  resumo: string;
  /** Agrupa as rotas na interface (ex.: 'Tarefas'). */
  tag: string;
  /** true para rota atrás do requireAuth (mostra o cadeado e a resposta 401). */
  privada?: boolean;
  /** z.object com os parâmetros do caminho (ex.: { id }). */
  parametros?: z.ZodObject;
  /** z.object com a consulta (?x=y). */
  consulta?: z.ZodObject;
  corpo?: z.ZodType;
  /** Respostas por status. O erro padrão ({ error: { code, message } }) é acrescentado sozinho. */
  respostas: Record<number, RespostaDoc>;
}

type Esquema = Record<string, unknown>;

const esquemaDe = (schema: z.ZodType, io: 'input' | 'output'): Esquema => {
  const esquema = z.toJSONSchema(schema, { io, unrepresentable: 'any' }) as Esquema;
  delete esquema.$schema;
  return esquema;
};

const ERRO_PADRAO = { $ref: '#/components/schemas/Erro' };

/**
 * Registro das rotas documentadas (OpenAPI 3.1). Cada módulo descreve as suas rotas com os MESMOS
 * schemas Zod que usa para validar, então a documentação não se afasta do código:
 *
 *   docs.registrar({ metodo: 'post', caminho: '/tasks', resumo: 'Cria uma tarefa', tag: 'Tarefas',
 *     privada: true, corpo: criarTarefaSchema, respostas: { 201: { descricao: 'Criada', schema: tarefaSchema } } });
 *
 * A interface fica em /api/v1/docs e o JSON em /api/v1/openapi.json.
 */
export class DocsRegistry {
  private readonly rotas: RotaDoc[] = [];

  registrar(rota: RotaDoc): void {
    const repetida = this.rotas.some((r) => r.metodo === rota.metodo && r.caminho === rota.caminho);
    if (repetida) throw new Error(`Rota já documentada: ${rota.metodo.toUpperCase()} ${rota.caminho}`);
    this.rotas.push(rota);
  }

  gerar(info: { titulo: string; versao: string; descricao?: string }): Esquema {
    const paths: Record<string, Record<string, unknown>> = {};
    for (const rota of this.rotas) {
      const caminho = rota.caminho.replace(/:(\w+)/g, '{$1}');
      paths[caminho] ??= {};
      paths[caminho][rota.metodo] = this.operacao(rota);
    }
    return {
      openapi: '3.1.0',
      info: { title: info.titulo, version: info.versao, description: info.descricao },
      servers: [{ url: '/api/v1' }],
      paths,
      components: {
        securitySchemes: {
          sessao: {
            type: 'apiKey',
            in: 'cookie',
            name: 'better-auth.session_token',
            description:
              'Cookie de sessão do Better Auth, definido pelo login em /auth/sign-in/email (em produção o nome ganha o prefixo __Secure-).',
          },
        },
        schemas: {
          Erro: {
            type: 'object',
            required: ['error'],
            properties: {
              error: {
                type: 'object',
                required: ['code', 'message'],
                properties: { code: { type: 'string', example: 'NOT_FOUND' }, message: { type: 'string' } },
              },
            },
          },
        },
      },
    };
  }

  private operacao(rota: RotaDoc): Esquema {
    const parametros = [...this.parametrosDe(rota.parametros, 'path'), ...this.parametrosDe(rota.consulta, 'query')];
    const respostas: Record<string, unknown> = {};
    for (const [status, r] of Object.entries(rota.respostas)) {
      let content: Esquema | undefined;
      if (r.schema) content = { 'application/json': { schema: esquemaDe(r.schema, 'output') } };
      else if (r.binario) content = { [r.binario]: { schema: { type: 'string', format: 'binary' } } };
      // Erro declarado sem schema (ex.: 503) usa o erro padrão.
      else if (Number(status) >= 400) content = { 'application/json': { schema: ERRO_PADRAO } };
      respostas[status] = { description: r.descricao, ...(content ? { content } : {}) };
    }
    const erro = (descricao: string) => ({
      description: descricao,
      content: { 'application/json': { schema: ERRO_PADRAO } },
    });
    if (rota.privada) respostas['401'] ??= erro('Sem sessão válida.');
    if (rota.corpo || rota.parametros || rota.consulta) respostas['400'] ??= erro('Dados inválidos.');
    if (rota.parametros) respostas['404'] ??= erro('Não encontrado (inclui recurso de outro usuário).');
    respostas['429'] ??= erro('Limite de requisições excedido.');
    respostas['500'] ??= erro('Erro interno.');

    return {
      summary: rota.resumo,
      tags: [rota.tag],
      ...(rota.privada ? { security: [{ sessao: [] }] } : {}),
      ...(parametros.length > 0 ? { parameters: parametros } : {}),
      ...(rota.corpo
        ? {
            requestBody: {
              required: true,
              content: { 'application/json': { schema: esquemaDe(rota.corpo, 'input') } },
            },
          }
        : {}),
      responses: respostas,
    };
  }

  private parametrosDe(schema: z.ZodObject | undefined, onde: 'path' | 'query') {
    if (!schema) return [];
    return Object.entries(schema.shape).map(([nome, campo]) => ({
      name: nome,
      in: onde,
      required: onde === 'path' || !(campo as z.ZodType).safeParse(undefined).success,
      schema: esquemaDe(campo as z.ZodType, 'input'),
    }));
  }
}

/** Registro único da API: os módulos importam `docs` e registram as rotas ao carregar. */
export const docs = new DocsRegistry();
