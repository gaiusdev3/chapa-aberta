import { estado } from './estado.js';
import { pecasDoModulo, encostarNaParede, encaixarVizinhos } from '../core/projeto.js';

export function ehAlto(m) { return Number(m.params.elevacao || 0) >= 900; }

/** Coloca o módulo com o centro no ponto, encostando na parede mais próxima. */
export function posicionar(m, alvo, livre, projeto = estado.projeto) {
  const dim = pecasDoModulo(m, projeto.config).dim;
  if (!livre) {
    const r = encostarNaParede(projeto.planta, m, dim, alvo.x, alvo.z, 350);
    if (r) {
      Object.assign(m, { x: r.x, z: r.z, rot: r.rot });
      // ajusta a posição ao longo da parede para seguir o mouse
      encaixarVizinhos(projeto, m, dim);
      return;
    }
  }
  const t = (m.rot || 0) * Math.PI / 180;
  const ox = (dim.w / 2) * Math.cos(t) + (dim.d / 2) * Math.sin(t);
  const oz = -(dim.w / 2) * Math.sin(t) + (dim.d / 2) * Math.cos(t);
  m.x = Math.round(alvo.x - ox); m.z = Math.round(alvo.z - oz);
}

