/** Cria elementos sem innerHTML: textos vindos de jogadores nunca viram HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  // `style` aceita texto CSS (o navegador converte na atribuição).
  props: Partial<Omit<HTMLElementTagNameMap[K], 'style'>> & { style?: string } = {},
  ...filhos: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const no = Object.assign(document.createElement(tag), props);
  no.append(...filhos);
  return no;
}

export const app = () => document.getElementById('app')!;
