// Grava os 2 vídeos de prévia que o CrazyGames pede: npm run video-crazygames
// Saída em divulgacao/: crazygames-video-1920x1080.mp4 (deitado) e crazygames-video-1080x1620.mp4 (em pé).
// Regras (docs.crazygames.com/requirements/game-covers): 15 a 20 s, sem som, até 50 MB,
// começar pela capa, sem tela preta, sem cursor, sem texto de propaganda.
//
// Como funciona: abre o jogo num navegador escondido, para o relógio do Phaser e avança o jogo
// quadro a quadro (30 por segundo), tirando uma foto de cada quadro. Assim o vídeo sai liso mesmo
// num computador lento. A nave voa em círculo, escolhe uma carta, enfrenta um chefe e o derrota.
// O vídeo em pé é o centro do vídeo deitado (onde fica a nave). O ffmpeg junta tudo.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { abrirJogo, esperarCena } = require('../tests/ajuda/navegador');

const PASTA = path.join(__dirname, '..', 'divulgacao');
const FPS = 30, SEGUNDOS = 18.5, ESCALA = 1.5;   // tela 1920×1080 fotografada em 2880×1620

async function gravarQuadros(pastaQuadros) {
  const j = await abrirJogo({ tela: { width: 1920, height: 1080, deviceScaleFactor: ESCALA } });
  const { pagina } = j;
  try {
    await esperarCena(pagina, 'Hangar');
    await pagina.evaluate(() => { mudarIdioma('en'); game.scene.getScene('Hangar').scene.start('Game', { ship: 0, modo: 'campanha' }); });
    await esperarCena(pagina, 'Game');
    await new Promise((r) => setTimeout(r, 600));
    // nave já armada (algumas cartas escolhidas) e no meio da partida, com bastante inimigo
    await pagina.evaluate(() => {
      const s = game.scene.getScene('Game');
      if (s.esconderTeclas) s.esconderTeclas();
      PREFS.ajudas = false;
      for (let i = 0; i < 7; i++) { s.gainXp(s.xpNext); while (s.modal) s.modalPick(i % 3); }
      s.elapsed = 290;
      s.__video = { t: 0 };
      game.loop.sleep();   // daqui em diante o jogo só anda quando o script mandar
      // aquecimento de 6 s sem gravar: os avisos do pulo no relógio ("ENXAME!", "SUBCHEFE...") somem
      for (let i = 0; i < 180; i++) {
        s.hp = s.mods.maxHp; if (s.modal) s.modalPick(0);
        if (i === 50) s.spawnRing();   // cercado logo de cara (o aviso some antes de gravar)
        s.__video.t += 1000 / 30; game.step(s.__video.t + 1e6, 1000 / 30);
      }
    });
    // os avisos do aquecimento ("ENXAME!", "SUBCHEFE...", nome da galáxia) somem por animações que andam
    // pelo relógio do computador, não pelo do jogo: apaga os que sobraram antes de gravar
    await pagina.evaluate(() => {
      const s = game.scene.getScene('Game');
      s.children.list.filter((o) => o.type === 'Text' && o.depth >= 160 && o.scrollFactorX === 0).forEach((o) => { s.tweens.killTweensOf(o); o.destroy(); });
      s.bannerStack = 0;
    });
    const total = Math.round(SEGUNDOS * FPS);
    for (let f = 0; f < total; f++) {
      await pagina.evaluate((f, FPS) => {
        const s = game.scene.getScene('Game'), t = f / FPS, v = s.__video;
        s.hp = s.mods.maxHp;                                   // a nave não morre no vídeo
        s.joy.active = true;                                    // voa em círculo, como um dedo no controle
        // depois que o chefe chega, a nave voa devagar em volta dele, para ele ficar na tela
        const forca = v.chefe && s.boss && s.boss.active ? 0.45 : 1;
        s.joy.dx = Math.cos(t * 0.55) * forca; s.joy.dy = Math.sin(t * 0.55) * forca;
        if (t >= 11 && !v.anel2) { v.anel2 = true; s.spawnRing(); }
        if (t >= 4.5 && !v.carta) { v.carta = true; s.gainXp(s.xpNext); }             // sobe de nível: cartas
        if (t >= 6.3 && !v.escolheu) { v.escolheu = true; if (s.modal) s.modalPick(1); }
        if (t >= 7.5 && !v.chefe) {                             // chefe entra pela beirada da tela
          v.chefe = true;
          const p0 = s.spawnPoint; s.spawnPoint = () => ({ x: s.player.x + 260, y: s.player.y - 90 }); s.spawnBoss(0); s.spawnPoint = p0;
          if (s.boss) { s.boss.hp = s.boss.maxHp = 6000; }
        }
        if (t >= 15.5 && !v.venceu && s.boss && s.boss.active) { v.venceu = true; s.damageTarget(s.boss, s.boss.hp + 1); }
        if (s.modal && !(t >= 4.5 && t < 6.3)) s.modalPick(0);  // baús e outras cartas: escolhe na hora
        v.t += 1000 / FPS;
        game.step(v.t + 1e6, 1000 / FPS);
      }, f, FPS);
      await pagina.screenshot({ path: path.join(pastaQuadros, String(f).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92 });
    }
    if (j.erros.length) throw new Error('erros no jogo: ' + j.erros.join('; '));
  } finally { await j.fechar(); }
}

function ffmpeg(args) { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' }); }

async function gerar() {
  const capaD = path.join(PASTA, 'crazygames-1920x1080.png'), capaP = path.join(PASTA, 'crazygames-800x1200.png');
  if (!fs.existsSync(capaD) || !fs.existsSync(capaP)) throw new Error('faltam as capas: rode npm run capas-crazygames antes');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'video-'));
  try {
    await gravarQuadros(tmp);
    const quadros = path.join(tmp, '%05d.jpg');
    const comum = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-an', '-movflags', '+faststart'];
    // capa por 0,7 s, depois a partida, com uma passagem suave de 0,4 s
    const filtro = (capa, corte, escala) =>
      `[0:v]scale=${escala},setsar=1,fps=${FPS},format=yuv420p[c];` +
      `[1:v]${corte}scale=${escala},setsar=1,fps=${FPS},format=yuv420p[g];` +
      '[c][g]xfade=transition=fade:duration=0.4:offset=0.7[v]';
    const saidaD = path.join(PASTA, 'crazygames-video-1920x1080.mp4');
    ffmpeg(['-loop', '1', '-t', '1.1', '-i', capaD, '-framerate', String(FPS), '-i', quadros,
      '-filter_complex', filtro(capaD, '', '1920:1080'), '-map', '[v]', ...comum, saidaD]);
    // em pé (2:3): o centro da tela deitada, onde fica a nave
    const saidaP = path.join(PASTA, 'crazygames-video-1080x1620.mp4');
    ffmpeg(['-loop', '1', '-t', '1.1', '-i', capaP, '-framerate', String(FPS), '-i', quadros,
      '-filter_complex', filtro(capaP, 'crop=1080:1620:(iw-1080)/2:0,', '1080:1620'), '-map', '[v]', ...comum, saidaP]);
    return [saidaD, saidaP];
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

if (require.main === module) gerar().then((s) => console.log('Vídeos prontos:\n' + s.join('\n'))).catch((e) => { console.error(e); process.exit(1); });
module.exports = { gerar };
