// Versão para o CrazyGames: regras de docs.crazygames.com (requirements e sdk)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirJogo, esperarCena } = require('./ajuda/navegador');

const RAIZ = path.join(__dirname, '..');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const chamadas = (pagina) => pagina.evaluate(() => window.__crazy.filter((c) => c !== 'init'));
const abrirPartida = async (pagina) => {
  await esperarCena(pagina, 'Hangar');
  await pagina.evaluate(() => game.scene.getScene('Hangar').scene.start('Game', { ship: 0 }));
  await esperarCena(pagina, 'Game');
  await esperar(400);
};

test('CrazyGames: npm run crazygames gera uma pasta limpa que espera o SDK antes do jogo', () => {
  const { gerar } = require('../ferramentas/crazygames.js');
  const saida = path.join(RAIZ, 'dist-crazygames-teste-1');
  try {
    const bytes = gerar(saida);
    assert.deepEqual(fs.readdirSync(saida).sort(), ['index.html', 'lib', 'src']);
    const html = fs.readFileSync(path.join(saida, 'index.html'), 'utf8');
    assert.ok(html.includes("window.PORTAL_BUILD = 'crazygames'"));
    assert.ok(html.includes('https://sdk.crazygames.com/crazygames-sdk-v3.js'));
    assert.equal(/<script src="src\//.test(html), false, 'os arquivos do jogo só carregam depois do init do SDK');
    const original = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
    const ordem = [...original.matchAll(/<script src="(src\/[^"]+)"><\/script>/g)].map((m) => m[1]);
    assert.ok(html.includes(JSON.stringify(ordem)), 'todos os arquivos, na mesma ordem do index.html');
    assert.ok(bytes < 20 * 1024 * 1024, 'limite do CrazyGames para o celular: 20 MB');
  } finally { fs.rmSync(saida, { recursive: true, force: true }); }
});

test('CrazyGames: a pasta gerada abre o jogo mesmo com o SDK bloqueado', async () => {
  const { gerar } = require('../ferramentas/crazygames.js');
  const saida = path.join(RAIZ, 'dist-crazygames-teste-2');
  gerar(saida);
  const { pagina, erros, fechar } = await abrirJogo({ caminho: 'dist-crazygames-teste-2/index.html' });
  try {
    await esperarCena(pagina, 'Hangar');
    const r = await pagina.evaluate(() => ({ portal: PORTAL_NOME, modoTeste: MODO_TESTE }));
    assert.deepEqual(r, { portal: 'crazygames', modoTeste: false });
    assert.deepEqual(erros, []);
  } finally { await fechar(); fs.rmSync(saida, { recursive: true, force: true }); }
});

test('CrazyGames: avisos na ordem certa, sem anúncio na pausa e sem "parado" ao trocar de aba', async () => {
  const { pagina, erros, fechar } = await abrirJogo({ crazy: {} });
  try {
    await esperarCena(pagina, 'Hangar');
    await esperar(300);
    assert.deepEqual(await chamadas(pagina), ['loadingStop'], 'ao abrir, só avisa que carregou');

    await abrirPartida(pagina);
    assert.deepEqual(await chamadas(pagina), ['loadingStop', 'gameplayStart'], 'a partida abriu jogável: já avisa (o QA do CrazyGames exige)');
    await pagina.keyboard.press('ArrowRight');
    await esperar(200);
    assert.deepEqual(await chamadas(pagina), ['loadingStop', 'gameplayStart'], 'a primeira tecla não repete o aviso');

    // trocar de aba pausa o jogo, mas o CrazyGames cuida disso sozinho: nada de gameplayStop
    await pagina.evaluate(() => game.events.emit('hidden'));
    await esperar(200);
    assert.equal(await pagina.evaluate(() => !!game.scene.getScene('Game').menuPausa), true, 'o jogo pausou');
    assert.deepEqual(await chamadas(pagina), ['loadingStop', 'gameplayStart']);
    await pagina.keyboard.press('Escape');   // continuar
    await esperar(200);
    assert.deepEqual(await chamadas(pagina), ['loadingStop', 'gameplayStart'], 'continua "jogando", sem repetir o aviso');

    // pausa de verdade: gameplayStop; voltar: gameplayStart na hora, sem anúncio (regra do CrazyGames)
    await pagina.keyboard.press('Escape');
    await esperar(200);
    await pagina.keyboard.press('Escape');
    await esperar(150);
    const r = await pagina.evaluate(() => ({ c: window.__crazy.filter((x) => x !== 'init'), parado: game.scene.getScene('Game').time.paused }));
    assert.deepEqual(r.c, ['loadingStop', 'gameplayStart', 'gameplayStop', 'gameplayStart']);
    assert.equal(r.parado, false, 'a partida volta na hora');

    await pagina.evaluate(() => game.scene.getScene('Game').endRun('retreat'));
    await esperar(200);
    const fim = await chamadas(pagina);
    assert.equal(fim[fim.length - 1], 'gameplayStop', 'fim de partida avisa que parou');
    assert.deepEqual(erros, []);
  } finally { await fechar(); }
});

test('CrazyGames: anúncio só ao começar partida nova, com controles e som tratados', async () => {
  const { pagina, erros, fechar } = await abrirJogo({ crazy: { anuncioMs: 400 } });
  try {
    await esperarCena(pagina, 'Hangar');
    await pagina.evaluate(() => portalIntervalo(() => game.scene.getScene('Hangar').scene.start('Game', { ship: 0 }), 'partida'));
    await esperar(20);
    const pedido = await pagina.evaluate(() => window.__crazyAoPedir);
    assert.deepEqual(pedido, { teclado: false, toque: false, mudo: false }, 'controles desligados já no pedido; som só quando o anúncio começa');
    await esperar(150);
    const durante = await pagina.evaluate(() => window.__crazyDurante);
    assert.deepEqual(durante, { mudo: true, teclado: false }, 'som mudo enquanto o anúncio passa');
    await esperarCena(pagina, 'Game', 3000);
    const depois = await pagina.evaluate(() => ({ mudo: PORTAL.somDesligado, teclado: game.input.keyboard.enabled, toque: game.input.enabled }));
    assert.deepEqual(depois, { mudo: false, teclado: true, toque: true });
    assert.ok((await chamadas(pagina)).includes('requestAd:midgame'));
    assert.deepEqual(erros, []);
  } finally { await fechar(); }
});

test('CrazyGames: "sem som" do site vale mais que o jogo e que o fim do anúncio', async () => {
  const { pagina, erros, fechar } = await abrirJogo({ crazy: { mudo: true, anuncioMs: 100 } });
  try {
    await esperarCena(pagina, 'Hangar');
    await esperar(300);
    assert.equal(await pagina.evaluate(() => PORTAL.somDesligado), true, 'o site pediu silêncio');
    await pagina.evaluate(() => portalIntervalo(() => {}, 'partida'));
    await esperar(500);
    assert.equal(await pagina.evaluate(() => PORTAL.somDesligado), true, 'o fim do anúncio não religa o som');
    await pagina.evaluate(() => window.__crazyMudarAjustes({ muteAudio: false }));
    assert.equal(await pagina.evaluate(() => PORTAL.somDesligado), false, 'o site liberou o som');
    assert.deepEqual(erros, []);
  } finally { await fechar(); }
});

test('CrazyGames: o save vai para o módulo Data do site (acompanha a conta do jogador)', async () => {
  const { pagina, erros, fechar } = await abrirJogo({ crazy: {} });
  try {
    await esperarCena(pagina, 'Hangar');
    const r = await pagina.evaluate(() => {
      SAVE.credits = 1234; writeSave(SAVE);
      return {
        usaData: STORAGE === window.CrazyGames.SDK.data,
        salvo: JSON.parse(window.__crazyData.star_hunter_survivors_save_v1).credits,
        local: localStorage.getItem('star_hunter_survivors_save_v1')
      };
    });
    assert.deepEqual(r, { usaData: true, salvo: 1234, local: null });
    assert.deepEqual(erros, []);
  } finally { await fechar(); }
});

test('CrazyGames: com o módulo Data desligado, o save volta para o localStorage sem erro', async () => {
  const { pagina, erros, fechar } = await abrirJogo({ crazy: { semData: true } });
  try {
    await esperarCena(pagina, 'Hangar');
    const r = await pagina.evaluate(() => { SAVE.credits = 77; writeSave(SAVE); return {
      usaLocal: STORAGE === window.localStorage,
      salvo: JSON.parse(localStorage.getItem('star_hunter_survivors_save_v1')).credits
    }; });
    assert.deepEqual(r, { usaLocal: true, salvo: 77 });
    assert.deepEqual(erros, []);
  } finally { await fechar(); }
});

test('CrazyGames: idioma vem do locale do site; sem botão TELA CHEIA e sem modo de teste', async () => {
  const { pagina, erros, fechar } = await abrirJogo({ crazy: { locale: 'fr-FR' }, busca: 'teste=1', prologo: true });
  try {
    await esperarCena(pagina, 'Game');
    await esperar(800);
    const r = await pagina.evaluate(() => ({
      idioma: IDIOMA, modoTeste: MODO_TESTE,
      telaCheia: game.scene.getScene('Game').children.list.some((o) => o.type === 'Text' && o.visible && /TELA CHEIA|FULLSCREEN|PLEIN/i.test(o.text))
    }));
    assert.deepEqual(r, { idioma: 'fr', modoTeste: false, telaCheia: false });
    assert.deepEqual(erros, []);
  } finally { await fechar(); }
});

test('CrazyGames: chefe derrotado faz festa no site (happytime)', async () => {
  const { pagina, erros, fechar } = await abrirJogo({ crazy: {} });
  try {
    await abrirPartida(pagina);
    await pagina.evaluate(() => { const s = game.scene.getScene('Game'); s.onBossDefeated({ chefe: 0, x: s.player.x, y: s.player.y }); });
    await esperar(100);
    assert.equal((await chamadas(pagina)).filter((c) => c === 'happytime').length, 1);
    assert.deepEqual(erros, []);
  } finally { await fechar(); }
});

test('Sem portal (GitHub Pages): nada muda e nenhum SDK é chamado', async () => {
  const { pagina, erros, fechar } = await abrirJogo();
  try {
    await esperarCena(pagina, 'Hangar');
    const r = await pagina.evaluate(() => {
      let rodou = false;
      portalIntervalo(() => { rodou = true; }, 'partida');
      return { portal: PORTAL_NOME, rodouNaHora: rodou, usaLocal: STORAGE === window.localStorage };
    });
    assert.deepEqual(r, { portal: null, rodouNaHora: true, usaLocal: true });
    assert.deepEqual(erros, []);
  } finally { await fechar(); }
});
