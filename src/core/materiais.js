// Catálogo padrão de chapas, fitas de borda e ferragens.
// Os preços são apenas referência (dez/2026, Brasil). Ajuste em Configurações
// com os valores da sua região: o orçamento usa o que estiver no projeto.

export const CHAPAS_PADRAO = [
  { id: 'mdf15-branco', nome: 'MDF 15 mm Branco TX', espessura: 15, comprimento: 2750, largura: 1850, veio: false, preco: 289, cor: '#f1f0ec', fita: 'fita-branca-22' },
  { id: 'mdf18-branco', nome: 'MDF 18 mm Branco TX', espessura: 18, comprimento: 2750, largura: 1850, veio: false, preco: 339, cor: '#f1f0ec', fita: 'fita-branca-22' },
  { id: 'mdf15-ru', nome: 'MDF 15 mm RU Branco (resistente à umidade)', espessura: 15, comprimento: 2750, largura: 1850, veio: false, preco: 349, cor: '#eef0ea', fita: 'fita-branca-22' },
  { id: 'mdf15-amadeirado', nome: 'MDF 15 mm Amadeirado (Freijó)', espessura: 15, comprimento: 2750, largura: 1850, veio: true, preco: 379, cor: '#b88a5a', fita: 'fita-freijo-22' },
  { id: 'mdf18-amadeirado', nome: 'MDF 18 mm Amadeirado (Freijó)', espessura: 18, comprimento: 2750, largura: 1850, veio: true, preco: 429, cor: '#b88a5a', fita: 'fita-freijo-22' },
  { id: 'mdf18-azul', nome: 'MDF 18 mm Azul Marinho', espessura: 18, comprimento: 2750, largura: 1850, veio: false, preco: 469, cor: '#1f2d4a', fita: 'fita-azul-22' },
  { id: 'mdf15-azul', nome: 'MDF 15 mm Azul Marinho', espessura: 15, comprimento: 2750, largura: 1850, veio: false, preco: 419, cor: '#1f2d4a', fita: 'fita-azul-22' },
  { id: 'mdf15-grafite', nome: 'MDF 15 mm Grafite', espessura: 15, comprimento: 2750, largura: 1850, veio: false, preco: 359, cor: '#4a4d52', fita: 'fita-grafite-22' },
  { id: 'mdf6-branco', nome: 'MDF 6 mm Branco (fundos)', espessura: 6, comprimento: 2750, largura: 1850, veio: false, preco: 139, cor: '#e9e7e1', fita: null },
  { id: 'hdf3-branco', nome: 'HDF 3 mm Branco (fundos)', espessura: 3, comprimento: 2750, largura: 1850, veio: false, preco: 79, cor: '#e9e7e1', fita: null },
];

export const FITAS_PADRAO = [
  { id: 'fita-branca-22', nome: 'Fita de borda PVC Branca 22 mm', preco: 1.1 },
  { id: 'fita-freijo-22', nome: 'Fita de borda PVC Freijó 22 mm', preco: 1.6 },
  { id: 'fita-azul-22', nome: 'Fita de borda PVC Azul Marinho 22 mm', preco: 1.8 },
  { id: 'fita-grafite-22', nome: 'Fita de borda PVC Grafite 22 mm', preco: 1.4 },
];

