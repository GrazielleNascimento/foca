import { z } from 'zod';

const vazioParaUndefined = (valor: unknown) => (valor === '' ? undefined : valor);
const opcional = <T extends z.ZodType>(schema: T) => z.preprocess(vazioParaUndefined, schema.optional());

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    WEB_ORIGIN: z.url().default('http://localhost:5173'),
    // Obrigatórias só em produção até o banco (ANI-02) e a autenticação (ANI-05) existirem.
    DATABASE_URL: opcional(z.string().min(1)),
    BETTER_AUTH_SECRET: opcional(z.string().min(1)),
    BETTER_AUTH_URL: opcional(z.url()),
    // Monitoramento de erros (plano gratuito do Sentry). Sem valor, o envio fica desligado.
    SENTRY_DSN: opcional(z.url()),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    for (const chave of ['DATABASE_URL', 'BETTER_AUTH_SECRET', 'BETTER_AUTH_URL'] as const) {
      if (!env[chave]) {
        ctx.addIssue({ code: 'custom', path: [chave], message: 'obrigatória em produção' });
      }
    }
    if (env.BETTER_AUTH_SECRET && env.BETTER_AUTH_SECRET.length < 32) {
      ctx.addIssue({ code: 'custom', path: ['BETTER_AUTH_SECRET'], message: 'precisa ter ao menos 32 caracteres em produção' });
    }
  });

export type Config = z.infer<typeof envSchema>;

/**
 * Valida as variáveis de ambiente. Recebe o objeto por parâmetro (em vez de ler process.env)
 * para os testes montarem a própria configuração. Lança Error listando as variáveis inválidas,
 * sem imprimir valores (podem ser segredos).
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const resultado = envSchema.safeParse(env);
  if (!resultado.success) {
    const problemas = resultado.error.issues
      .map((issue) => `- ${issue.path.join('.') || '(env)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Variáveis de ambiente inválidas:\n${problemas}`);
  }
  return resultado.data;
}
