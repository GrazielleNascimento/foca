import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useReducer, useRef, useState } from 'react';
import { ErroApi, MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { encerrarSessao, iniciarSessao } from '../services/foco';
import type { SessaoDeFoco } from '../types/foco';
import { CHAVE_DO_RESUMO_DE_FOCO } from './useResumoDeHoje';

export type FaseDoTimer = 'parado' | 'iniciando' | 'rodando' | 'pausado' | 'encerrando';

/** Só redesenha a tela; a conta do tempo usa o relógio, não a quantidade de ticks. */
const INTERVALO_DE_TELA_MS = 250;

function mensagemDe(erro: unknown): string {
  return erro instanceof ErroApi ? erro.mensagem : MENSAGEM_GENERICA;
}

/**
 * Timer de foco (FOC-01 a FOC-03). O tempo efetivo é a soma dos trechos em que o timer rodou,
 * medidos por Date.now(). A aba oculta durante uma sessão ativa pausa e conta uma distração.
 */
export function useFocusTimer() {
  const cliente = useQueryClient();
  const [fase, setFase] = useState<FaseDoTimer>('parado');
  const [distracoes, setDistracoes] = useState(0);
  const [saiuDaAba, setSaiuDaAba] = useState(false);
  const [erro, setErro] = useState('');
  const [ultimaSessao, setUltimaSessao] = useState<SessaoDeFoco | null>(null);
  const [, redesenhar] = useReducer((n: number) => n + 1, 0);

  const idDaSessao = useRef<string | null>(null);
  /** Milissegundos dos trechos já encerrados. */
  const acumuladoMs = useRef(0);
  /** Início do trecho em andamento; null quando o timer não está rodando. */
  const inicioDoTrecho = useRef<number | null>(null);

  function pararTrecho() {
    if (inicioDoTrecho.current !== null) {
      acumuladoMs.current += Date.now() - inicioDoTrecho.current;
      inicioDoTrecho.current = null;
    }
  }

  function zerar() {
    idDaSessao.current = null;
    acumuladoMs.current = 0;
    inicioDoTrecho.current = null;
    setDistracoes(0);
    setSaiuDaAba(false);
    setFase('parado');
  }

  useEffect(() => {
    if (fase !== 'rodando') return;

    const intervalo = setInterval(redesenhar, INTERVALO_DE_TELA_MS);
    function aoMudarVisibilidade() {
      if (document.visibilityState !== 'hidden') return;
      pararTrecho();
      setDistracoes((n) => n + 1);
      setSaiuDaAba(true);
      setFase('pausado');
    }
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
    };
  }, [fase]);

  async function iniciar() {
    if (fase !== 'parado') return;
    setErro('');
    setUltimaSessao(null);
    setFase('iniciando');
    try {
      const sessao = await iniciarSessao();
      idDaSessao.current = sessao.id;
      // A contagem começa quando a API confirma: o início vale pelo relógio dela.
      inicioDoTrecho.current = Date.now();
      setFase('rodando');
    } catch (falha) {
      setErro(mensagemDe(falha));
      setFase('parado');
    }
  }

  function pausar() {
    if (fase !== 'rodando') return;
    pararTrecho();
    setFase('pausado');
  }

  function retomar() {
    if (fase !== 'pausado') return;
    setErro('');
    setSaiuDaAba(false);
    inicioDoTrecho.current = Date.now();
    setFase('rodando');
  }

  async function encerrar() {
    const id = idDaSessao.current;
    if ((fase !== 'rodando' && fase !== 'pausado') || id === null) return;
    // Congela o tempo antes de chamar a API: tentar de novo envia o mesmo valor.
    pararTrecho();
    setErro('');
    setFase('encerrando');
    try {
      const sessao = await encerrarSessao(id, {
        segundosEfetivos: Math.floor(acumuladoMs.current / 1000),
        distracoes,
      });
      zerar();
      setUltimaSessao(sessao);
      void cliente.invalidateQueries({ queryKey: CHAVE_DO_RESUMO_DE_FOCO });
    } catch (falha) {
      setErro(mensagemDe(falha));
      setFase('pausado');
    }
  }

  /** Limpa a tela sem salvar. A sessão aberta na API fecha com 0 quando a próxima começar (FAP-10). */
  function descartar() {
    setErro('');
    zerar();
  }

  const emAndamentoMs = inicioDoTrecho.current === null ? 0 : Date.now() - inicioDoTrecho.current;
  const segundos = Math.floor((acumuladoMs.current + emAndamentoMs) / 1000);

  return { fase, segundos, distracoes, saiuDaAba, erro, ultimaSessao, iniciar, pausar, retomar, encerrar, descartar };
}
