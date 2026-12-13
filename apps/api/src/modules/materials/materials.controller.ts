import type { Request, Response } from 'express';
import { currentUser } from '../../middlewares/require-auth.js';
import { arquivoEnviado } from '../../middlewares/upload.js';
import {
  criarMaterialAudioSchema,
  criarMaterialPdfSchema,
  criarMaterialTextoSchema,
  idDoMaterialSchema,
} from './materials.schemas.js';
import type { MaterialsService } from './materials.service.js';

/** Controller fino: valida com Zod, chama o service e responde. O userId vem só de currentUser(req). */
export class MaterialsController {
  constructor(private readonly service: MaterialsService) {}

  criarDeTexto = async (req: Request, res: Response) => {
    const input = criarMaterialTextoSchema.parse(req.body);
    res.status(201).json(await this.service.criarDeTexto(currentUser(req).id, input));
  };

  /** O arquivo já foi lido e conferido pelo middleware de upload; aqui só os campos de texto e o dono. */
  criarDeAudio = async (req: Request, res: Response) => {
    const input = criarMaterialAudioSchema.parse(req.body);
    res.status(201).json(await this.service.criarDeAudio(currentUser(req).id, arquivoEnviado(req), input));
  };

  /** Mesmo caminho do áudio: o upload já conferiu o tamanho e a assinatura `%PDF-`. */
  criarDePdf = async (req: Request, res: Response) => {
    const input = criarMaterialPdfSchema.parse(req.body);
    res.status(201).json(await this.service.criarDePdf(currentUser(req).id, arquivoEnviado(req), input));
  };

  listar = async (req: Request, res: Response) => {
    res.json(await this.service.listar(currentUser(req).id));
  };

  buscar = async (req: Request, res: Response) => {
    const { id } = idDoMaterialSchema.parse(req.params);
    res.json(await this.service.buscar(currentUser(req).id, id));
  };

  apagar = async (req: Request, res: Response) => {
    const { id } = idDoMaterialSchema.parse(req.params);
    await this.service.apagar(currentUser(req).id, id);
    res.status(204).end();
  };
}
