// Imitação mínima de shared/item-preso.mjs do jogo (app.js 1.498.14): categorias de item que o Mercado prende à conta.
export const CATEGORIAS_ITEM_PRESO = ['stone'];
export function categoriaPrendeItem(categoria) { return CATEGORIAS_ITEM_PRESO.includes(categoria); }
