import { z } from 'zod';
import { docs } from '../../lib/openapi.js';

// As rotas do Better Auth não passam pelos nossos controllers; aqui só descrevemos o contrato para a documentação.
const usuario = z.object({ id: z.string(), name: z.string(), email: z.string(), emailVerified: z.boolean() });

docs.registrar({
  metodo: 'post',
  caminho: '/auth/sign-up/email',
  resumo: 'Cadastra uma conta e abre a sessão (cookie)',
  tag: 'Autenticação',
  corpo: z.object({ name: z.string(), email: z.email(), password: z.string().min(8).max(128) }),
  respostas: {
    200: { descricao: 'Conta criada e sessão aberta.', schema: z.object({ user: usuario }) },
    422: { descricao: 'E-mail já cadastrado.' },
  },
});
docs.registrar({
  metodo: 'post',
  caminho: '/auth/sign-in/email',
  resumo: 'Entra com e-mail e senha',
  tag: 'Autenticação',
  corpo: z.object({ email: z.email(), password: z.string() }),
  respostas: {
    200: { descricao: 'Sessão aberta.', schema: z.object({ user: usuario }) },
    401: { descricao: 'E-mail ou senha incorretos.' },
  },
});
docs.registrar({
  metodo: 'post',
  caminho: '/auth/sign-out',
  resumo: 'Encerra a sessão',
  tag: 'Autenticação',
  privada: true,
  respostas: { 200: { descricao: 'Sessão encerrada.' } },
});
docs.registrar({
  metodo: 'get',
  caminho: '/auth/get-session',
  resumo: 'Lê a sessão atual',
  tag: 'Autenticação',
  respostas: { 200: { descricao: 'Sessão e usuário, ou null sem sessão.' } },
});
