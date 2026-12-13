/** Taxa do PCM que o Gemini TTS devolve quando o mimeType não informa outra. */
export const TAXA_PADRAO = 24_000;

/** Põe o cabeçalho WAV (RIFF, 44 bytes) na frente de um PCM de 16 bits, mono. */
export function paraWav(pcm: Buffer, taxa = TAXA_PADRAO): Buffer {
  const canais = 1;
  const bits = 16;
  const bytesPorAmostra = (canais * bits) / 8;
  const cabecalho = Buffer.alloc(44);
  cabecalho.write('RIFF', 0, 'ascii');
  cabecalho.writeUInt32LE(36 + pcm.length, 4);
  cabecalho.write('WAVE', 8, 'ascii');
  cabecalho.write('fmt ', 12, 'ascii');
  cabecalho.writeUInt32LE(16, 16); // tamanho do bloco fmt
  cabecalho.writeUInt16LE(1, 20); // PCM
  cabecalho.writeUInt16LE(canais, 22);
  cabecalho.writeUInt32LE(taxa, 24);
  cabecalho.writeUInt32LE(taxa * bytesPorAmostra, 28);
  cabecalho.writeUInt16LE(bytesPorAmostra, 32);
  cabecalho.writeUInt16LE(bits, 34);
  cabecalho.write('data', 36, 'ascii');
  cabecalho.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([cabecalho, pcm]);
}

/** Lê a taxa de um mimeType como "audio/L16;codec=pcm;rate=24000". */
export function taxaDoMimeType(mimeType: string | undefined): number {
  const taxa = Number(/rate=(\d+)/.exec(mimeType ?? '')?.[1]);
  return Number.isInteger(taxa) && taxa > 0 ? taxa : TAXA_PADRAO;
}
