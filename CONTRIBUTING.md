# Contribuindo

1. Rode `npm test` antes de abrir o PR. A lógica fica em `src/core/` e não pode depender do DOM.
2. Novo modelo pronto: acrescente em `src/core/modelos.js`. O teste "todos os modelos geram peças sem erro" já cobre o básico; se o modelo tiver uma regra nova, escreva um teste com as medidas esperadas.
3. Nova regra construtiva (outra ferragem, outro tipo de frente): em `src/core/gerador.js`, mantendo medidas em mm, peças com `box` 3D e furos em coordenadas da peça (x ao longo do comprimento, y a partir da borda C1, na face A).
4. Textos da interface em português do Brasil.
5. Sem dependências de build: o app precisa continuar abrindo com um servidor estático qualquer.