export const FERRAGENS_PADRAO = {
  'dobradica-35': { nome: 'Dobradiça caneco 35 mm com amortecedor', un: 'un', preco: 9.5 },
  'pistao-gas': { nome: 'Pistão a gás 80N (porta basculante)', un: 'un', preco: 17 },
  'corredica-250': { nome: 'Corrediça telescópica 250 mm', un: 'par', preco: 29 },
  'corredica-300': { nome: 'Corrediça telescópica 300 mm', un: 'par', preco: 32 },
  'corredica-350': { nome: 'Corrediça telescópica 350 mm', un: 'par', preco: 35 },
  'corredica-400': { nome: 'Corrediça telescópica 400 mm', un: 'par', preco: 38 },
  'corredica-450': { nome: 'Corrediça telescópica 450 mm', un: 'par', preco: 41 },
  'corredica-500': { nome: 'Corrediça telescópica 500 mm', un: 'par', preco: 45 },
  'corredica-550': { nome: 'Corrediça telescópica 550 mm', un: 'par', preco: 49 },
  'puxador-perfil': { nome: 'Puxador perfil de alumínio', un: 'm', preco: 48 },
  'puxador-barra-128': { nome: 'Puxador barra 128 mm', un: 'un', preco: 14 },
  'puxador-barra-128-dourado': { nome: 'Puxador barra 128 mm dourado', un: 'un', preco: 32 },
  'puxador-concha-champanhe': { nome: 'Puxador concha 96 mm champanhe', un: 'un', preco: 24 },
  'puxador-concha-dourado': { nome: 'Puxador concha 96 mm dourado', un: 'un', preco: 24 },
  'puxador-concha-inox': { nome: 'Puxador concha 96 mm inox', un: 'un', preco: 18 },
  'puxador-botao-dourado': { nome: 'Puxador botão dourado', un: 'un', preco: 14 },
  'puxador-botao-champanhe': { nome: 'Puxador botão champanhe', un: 'un', preco: 14 },
  'puxador-botao': { nome: 'Puxador botão', un: 'un', preco: 6 },
  'pe-regulavel': { nome: 'Pé regulável plástico 100–150 mm', un: 'un', preco: 3.8 },
  'clip-rodape': { nome: 'Clip de rodapé para pé regulável', un: 'un', preco: 0.9 },
  'minifix-15': { nome: 'Minifix 15 mm com pino', un: 'un', preco: 0.95 },
  'cavilha-8x30': { nome: 'Cavilha 8×30 mm', un: 'un', preco: 0.08 },
  'suporte-prateleira': { nome: 'Suporte de prateleira (pino 5 mm)', un: 'un', preco: 0.25 },
  'pendural-aereo': { nome: 'Pendural para armário aéreo (par)', un: 'par', preco: 22 },
  'cantoneira-l': { nome: 'Cantoneira L reforçada (móvel suspenso)', un: 'un', preco: 4.5 },
  'parafuso-bucha-8': { nome: 'Parafuso 5×50 + bucha 8 (fixação na parede)', un: 'un', preco: 0.6 },
  'parafuso-3,5x14': { nome: 'Parafuso 3,5×14 (fundo e ferragens)', un: 'un', preco: 0.05 },
  'parafuso-4x40': { nome: 'Parafuso 4×40 (montagem)', un: 'un', preco: 0.12 },
};

export const PADROES_CONSTRUTIVOS = {
  folgaExterna: 1.5,        // folga das frentes nas bordas externas do móvel (mm)
  folgaEntreFrentes: 3,     // folga entre portas e gavetas vizinhas (mm)
  recuoPrateleira: 20,      // recuo da prateleira em relação à frente da caixa (mm)
  folgaCorredica: 12.7,     // espaço lateral ocupado por cada corrediça telescópica (mm)
  corredicas: [250, 300, 350, 400, 450, 500, 550],
  alturaTravessa: 100,      // largura das travessas de balcão (mm)
  folgaAlturaGaveta: 45,    // frente da gaveta menos altura da caixa da gaveta (mm)
  folgaFundoGaveta: 10,     // espaço atrás da corrediça (mm)
  dobradica: { diam: 35, prof: 13, distBorda: 22.5, distPonta: 100 },
  pinoPrateleira: { diam: 5, prof: 10, distBorda: 37 },
  minifix: { tamborDiam: 15, tamborProf: 12.5, tamborDistPonta: 24, pinoDiam: 5, pinoProf: 11, distBorda: 37 },
  puxador: { tipo: 'perfil', entreFuros: 128, diam: 5, distBorda: 40, acabamento: 'inox' },
};

export function indexar(lista) {
  const m = {};
  for (const x of lista) m[x.id] = x;
  return m;
}
