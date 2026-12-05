/** Simula a resposta de matchMedia: corresponde ou não à consulta. O jsdom não tem matchMedia. */
export function criarListaDeMidia(consulta: string, corresponde: boolean): MediaQueryList {
  return {
    matches: corresponde,
    media: consulta,
    onchange: null,
    // A interface MediaQueryList ainda exige os métodos antigos. Eles são só preenchidos, nunca usados.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    addListener: () => undefined,
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  };
}
