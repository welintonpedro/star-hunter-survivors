// =====================================================
// CENA 2: HANGAR
// =====================================================
const MENU_INICIAL = { mostrado: false };
class HangarScene extends Phaser.Scene {
  constructor() { super('Hangar'); }
  create() {
    this.cameras.main.setBackgroundColor('#070b1a');
    this.stars = this.add.tileSprite(0, 0, W, H, 'stars_far').setOrigin(0).setAlpha(0.6);
    this.items = [];
    this.build();
    this.time.addEvent({ delay: 10000, loop: true, callback: () => writeSave(SAVE) });
    this.showSaveWarning();
    aplicarPrefs(this.game);
    tocarMusica(this, 'menu');   // música de fundo do hangar (src/musica.js)
    // menu principal só quando o jogo abre (voltar de uma partida cai direto no hangar)
    if (!MENU_INICIAL.mostrado) { MENU_INICIAL.mostrado = true; abrirMenuPrincipal(this); }
  }
  // Aviso sobre o save (sem localStorage ou save corrompido), só na primeira vez
  showSaveWarning() {
    if (!AVISO_SAVE.texto || AVISO_SAVE.mostrado) return;
    AVISO_SAVE.mostrado = true;
    const bg = this.add.rectangle(W / 2, H - 15, W - 40, 24, 0x7f1d1d, 0.92).setStrokeStyle(2, 0xfca5a5).setDepth(50);
    const txt = this.add.text(W / 2, H - 15, tx(AVISO_SAVE.texto), {
      fontFamily: 'Arial', fontSize: '14px', color: '#fee2e2'
    }).setOrigin(0.5).setDepth(51);
    this.time.delayedCall(9000, () => { bg.destroy(); txt.destroy(); });
  }
  update(t, dt) { this.stars.tilePositionY -= dt * 0.01; }
  keep(o) { this.items.push(o); return o; }
  // Hangar desenhado para todas as idades (RN-89): menos texto, mais desenhos.
  // Cada nave é um cartão grande com a nave num pedestal da cor da galáxia, barrinhas
  // com desenhos no lugar de números e um botão grande de JOGAR. Embaixo, as melhorias
  // em cartões com ícone, nível e preço com moeda. Tudo posicionado a partir de W/H.
  build() {
    this.items.forEach((i) => i.destroy());
    this.items = [];
    const k = (o) => this.keep(o);
    // ---------- topo: título e créditos ----------
    k(this.add.text(W / 2, 30, 'STAR HUNTER SURVIVORS', {
      fontFamily: 'Arial Black, Arial', fontSize: '30px', color: '#fde047', stroke: '#7c2d12', strokeThickness: 6
    }).setOrigin(0.5));
    const credTxt = this.add.text(0, 70, fmt(SAVE.credits), { fontFamily: 'Arial Black, Arial', fontSize: '22px', color: '#fef3c7' }).setOrigin(0, 0.5).setDepth(1);
    const larguraCred = credTxt.width + 50;
    k(this.add.rectangle(W / 2, 70, larguraCred + 16, 36, 0x422006, 0.95).setStrokeStyle(3, 0xfacc15));
    k(this.add.image(W / 2 - larguraCred / 2 + 16, 70, 'ic_moeda').setDisplaySize(28, 28).setDepth(1));
    k(credTxt.setX(W / 2 - larguraCred / 2 + 38));
    // ---------- botões dos cantos: desenho + nome ----------
    const nCq = CONQUISTAS.filter((c) => SAVE.conquistas[c.id]).length;
    const botaoIcone = (x, y, icone, rotulo, onClick, cor, borda, larg) => {
      // texto continua no centro do botão (os testes clicam pelo centro); o desenho fica à esquerda
      const b = makeButton(this, x, y, larg || 190, 40, rotulo, onClick, { size: 14, color: cor, stroke: borda });
      k(b);
      const ic = k(this.add.image(x - (larg || 190) / 2 + 20, y, icone).setDisplaySize(26, 26));
      b.bg.on('pointerover', () => ic.setScale(ic.scaleX * 1.15)).on('pointerout', () => ic.setDisplaySize(26, 26));
      return b;
    };
    botaoIcone(104, 28, 'ic_livro', tx('CÓDEX'), () => abrirCodex(this), 0x312e81, 0x818cf8);
    // o texto de CONQUISTAS fica centrado no botão (os testes clicam pelo centro)
    const bCq = makeButton(this, 104, 74, 190, 40, tx('CONQUISTAS') + ' ' + nCq + '/' + CONQUISTAS.length, () => abrirConquistas(this), { size: 13, color: 0x14532d, stroke: 0x4ade80 });
    k(bCq); k(this.add.image(104 - 95 + 18, 74, 'ic_trofeu').setDisplaySize(22, 22));
    botaoIcone(W - 104, 28, 'ic_menu', tx('MENU'), () => abrirMenuPrincipal(this), 0x1e3a8a, 0x60a5fa);
    botaoIcone(W - 110, 74, 'ic_engrenagem', tx('CONFIGURAÇÕES'), () => abrirConfiguracoes(this), 0x1e3a8a, 0x60a5fa, 204);
    if (MODO_TESTE) k(makeButton(this, 92, H - 22, 150, 28, 'PRÓLOGO (teste)', () => this.scene.start('Game', { modo: 'prologo' }), { size: 12, color: 0x450a0a, stroke: 0xf87171 }));

    // ---------- cartões das naves ----------
    const sobra = Math.max(0, H - 540);   // tablet: espaço extra dividido entre os blocos
    const cy = 238 + sobra * 0.3, CW = 262, CH = 268;
    const barras = (x, y, icone, n, cor) => {   // ícone + 5 quadradinhos (quanto mais cheios, melhor)
      k(this.add.image(x, y, icone).setDisplaySize(20, 20));
      for (let p = 0; p < 5; p++) k(this.add.rectangle(x + 20 + p * 15, y, 12, 12, p < n ? cor : 0x1e293b).setStrokeStyle(1, p < n ? 0xffffff : 0x334155, p < n ? 0.5 : 1));
    };
    const nota = (v, a, b) => Math.max(1, Math.min(5, Math.round(1 + 4 * (v - a) / (b - a))));
    SHIPS.forEach((s, i) => {
      const x = W / 2 + (i - 1) * (CW + 16), y = cy;
      const owned = !!SAVE.owned[s.id];
      const gal = GALAXIES[s.galaxy], corGal = gal.starTint;
      const prevCleared = s.galaxy === 0 || SAVE.cleared[s.galaxy - 1];
      const podeComprar = !owned && prevCleared;
      // cartão com faixa de cima na cor da galáxia
      k(this.add.rectangle(x, y, CW, CH, 0x0f172a, 0.95).setStrokeStyle(3, owned ? corGal : 0x334155));
      k(this.add.rectangle(x, y - CH / 2 + 50, CW - 6, 94, corGal, owned ? 0.22 : 0.08));
      // pedestal brilhante e a nave grande
      k(this.add.ellipse(x, y - CH / 2 + 78, 120, 26, corGal, owned ? 0.45 : 0.15));
      const nave = k(this.add.image(x, y - CH / 2 + 50, 'ship_' + s.id).setScale(1.7));
      if (owned) this.tweens.add({ targets: nave, y: nave.y - 6, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      else { nave.setTint(0x334155); k(this.add.image(x, y - CH / 2 + 50, 'cadeado').setScale(2.2)); }
      // poder exclusivo: ícone no canto
      k(this.add.rectangle(x + CW / 2 - 28, y - CH / 2 + 26, 40, 40, 0x422006).setStrokeStyle(2, 0xfacc15));
      k(this.add.image(x + CW / 2 - 28, y - CH / 2 + 26, iconeDe(s.start)).setDisplaySize(32, 32));
      // nome e galáxia (etiqueta colorida)
      k(this.add.text(x, y - 22, s.name, { fontFamily: 'Arial Black, Arial', fontSize: '22px', color: '#ffffff', stroke: '#000000', strokeThickness: 4 }).setOrigin(0.5));
      const conq = !!SAVE.cleared[s.galaxy];
      const etq = this.add.text(x, y + 6, (conq ? '★ ' : '') + gal.name, { fontFamily: 'Arial', fontSize: '12px', color: '#0f172a', fontStyle: 'bold' }).setOrigin(0.5).setDepth(1);
      k(this.add.rectangle(x, y + 6, etq.width + 18, 20, conq ? 0x86efac : corGal, 0.9));
      k(etq);
      // atributos em barrinhas com desenho: vida, velocidade e poder de fogo.
      // Poder de fogo = dano ÷ recarga (dano por segundo): separado em duas barras, a Rigel
      // parecia fraca, mas ela atira tão rápido que tem o maior poder de fogo das três.
      barras(x - 112, y + 30, 'ic_vida', nota(s.hp, 60, 180), 0xef4444);
      barras(x + 8, y + 30, 'ic_vel', nota(s.speed, 160, 260), 0x22d3ee);
      barras(x - 52, y + 52, 'ic_dano', nota(s.dmgMult / s.cdMult, 0.85, 1.25), 0xfb923c);
      // poder (nome da arma inicial)
      k(this.add.text(x, y + 74, tx('Poder: {nome}', { nome: WEAPONS[s.start].name }), { fontFamily: 'Arial', fontSize: '12px', color: '#fde68a', fontStyle: 'bold' }).setOrigin(0.5));
      // botão grande
      const by = y + CH / 2 - 26;
      if (owned) {
        const b = makeButton(this, x, by, 200, 42, tx('JOGAR'), () => abrirEscolhaDeModo(this, i), { color: 0x16a34a, stroke: 0xbbf7d0, size: 22 });
        k(b); b.txt.setFontFamily('Arial Black, Arial');
        k(this.add.image(x - 74, by, 'ic_jogar').setDisplaySize(22, 22));
        // a primeira nave pulsa para o jogador novo saber onde tocar
        if (i === 0 && SAVE.stats.tempoTotal === 0) this.tweens.add({ targets: [b.bg, b.txt], scale: 1.07, duration: 600, yoyo: true, repeat: -1 });
      } else if (podeComprar) {
        const pode = SAVE.credits >= s.cost;
        const b = makeButton(this, x, by, 200, 42, tx('COMPRAR') + '  ' + fmt(s.cost), () => {
          SAVE.credits -= s.cost; SAVE.owned[s.id] = true; writeSave(SAVE); this.build();
        }, { disabled: !pode, color: 0x854d0e, stroke: 0xfacc15, size: 16 });
        k(b); k(this.add.image(x - 84, by, 'ic_moeda').setDisplaySize(22, 22));
      } else {
        k(makeButton(this, x, by, 220, 42, tx('Sobreviva 30 min em') + '\n' + GALAXIES[s.galaxy - 1].name, () => {}, { disabled: true, size: 12 }));
      }
    });

    // ---------- melhorias permanentes ----------
    const my = cy + CH / 2 + 30 + sobra * 0.2;
    k(this.add.text(W / 2, my, '▲ ' + tx('MELHORIAS PERMANENTES') + ' ▲', { fontFamily: 'Arial Black, Arial', fontSize: '15px', color: '#fde047' }).setOrigin(0.5));
    const icones = { dmg: 'ic_dano', hp: 'ic_escudo', rate: 'ic_gelo', magnet: 'magnetItem' };
    const UW = 196, UH = 74, uy = my + 22 + UH / 2;
    META_UPGRADES.forEach((u, i) => {
      const lvl = SAVE.meta[u.id] || 0, cost = metaCost(u, lvl), pode = SAVE.credits >= cost;
      const x = W / 2 + (i - (META_UPGRADES.length - 1) / 2) * (UW + 12);
      const fundo = k(this.add.rectangle(x, uy, UW, UH, pode ? 0x172554 : 0x111827, 0.95).setStrokeStyle(2, pode ? 0x60a5fa : 0x374151));
      k(this.add.image(x - UW / 2 + 28, uy - 8, icones[u.id] || 'ic_mais').setDisplaySize(36, 36).setAlpha(pode ? 1 : 0.6));
      k(this.add.text(x - UW / 2 + 28, uy + 22, tx('Nv {n}', { n: lvl }), { fontFamily: 'Arial', fontSize: '11px', color: '#93c5fd', fontStyle: 'bold' }).setOrigin(0.5));
      k(this.add.text(x - UW / 2 + 54, uy - 22, u.name, { fontFamily: 'Arial', fontSize: '14px', color: '#ffffff', fontStyle: 'bold' }));
      k(this.add.text(x - UW / 2 + 54, uy - 4, u.desc, { fontFamily: 'Arial', fontSize: '11px', color: '#cbd5e1' }));
      // preço: moeda + número (vermelho quando não dá para comprar)
      k(this.add.image(x - UW / 2 + 62, uy + 22, 'ic_moeda').setDisplaySize(18, 18));
      k(this.add.text(x - UW / 2 + 74, uy + 22, fmt(cost), { fontFamily: 'Arial Black, Arial', fontSize: '14px', color: pode ? '#fde047' : '#f87171' }).setOrigin(0, 0.5));
      if (pode) {
        k(this.add.image(x + UW / 2 - 22, uy + 18, 'ic_mais').setDisplaySize(26, 26));
        fundo.setInteractive({ useHandCursor: true })
          .on('pointerover', () => fundo.setFillStyle(0x1e3a8a, 0.95))
          .on('pointerout', () => fundo.setFillStyle(0x172554, 0.95))
          .on('pointerdown', () => { SAVE.credits -= cost; SAVE.meta[u.id] = lvl + 1; writeSave(SAVE); tocarSom(this, 'conquista'); this.build(); });
      }
    });
  }
}

