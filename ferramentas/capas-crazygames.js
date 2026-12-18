// Gera as 3 capas que o CrazyGames pede: npm run capas-crazygames
// Saída em divulgacao/: crazygames-1920x1080.png (deitada), crazygames-800x1200.png (em pé)
// e crazygames-800x800.png (quadrada).
// Regras (docs.crazygames.com/requirements/game-covers): só o nome do jogo como texto,
// sem "New"/"Play", sem ícones, sem bordas, mesma arte nas três para o jogo ser reconhecido.
// Como funciona: usa a arte da capa do jogo (divulgacao/capa-1024.png, de npm run capa),
// estende o espaço em volta dela e escreve o nome com letra grossa e brilho.
const fs = require('fs');
const path = require('path');
const { abrirJogo, esperarCena } = require('../tests/ajuda/navegador');

const PASTA = path.join(__dirname, '..', 'divulgacao');
const FORMATOS = [
  { nome: 'crazygames-1920x1080.png', l: 1920, a: 1080 },
  { nome: 'crazygames-800x1200.png', l: 800, a: 1200 },
  { nome: 'crazygames-800x800.png', l: 800, a: 800 }
];

async function gerar() {
  if (!fs.existsSync(path.join(PASTA, 'capa-1024.png'))) throw new Error('falta divulgacao/capa-1024.png: rode npm run capa antes');
  const j = await abrirJogo();
  try {
    await esperarCena(j.pagina, 'Hangar');
    const saidas = [];
    for (const f of FORMATOS) {
      const png = await j.pagina.evaluate(async (L, A) => {
        const arte = new Image();
        arte.src = '/divulgacao/capa-1024.png';
        await arte.decode();
        await document.fonts.load('80px "Archivo Black"');
        const c = document.createElement('canvas'); c.width = L; c.height = A;
        const g = c.getContext('2d');
        let semente = 11;
        const rnd = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; };

        // 1) espaço de fundo (mesmas cores da arte) com estrelas
        const fundo = g.createLinearGradient(0, 0, 0, A);
        fundo.addColorStop(0, '#12052b'); fundo.addColorStop(0.55, '#0b1033'); fundo.addColorStop(1, '#050816');
        g.fillStyle = fundo; g.fillRect(0, 0, L, A);
        for (let i = 0; i < (L * A) / 4000; i++) {
          const r = rnd() < 0.08 ? 2.4 : 1.3;
          g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`; g.fillRect(rnd() * L, rnd() * A, r, r);
        }

        // 2) a arte, com as bordas sumindo no espaço (sem emenda visível)
        const deitada = L > A, emPe = A > L, quadrada = L === A;
        // a arte é quadrada: deitada = à direita; em pé = embaixo; quadrada = um pouco menor e
        // mais baixa, para o nome caber em cima sem cobrir os olhos da entidade
        const lado = deitada ? A : quadrada ? Math.round(L * 0.86) : L;
        const ax = deitada ? L - lado : quadrada ? Math.round((L - lado) / 2) : 0;
        const ay = (emPe || quadrada) ? A - lado : 0;
        const ac = document.createElement('canvas'); ac.width = lado; ac.height = lado;
        const ag = ac.getContext('2d');
        ag.drawImage(arte, 0, 0, lado, lado);
        ag.globalCompositeOperation = 'destination-out';
        const borda = (x0, y0, x1, y1) => {
          const gr = ag.createLinearGradient(x0, y0, x1, y1);
          gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          ag.fillStyle = gr; ag.fillRect(0, 0, lado, lado);
        };
        if (deitada) borda(0, 0, lado * 0.45, 0);
        if (emPe || quadrada) borda(0, 0, 0, lado * 0.3);
        if (quadrada) { borda(0, 0, lado * 0.12, 0); borda(lado, 0, lado * 0.88, 0); }
        g.drawImage(ac, ax, ay);

        // 3) faixa escura atrás do nome, para ler bem em qualquer tamanho
        const sombra = deitada ? g.createLinearGradient(0, 0, L * 0.55, 0) : g.createLinearGradient(0, 0, 0, A * (emPe ? 0.42 : 0.34));
        sombra.addColorStop(0, 'rgba(5,8,22,0.85)'); sombra.addColorStop(1, 'rgba(5,8,22,0)');
        g.fillStyle = sombra; g.fillRect(0, 0, L, A);

        // 4) o nome do jogo: STAR HUNTER (amarelo) e SURVIVORS (ciano), com contorno e brilho
        const texto = (t, x, y, tam, cor, brilho) => {
          g.font = `${tam}px "Archivo Black", "Arial Black", sans-serif`;
          g.textAlign = deitada ? 'left' : 'center'; g.textBaseline = 'middle';
          g.lineJoin = 'round';
          g.shadowColor = brilho; g.shadowBlur = tam * 0.45;
          g.strokeStyle = '#1e0b3a'; g.lineWidth = tam * 0.16; g.strokeText(t, x, y);
          g.shadowBlur = 0;
          g.fillStyle = cor; g.fillText(t, x, y);
          // reflexo claro na metade de cima das letras
          g.save(); g.beginPath(); g.rect(0, y - tam * 0.6, L, tam * 0.45); g.clip();
          g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillText(t, x, y); g.restore();
        };
        if (deitada) {
          texto('STAR HUNTER', 90, A * 0.40, 128, '#fde047', 'rgba(250,204,21,0.9)');
          texto('SURVIVORS', 96, A * 0.40 + 150, 118, '#67e8f9', 'rgba(34,211,238,0.9)');
        } else {
          const tam = L * (emPe ? 0.118 : 0.1);
          const y0 = emPe ? A * 0.13 : A * 0.1;
          texto('STAR HUNTER', L / 2, y0, tam, '#fde047', 'rgba(250,204,21,0.9)');
          texto('SURVIVORS', L / 2, y0 + tam * 1.15, tam * 0.95, '#67e8f9', 'rgba(34,211,238,0.9)');
        }
        return c.toDataURL('image/png');
      }, f.l, f.a);
      const saida = path.join(PASTA, f.nome);
      fs.writeFileSync(saida, Buffer.from(png.split(',')[1], 'base64'));
      saidas.push(saida);
    }
    if (j.erros.length) throw new Error('erros no jogo: ' + j.erros.join('; '));
    return saidas;
  } finally { await j.fechar(); }
}

if (require.main === module) gerar().then((s) => console.log('Capas prontas:\n' + s.join('\n'))).catch((e) => { console.error(e); process.exit(1); });
module.exports = { gerar };
