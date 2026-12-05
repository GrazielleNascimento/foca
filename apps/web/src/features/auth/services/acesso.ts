import { MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { clienteDeAuth } from './clienteDeAuth';

export interface DadosDeAcesso {
  email: string;
  senha: string;
}

/** Mensagens em português para os códigos do Better Auth. O texto original (em inglês) não vai para a tela. */
const MENSAGENS_POR_CODIGO: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'E-mail ou senha incorretos.',
  USER_ALREADY_EXISTS: 'Já existe uma conta com este e-mail. Entre ou use outro e-mail.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Já existe uma conta com este e-mail. Entre ou use outro e-mail.',
};

function mensagemDoErro(erro: { code?: string } | null | undefined): string | undefined {
  if (!erro) {
    return undefined;
  }
  return (erro.code && MENSAGENS_POR_CODIGO[erro.code]) ?? MENSAGEM_GENERICA;
}

async function protegido(acao: () => Promise<{ error: { code?: string } | null }>): Promise<string | undefined> {
  try {
    const { error } = await acao();
    return mensagemDoErro(error);
  } catch {
    // Falha de rede: sem detalhes técnicos na tela.
    return MENSAGEM_GENERICA;
  }
}

/** O Better Auth exige um nome; o formulário só pede e-mail e senha, então usa a parte local do e-mail. */
export function cadastrar({ email, senha }: DadosDeAcesso) {
  return protegido(() => clienteDeAuth.signUp.email({ email, password: senha, name: email.split('@')[0] ?? email }));
}

export function entrar({ email, senha }: DadosDeAcesso) {
  return protegido(() => clienteDeAuth.signIn.email({ email, password: senha }));
}

export function sair() {
  return protegido(() => clienteDeAuth.signOut());
}
