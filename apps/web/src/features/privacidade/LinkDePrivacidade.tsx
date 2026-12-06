import { cn } from '@/lib/utils';
import { URL_DA_POLITICA } from './textos';

interface PropsLinkDePrivacidade {
  className?: string;
}

/** Link para a política de privacidade. Abre em outra aba para não perder o que a pessoa está fazendo. */
export function LinkDePrivacidade({ className }: PropsLinkDePrivacidade) {
  return (
    <a
      href={URL_DA_POLITICA}
      target="_blank"
      rel="noopener noreferrer"
      className={cn('text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground', className)}
    >
      Política de privacidade
    </a>
  );
}
