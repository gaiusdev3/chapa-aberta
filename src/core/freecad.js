// Macro do FreeCAD: recria todas as peças como Part::Box, no formato que a
// bancada Woodworking (github.com/dprojects/Woodworking) entende para a lista
// de corte, furação e vistas. Abra no FreeCAD: Macro → Macros… → executar.
import { pecasDoModulo } from './projeto.js';

const py = (s) => JSON.stringify(String(s));

export function macroFreeCAD(projeto) {
  const L = [];
  L.push('# -*- coding: utf-8 -*-');
  L.push(`# Gerado pelo Chapa Aberta - projeto ${projeto.nome.replace(/\n/g, ' ')}`);
  L.push('# Unidade: mm. Cada peça vira um Part::Box agrupado por módulo.');
  L.push('import FreeCAD as App');
  L.push('doc = App.newDocument("ChapaAberta")');
  L.push('def caixa(grupo, nome, w, d, h, px, py, pz, rot, lx, ly, lz, cor):');
  L.push('    o = doc.addObject("Part::Box", "Peca")');
  L.push('    o.Label = nome');
  L.push('    o.Length = w; o.Width = d; o.Height = h');
  L.push('    mod = App.Placement(App.Vector(px, py, pz), App.Rotation(App.Vector(0, 0, 1), rot))');
  L.push('    loc = App.Placement(App.Vector(lx, ly, lz), App.Rotation())');
  L.push('    o.Placement = mod.multiply(loc)');
  L.push('    try:');
  L.push('        o.ViewObject.ShapeColor = cor');
  L.push('    except Exception:');
  L.push('        pass');
  L.push('    grupo.addObject(o)');
  L.push('    return o');
  const cor = (hex) => { const n = parseInt(hex.slice(1), 16); return `(${((n >> 16) & 255) / 255}, ${((n >> 8) & 255) / 255}, ${(n & 255) / 255})`; };
  for (const m of projeto.modulos) {
    const g = pecasDoModulo(m, projeto.config);
    if (!g.pecas.length) continue;
    const elev = Number(m.params.elevacao || 0);
    L.push(`g = doc.addObject("App::DocumentObjectGroup", "Modulo"); g.Label = ${py(m.nome)}`);
    for (const p of g.pecas) {
      const b = p.box;
      // local (x, y para cima, z para frente) → FreeCAD (X = x, Y = -z, Z = y)
      const c = cor(projeto.config.chapas[p.material]?.cor || '#dddddd');
      L.push(`caixa(g, ${py(p.nome)}, ${b.w}, ${b.d}, ${b.h}, ${m.x}, ${-m.z}, ${elev}, ${m.rot || 0}, ${b.x}, ${-(b.z + b.d)}, ${b.y}, ${c})`);
    }
  }
  L.push('doc.recompute()');
  L.push('try:');
  L.push('    import FreeCADGui as Gui');
  L.push('    Gui.SendMsgToActiveView("ViewFit"); Gui.activeDocument().activeView().viewIsometric()');
  L.push('except Exception:');
  L.push('    pass');
  return L.join('\n') + '\n';
}
