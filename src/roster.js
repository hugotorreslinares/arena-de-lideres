// Roster de líderes: datos, modelos y poderes (sátiras ficticias de figuras públicas).
export const LEADERS = [
  {
    id: 'trump', name: 'Donald T.', title: 'El Constructor', color: '#e05252',
    model: 'xbot', tint: 0xa03a48, scale: 1.07, bulk: 1.14, speed: 4.9, hp: 115,
    q: { name: 'Muro Dorado', desc: 'Levanta un muro-escudo frontal que bloquea disparos durante 4 s.', cd: 14 },
    e: { name: 'Trato Imposible', desc: 'Invulnerable 4 s y cura 40 de salud.' },
    quote: '“Nadie construye muros como yo.”'
  },
  {
    id: 'putin', name: 'Vladimir P.', title: 'El Estratega', color: '#8a9478',
    model: 'soldier', tint: 0x9aa58a, scale: 1.0, bulk: 1.0, speed: 5.5, hp: 100,
    q: { name: 'Movimiento Estratégico', desc: 'Teletransporte corto hacia adelante para flanquear.', cd: 9 },
    e: { name: 'Escarcha', desc: 'Ralentiza 45% a los enemigos cercanos durante 4 s.' },
    quote: '“La paciencia es un arma.”'
  },
  {
    id: 'xi', name: 'Xi J.', title: 'El Planificador', color: '#5a7fbf',
    model: 'soldier', tint: 0x7188b5, scale: 0.98, bulk: 1.0, speed: 5.2, hp: 105,
    q: { name: 'Plan Quinquenal', desc: '+35% velocidad y −25% daño recibido durante 5 s.', cd: 16 },
    e: { name: 'Dragón Rojo', desc: 'Cadencia ×2 y daño +50% durante 6 s.' },
    quote: '“Todo según el plan.”'
  },
  {
    id: 'macron', name: 'Emmanuel M.', title: 'El Orador', color: '#6f9fe0',
    model: 'xbot', tint: 0x4a6fa5, scale: 0.96, bulk: 1.0, speed: 5.6, hp: 95,
    q: { name: 'Oratoria', desc: 'Confunde a los enemigos cercanos: peor puntería y −20% velocidad (4 s).', cd: 13 },
    e: { name: 'Discurso', desc: 'Ralentiza 50% a todos los enemigos durante 4 s.' },
    quote: '“La palabra convence más que el ruido.”'
  },
  {
    id: 'lula', name: 'Lula', title: 'El Rally', color: '#d9a441',
    model: 'soldier', tint: 0xc9a97e, scale: 1.03, bulk: 1.05, speed: 5.1, hp: 110,
    q: { name: 'Rally Popular', desc: 'Cura 35 de salud y +20% velocidad durante 4 s.', cd: 15 },
    e: { name: 'La Multitud', desc: 'Cura 50 y escudo temporal de 50 puntos.' },
    quote: '“Nadie llega solo.”'
  },
  {
    id: 'sheinbaum', name: 'Claudia S.', title: 'La Científica', color: '#3fb8a5',
    model: 'xbot', tint: 0x3f8f87, scale: 0.94, bulk: 0.98, speed: 5.7, hp: 95,
    q: { name: 'Veto EMP', desc: 'Desarma al enemigo más cercano durante 2,5 s.', cd: 12 },
    e: { name: 'Pulso Solar', desc: '45 de daño en radio de 10 m y desarme de 2 s.' },
    quote: '“Con los datos por delante.”'
  }
];
