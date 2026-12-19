// Biblioteca de modelos prontos. Cada modelo é só um conjunto de parâmetros
// para o gerador; o usuário altera qualquer medida depois de inserir.
// Medidas em mm. "frentes" vai de cima para baixo; altura '*' divide o que sobra.

const BALCAO = { tipo: 'caixa', altura: 720, profundidade: 550, rodape: 100, topo: 'travessas', fundo: true, elevacao: 0 };
const AEREO = { tipo: 'caixa', altura: 700, profundidade: 350, rodape: 0, topo: 'inteiro', fundo: true, aereo: true, elevacao: 1500 };
const SUSPENSO = { tipo: 'caixa', rodape: 0, topo: 'travessas', fundo: false, suspenso: true, fixacao: 'parede' };

export const CATEGORIAS = ['Cozinha · balcões', 'Cozinha · aéreos', 'Cozinha · torres', 'Banheiro', 'Avulsos'];

export const MODELOS = [
  // Balcões
  { id: 'balcao-2-portas', categoria: 'Cozinha · balcões', nome: 'Balcão 2 portas', params: { ...BALCAO, largura: 800, prateleiras: 1, frentes: [{ tipo: 'porta', altura: '*', portas: 2 }] } },
  { id: 'balcao-1-porta', categoria: 'Cozinha · balcões', nome: 'Balcão 1 porta', params: { ...BALCAO, largura: 400, prateleiras: 1, frentes: [{ tipo: 'porta', altura: '*', portas: 1, lado: 'esq' }] } },
  { id: 'balcao-gaveta-porta', categoria: 'Cozinha · balcões', nome: 'Balcão gaveta + porta', params: { ...BALCAO, largura: 600, prateleiras: 1, frentes: [{ tipo: 'gaveta', altura: 150 }, { tipo: 'porta', altura: '*', portas: 1, lado: 'esq' }] } },
  { id: 'balcao-gaveteiro-3', categoria: 'Cozinha · balcões', nome: 'Gaveteiro 3 gavetas', params: { ...BALCAO, largura: 500, prateleiras: 0, frentes: [{ tipo: 'gaveta', altura: 150 }, { tipo: 'gaveta', altura: '*' }, { tipo: 'gaveta', altura: '*' }] } },
  { id: 'balcao-gaveteiro-4', categoria: 'Cozinha · balcões', nome: 'Gaveteiro 4 gavetas', params: { ...BALCAO, largura: 400, prateleiras: 0, frentes: [{ tipo: 'gaveta', altura: 120 }, { tipo: 'gaveta', altura: 150 }, { tipo: 'gaveta', altura: '*' }, { tipo: 'gaveta', altura: '*' }] } },
  { id: 'balcao-pia', categoria: 'Cozinha · balcões', nome: 'Balcão de pia (sem fundo)', params: { ...BALCAO, largura: 1200, fundo: false, prateleiras: 0, frentes: [{ tipo: 'porta', altura: '*', portas: 2 }], materiais: { caixa: 'mdf15-ru' }, observacao: 'Balcão de pia: caixa em MDF RU e sem fundo para a hidráulica. A cuba e o tampo de pedra ficam com o marmorista.' } },
  { id: 'balcao-canto-cego', categoria: 'Cozinha · balcões', nome: 'Balcão de canto (L)', params: { ...BALCAO, largura: 1000, prateleiras: 1, frentes: [{ tipo: 'porta', altura: '*', portas: 1, lado: 'dir', cego: 600, ladoCego: 'esq' }], observacao: 'Canto do L: a faixa fixa fica escondida atrás do outro braço. Ajuste “canto cego” para a profundidade do outro braço + 35 mm.' } },
  { id: 'balcao-cooktop', categoria: 'Cozinha · balcões', nome: 'Balcão cooktop + forno embutido', params: { ...BALCAO, largura: 600, prateleiras: 0, frentes: [{ tipo: 'nicho', altura: 560 }, { tipo: 'gaveta', altura: '*' }], observacao: 'Nicho para forno de embutir: confira a medida de embutir do manual do forno e a ventilação.' } },
  // Aéreos
  { id: 'aereo-2-portas', categoria: 'Cozinha · aéreos', nome: 'Aéreo 2 portas', params: { ...AEREO, largura: 800, prateleiras: 1, frentes: [{ tipo: 'porta', altura: '*', portas: 2 }] } },
  { id: 'aereo-1-porta', categoria: 'Cozinha · aéreos', nome: 'Aéreo 1 porta', params: { ...AEREO, largura: 400, prateleiras: 1, frentes: [{ tipo: 'porta', altura: '*', portas: 1, lado: 'esq' }] } },
  { id: 'aereo-basculante', categoria: 'Cozinha · aéreos', nome: 'Aéreo basculante', params: { ...AEREO, largura: 800, altura: 350, prateleiras: 0, elevacao: 1850, frentes: [{ tipo: 'basculante', altura: '*' }] } },
  { id: 'aereo-escorredor', categoria: 'Cozinha · aéreos', nome: 'Aéreo escorredor (sem fundo)', params: { ...AEREO, largura: 800, fundo: false, prateleiras: 1, frentes: [{ tipo: 'porta', altura: '*', portas: 2 }], materiais: { caixa: 'mdf15-ru' }, observacao: 'Instale o escorredor de inox no vão; caixa em MDF RU.' } },
  { id: 'aereo-nicho', categoria: 'Cozinha · aéreos', nome: 'Nicho aberto', params: { ...AEREO, largura: 600, altura: 300, profundidade: 300, prateleiras: 0, frentes: [{ tipo: 'nicho', altura: '*' }] } },
  // Torres
  { id: 'torre-forno-micro', categoria: 'Cozinha · torres', nome: 'Torre forno + micro-ondas', params: { ...BALCAO, topo: 'inteiro', largura: 600, altura: 2100, prateleiras: 1, frentes: [{ tipo: 'porta', altura: '*', portas: 1, lado: 'esq' }, { tipo: 'nicho', altura: 400 }, { tipo: 'nicho', altura: 600 }, { tipo: 'gaveta', altura: 200 }], observacao: 'Confira a medida de embutir do forno e do micro-ondas e deixe ventilação atrás.' } },
  { id: 'despenseiro', categoria: 'Cozinha · torres', nome: 'Despenseiro 2 portas', params: { ...BALCAO, topo: 'inteiro', largura: 600, altura: 2100, prateleiras: 4, frentes: [{ tipo: 'porta', altura: 500, portas: 2 }, { tipo: 'porta', altura: '*', portas: 2 }] } },
  { id: 'armario-vassoureiro', categoria: 'Cozinha · torres', nome: 'Vassoureiro / área de serviço', params: { ...BALCAO, topo: 'inteiro', largura: 450, altura: 2100, profundidade: 450, prateleiras: 2, frentes: [{ tipo: 'porta', altura: '*', portas: 1, lado: 'dir' }] } },
  // Banheiro
  { id: 'gabinete-banheiro-portas', categoria: 'Banheiro', nome: 'Gabinete suspenso 2 portas', params: { ...SUSPENSO, largura: 800, altura: 500, profundidade: 450, elevacao: 350, prateleiras: 0, frentes: [{ tipo: 'porta', altura: '*', portas: 2 }], materiais: { caixa: 'mdf15-ru', frente: 'mdf15-ru' }, observacao: 'Gabinete de banheiro: MDF RU, sem fundo para o sifão. Topo de pedra/cuba com o marmorista.' } },
  { id: 'gabinete-banheiro-gavetas', categoria: 'Banheiro', nome: 'Gabinete suspenso 2 gavetas', params: { ...SUSPENSO, largura: 600, altura: 500, profundidade: 450, elevacao: 350, prateleiras: 0, frentes: [{ tipo: 'gaveta', altura: '*' }, { tipo: 'gaveta', altura: '*' }], materiais: { caixa: 'mdf15-ru', frente: 'mdf15-ru' }, observacao: 'Gaveta superior precisa de recorte em U para o sifão: marque na montagem.' } },
  { id: 'espelheira', categoria: 'Banheiro', nome: 'Espelheira (armário com espelho)', params: { ...AEREO, largura: 600, altura: 700, profundidade: 150, elevacao: 1150, prateleiras: 2, frentes: [{ tipo: 'porta', altura: '*', portas: 1, lado: 'esq' }], materiais: { caixa: 'mdf15-ru', frente: 'mdf15-ru' }, padroes: { puxador: { tipo: 'cava', entreFuros: 128, diam: 5, distBorda: 40 } }, observacao: 'Espelho de 4 mm colado na porta (vidraceiro): porta menos 3 mm em cada lado.' } },
  { id: 'armario-sobre-vaso', categoria: 'Banheiro', nome: 'Armário sobre o vaso', params: { ...AEREO, largura: 600, altura: 600, profundidade: 250, elevacao: 1500, prateleiras: 1, frentes: [{ tipo: 'porta', altura: '*', portas: 2 }], materiais: { caixa: 'mdf15-ru', frente: 'mdf15-ru' } } },
  { id: 'nicho-banheiro', categoria: 'Banheiro', nome: 'Nicho aberto (banheiro)', params: { ...AEREO, largura: 400, altura: 300, profundidade: 150, elevacao: 1500, prateleiras: 0, frentes: [{ tipo: 'nicho', altura: '*' }], materiais: { caixa: 'mdf15-ru' } } },
  // Tampos
  { id: 'tampo-porcelanato', categoria: 'Avulsos', nome: 'Bancada de porcelanato', params: { tipo: 'tampo', largura: 1200, profundidade: 600, altura: 30, elevacao: 870, nomeMaterial: 'Bancada de porcelanato branco', cor: '#f3f2ee' } },
  // Avulsos
  { id: 'painel-acabamento', categoria: 'Avulsos', nome: 'Lateral de acabamento', params: { tipo: 'painel', orientacao: 'lateral', largura: 18, altura: 870, profundidade: 580, elevacao: 0, papel: 'frente', nomePeca: 'Lateral de acabamento' } },
  { id: 'prateleira-avulsa', categoria: 'Avulsos', nome: 'Prateleira de parede', params: { tipo: 'painel', orientacao: 'horizontal', largura: 800, altura: 18, profundidade: 250, elevacao: 1500, papel: 'frente', nomePeca: 'Prateleira', fixacao: 'parede', observacao: 'Prateleira de parede: use suporte invisível ou mão-francesa.' } },
  { id: 'tamponamento', categoria: 'Avulsos', nome: 'Painel / tamponamento', params: { tipo: 'painel', orientacao: 'frontal', largura: 600, altura: 700, profundidade: 18, elevacao: 0, papel: 'frente', nomePeca: 'Painel' } },
  { id: 'espaco-geladeira', categoria: 'Avulsos', nome: 'Espaço reservado (geladeira, fogão…)', params: { tipo: 'espaco', largura: 700, altura: 1800, profundidade: 700, elevacao: 0, rotulo: 'Geladeira', observacao: 'Espaço reservado, sem peças.' } },
];

export function modeloPorId(id) {
  return MODELOS.find((m) => m.id === id);
}
