# Chapa Aberta

Projeto de móveis planejados em MDF, de graça e de código aberto, direto no navegador.
Você desenha o ambiente, encaixa módulos prontos (balcões, aéreos, torres, gabinetes de banheiro…),
ajusta as medidas e sai com **lista de corte, plano de corte otimizado, ferragens, orçamento,
visualização 3D e arquivos para a CNC**.

> Feito para quem vai montar os próprios móveis ou para o marceneiro que não quer pagar licença
> para tirar uma lista de corte. Não substitui a conferência das medidas no local.

**[Abrir o app online](https://gaiusdev3.github.io/chapa-aberta/)** · [exemplo de cozinha](https://gaiusdev3.github.io/chapa-aberta/?exemplo=cozinha) · [exemplo de banheiro](https://gaiusdev3.github.io/chapa-aberta/?exemplo=banheiro)

![Maquete com catálogo e inspetor](docs/img/projeto.png)

| Andar dentro do ambiente | Planta técnica |
|---|---|
| ![Andar](docs/img/andar.png) | ![Planta](docs/img/planta.png) |

## O que ele faz

| | |
|---|---|
| **Planta** | Paredes, portas, janelas, passagens e rebaixo de teto em mm. Gera ambiente retangular ou importa um levantamento (`medidas.json`). |
| **Módulos paramétricos** | Cada módulo é uma caixa com laterais, base, topo ou travessas, fundo, prateleiras e uma pilha de **frentes** (porta, gaveta, basculante, nicho, aberto). Mudou a largura? Todas as peças, folgas e ferragens se recalculam. |
| **Biblioteca pronta** | Cozinha: balcões de 1/2 portas, gaveta + porta, gaveteiros de 3 e 4 gavetas, balcão de pia sem fundo (MDF RU), cooktop + forno, aéreos, basculante, escorredor, nicho, torre forno + micro, despenseiro, vassoureiro. Banheiro: gabinete suspenso de portas ou gavetas, espelheira, armário sobre o vaso, nicho. Avulsos: lateral de acabamento, prateleira, tamponamento e “espaço reservado” (geladeira, fogão, máquina). |
| **Layout** | Clique no modelo do catálogo e depois no ambiente (na maquete 3D ou na planta): ele **encosta sozinho na parede** mais próxima, de costas para ela, e encaixa na ponta do vizinho; se cair em cima de outro móvel, vai para a ponta livre. Arraste para mover, gire (R), duplique (Ctrl+D). |
| **Conferência** | Avisa módulo dentro da parede, módulos sobrepostos, aéreo cobrindo janela, móvel na frente de porta e móvel passando do teto ou do rebaixo. |
| **Maquete, Andar e Planta** | Maquete isométrica com sombras e corte a 1,35 m; modo **Andar** em primeira pessoa (WASD, minimapa, “ir para” cada ambiente) com colisão em paredes e móveis; planta técnica com cotas até as paredes. Aceita o **modelo 3D do imóvel (.glb)** como ambiente — pisos, louças, bancadas e esquadrias reais — ou gera o ambiente a partir das paredes. |
| **Lista de corte** | Agrupada por material, com comprimento no sentido do veio, fitas de borda (C1 C2 L1 L2) e furação. Exporta CSV no formato das lojas de corte. |
| **Plano de corte** | Otimizador de guilhotina com espessura de serra, refilo e respeito ao veio. Testa 20 estratégias e fica com a que usa menos chapas. Mostra aproveitamento, fitas, furos e sobras. |
| **CNC** | DXF por chapa (R12, abre em qualquer CAM) com camadas `CORTE_P15`, `FURO_D35_P13`, `FURO_D15_P12,5`, `FURO_D5_P10`, `ETIQUETA`. G-code **experimental** com troca de broca, bolsão do caneco e contorno externo em passes. |
| **Ferragens e orçamento** | Dobradiças (2 a 5 por porta conforme a altura), corrediças pelo comprimento que cabe, pistão, puxadores, pés, minifix, cavilhas, suportes de prateleira, pendurais. Preços editáveis. |
| **FreeCAD** | Exporta uma macro que recria todas as peças como `Part::Box`, compatível com a bancada [Woodworking](https://github.com/dprojects/Woodworking) para vistas, cotas e furação. |

![Plano de corte](docs/img/plano-de-corte.png)

## Como rodar no seu computador

Precisa só do [Node.js 18+](https://nodejs.org) (não tem dependências para instalar).

```bash
git clone https://github.com/gaiusdev3/chapa-aberta.git
cd chapa-aberta
node servidor.mjs        # abre http://localhost:5178
```

No Windows dá para dar dois cliques em `iniciar.bat`. Também funciona com qualquer servidor
estático (`python -m http.server`); só não abre direto pelo `file://`.

O projeto é salvo sozinho no navegador. **Exportar → Projeto (.json)** baixa o arquivo e o ícone da
pasta abre de novo (ou importa um levantamento `medidas.json`).

### Projeto que se salva sozinho no disco

Coloque o projeto em `meus-projetos/` (fica fora do Git) e abra com:

```bash
node servidor.mjs --abrir meus-projetos/minha-casa.chapa-aberta.json
```

Toda alteração é gravada nesse arquivo (o topo mostra “Salvo em meus-projetos/…”). Se o projeto
tiver `"ambiente3d": { "url": "minha-casa.glb", "origemMm": [x, z] }`, o .glb ao lado dele vira o
ambiente da maquete e do modo Andar. Também dá para carregar um .glb em **Imóvel** (ícone da casa).

Nos módulos **Espaço reservado** (geladeira, fogão, máquina…) dá para escolher o .glb do
eletrodoméstico no painel da direita: ele é copiado para a pasta do projeto e esticado para as
medidas informadas (L × A × P). “Virar a frente 90°” corrige modelos que vêm de lado.

## Convenções

* Tudo em **milímetros**. Na planta, X cresce para a direita e Z para baixo (vista de cima).
* Profundidade do módulo = caixa com fundo, **sem** a espessura das portas. Altura da caixa não inclui os pés.
* Frentes sobrepostas com folga externa de 1,5 mm e 3 mm entre frentes (editável em Configurações).
* Na peça, **comprimento** é o sentido do veio. Fitas: C1/C2 são as bordas do comprimento, L1/L2 as da largura.
* Furos de face são exportados na **face A** (face interna das laterais e portas, face de cima da base). Furos de topo (cavilha e corpo do minifix) ficam para a furadeira e são só contados.
* Chapa padrão 2750 × 1850 mm, serra 4 mm, refilo 10 mm.

## Levantamento do imóvel (`medidas.json`)

O importador aceita um JSON com paredes como retângulos em centímetros:

```json
{
  "pe_direito_cm": 257.5,
  "paredes": [{ "id": "M01", "nome": "Fundo", "retangulo_cm": [-12, -12, 312, 0] }],
  "portas":  [{ "id": "P01", "nome": "Entrada", "retangulo_cm": [3, -12, 87, 0], "altura_cm": 212.5 }],
  "janelas": [{ "id": "J01", "nome": "Sala", "retangulo_cm": [67, 467, 236, 479], "altura_cm": 111, "peitoril_cm": 114 }],
  "passagens": [],
  "pisos_cm": { "Cozinha": [[0, 0, 300, 240]] },
  "rebaixo": { "pe_direito_cm": 237.5, "retangulos_cm": [[0, 0, 300, 40]] }
}
```

Pela linha de comando: `node tools/importar-levantamento.mjs medidas.json meu.chapa-aberta.json "Meu apê"`.

## Estrutura

```
index.html, css/, assets/     interface
src/core/                     lógica sem DOM (testada com node --test)
  gerador.js                  módulos paramétricos → peças, furos, ferragens
  modelos.js                  biblioteca de modelos prontos
  projeto.js                  planta, posicionamento, encostar na parede, conferência, importação
  nesting.js                  otimizador do plano de corte
  lista.js                    lista de corte, fitas, ferragens, orçamento, CSV
  cnc.js                      DXF e G-code
  freecad.js                  macro do FreeCAD
src/ui/                       planta 2D (SVG), 3D (three.js), painéis
vendor/three/                 three.js r187 (MIT), sem CDN: funciona offline
exemplos/                     projetos de exemplo (?exemplo=cozinha)
tools/                        scripts de linha de comando
meus-projetos/                seus projetos locais (ignorado pelo Git)
```

## Testes

```bash
npm test
```

Cobrem medidas dos módulos, peças dentro do volume, furos dentro das peças, plano de corte sem
sobreposição e dentro da chapa (com serra e refilo), veio, rotação sem espelhar a furação,
encostar na parede, conferência de colisões, importação de levantamento e validade do DXF/G-code.

## Limitações conhecidas

* Sem módulo de canto em L (canto cego/giratório) por enquanto: use um balcão + tamponamento.
* O G-code é experimental, sem tabs e sem otimização de percurso. Prefira importar o DXF no seu CAM e **simule sempre**.
* As medidas de furação (caneco a 22,5 mm, tambor do minifix a 24 mm) variam por fabricante: confira e ajuste em Configurações.
* Preços são referência de dezembro/2026 e mudam muito por região.

## Contribuindo

Issues e pull requests são bem-vindos. Ideias que ajudam muito: módulo de canto, catálogo de
chapas e ferragens de fabricantes brasileiros, etiquetas em PDF, exportação para seccionadora
(CSV de Corte Certo / Optimik) e cotas na vista 3D. Veja [CONTRIBUTING.md](CONTRIBUTING.md).

## Licença

[MIT](LICENSE). three.js © autores do three.js, MIT ([vendor/three/LICENSE](vendor/three/LICENSE)).
Inspirado no fluxo de trabalho dos softwares de móveis planejados e na bancada
[Woodworking para FreeCAD](https://github.com/dprojects/Woodworking) (MIT), com a qual o
Chapa Aberta conversa pela exportação de macro.
