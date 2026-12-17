// Vídeo com recompensa do Poki (RN-90): reviver, trocar cartas e 2x créditos.
// Sempre opcional, nunca no prólogo e só na versão do Poki.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrirJogo, esperarCena } = require('./ajuda/navegador');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// liga o vídeo com recompensa no PokiSDK de mentira: termina com "passou" (true) ou "falhou" (false)
const ligarVideo = (pagina, passa) => pagina.evaluate((passa) => {
  window.PokiSDK.rewardedBreak = (antes) => {
    window.__poki.push('rewardedBreak');
    if (antes) antes();
    window.__videoMudo = POKI.somMudo;
    return new Promise((ok) => setTimeout(() => ok(passa), 300));
  };
}, passa);
// clica no botão cujo texto começa com "rotulo" (o texto fica no centro do retângulo)
function clicarBotao(rotulo) {
  const g = game.scene.getScene('Game');
  const t = g.children.list.filter((o) => o.type === 'Text' && o.visible && o.text.startsWith(rotulo)).pop();
  if (!t) throw new Error('sem botão ' + rotulo);
  g.children.list.filter((o) => o.type === 'Rectangle' && o.input && o.x === t.x && o.y === t.y).pop().emit('pointerdown');
}
const textos = () => game.scene.getScene('Game').children.list.filter((o) => o.type === 'Text' && o.visible).map((o) => o.text);
async function comecarPartida(j) {
  await esperarCena(j.pagina, 'Hangar');
  await j.pagina.evaluate(() => game.scene.getScene('Hangar').scene.start('Game', { ship: 0 }));
  await esperarCena(j.pagina, 'Game');
  await j.pagina.evaluate(() => { const g = game.scene.getScene('Game'); g.weapons.length = 0; pokiJogando(); });
}
const morrer = (pagina) => pagina.evaluate(() => { const g = game.scene.getScene('Game'); g.invuln = 0; g.hurt(1e9); });

test('RN-90: sem o Poki não aparece nenhum botão 🎬 (morre direto, cartas e fim normais)', async () => {
  const j = await abrirJogo();
  try {
    await comecarPartida(j);
    await j.pagina.evaluate(() => { const g = game.scene.getScene('Game'); g.pendingLevels = 1; g.openNextModal(); });
    assert.ok(!(await j.pagina.evaluate(textos)).some((t) => t.startsWith('🎬')));
    await j.pagina.evaluate(() => game.scene.getScene('Game').closeModal());
    await morrer(j.pagina);
    const r = await j.pagina.evaluate(() => ({ fim: game.scene.getScene('Game').ended, t: game.scene.getScene('Game').children.list.filter((o) => o.type === 'Text').map((o) => o.text) }));
    assert.equal(r.fim, true, 'morreu direto');
    assert.ok(!r.t.some((t) => t.startsWith('🎬')));
    assert.deepEqual(j.erros, []);
  } finally { await j.fechar(); }
});

test('RN-90: no Poki, ao morrer pode reviver 1 vez com vídeo (volta com metade da vida); a 2ª morte acaba a partida', async () => {
  const j = await abrirJogo({ poki: {} });
  try {
    await comecarPartida(j);
    await ligarVideo(j.pagina, true);
    await morrer(j.pagina);
    const oferta = await j.pagina.evaluate(() => ({ fim: game.scene.getScene('Game').ended, t: (() => { const g = game.scene.getScene('Game'); return g.children.list.filter((o) => o.type === 'Text' && o.visible).map((o) => o.text); })() }));
    assert.equal(oferta.fim, false, 'ainda não acabou: está oferecendo reviver');
    assert.ok(oferta.t.includes('CONTINUAR') && oferta.t.includes('🎬 REVIVER'), JSON.stringify(oferta.t));
    await j.pagina.evaluate(() => { window.__poki.length = 0; });
    await j.pagina.evaluate(clicarBotao, '🎬 REVIVER');
    await esperar(800);
    const r = await j.pagina.evaluate(() => { const g = game.scene.getScene('Game'); return { hp: g.hp, max: g.mods.maxHp, fim: g.ended, modal: !!g.modal, pausado: g.paused, eventos: window.__poki.slice(), mudo: window.__videoMudo, somAgora: POKI.somMudo }; });
    assert.equal(r.fim, false);
    assert.equal(r.hp, Math.ceil(r.max * 0.5));
    assert.equal(r.modal, false); assert.equal(r.pausado, false);
    assert.deepEqual(r.eventos, ['gameplayStop', 'rewardedBreak', 'gameplayStart'].filter((e) => r.eventos.includes(e)));
    assert.ok(r.eventos.includes('rewardedBreak') && r.eventos.includes('gameplayStart'));
    assert.equal(r.mudo, true, 'som mudo durante o vídeo'); assert.equal(r.somAgora, false, 'som volta depois');
    // segunda morte: sem nova oferta
    await morrer(j.pagina);
    assert.equal(await j.pagina.evaluate(() => game.scene.getScene('Game').ended), true);
    assert.deepEqual(j.erros, []);
  } finally { await j.fechar(); }
});

test('RN-90: se o vídeo não passar (bloqueador), não revive, o botão some e CONTINUAR acaba a partida', async () => {
  const j = await abrirJogo({ poki: {} });
  try {
    await comecarPartida(j);
    await ligarVideo(j.pagina, false);
    await morrer(j.pagina);
    await j.pagina.evaluate(clicarBotao, '🎬 REVIVER');
    await esperar(800);
    const r = await j.pagina.evaluate(() => { const g = game.scene.getScene('Game'); return { hp: g.hp, fim: g.ended, t: g.children.list.filter((o) => o.type === 'Text' && o.visible).map((o) => o.text) }; });
    assert.ok(r.hp <= 0, 'sem prêmio');
    assert.equal(r.fim, false);
    assert.ok(!r.t.includes('🎬 REVIVER'), 'botão do vídeo some');
    await j.pagina.evaluate(clicarBotao, 'CONTINUAR');
    assert.equal(await j.pagina.evaluate(() => game.scene.getScene('Game').ended), true);
    assert.deepEqual(j.erros, []);
  } finally { await j.fechar(); }
});

test('RN-90: 🎬 TROCAR CARTAS sorteia cartas novas uma vez por tela de nível', async () => {
  const j = await abrirJogo({ poki: {} });
  try {
    await comecarPartida(j);
    await ligarVideo(j.pagina, true);
    await j.pagina.evaluate(() => { const g = game.scene.getScene('Game'); g.pendingLevels = 1; g.openNextModal(); window.__antes = g.modal; });
    assert.ok((await j.pagina.evaluate(textos)).includes('🎬 TROCAR CARTAS'));
    await j.pagina.evaluate(clicarBotao, '🎬 TROCAR CARTAS');
    await esperar(800);
    const r = await j.pagina.evaluate(() => { const g = game.scene.getScene('Game'); return { nova: !!g.modal && g.modal !== window.__antes && g.modal.kind === 'level', n: g.modal && g.modal.options.length, t: g.children.list.filter((o) => o.type === 'Text' && o.visible).map((o) => o.text) }; });
    assert.equal(r.nova, true, 'tela nova de cartas'); assert.equal(r.n, 3);
    assert.ok(!r.t.includes('🎬 TROCAR CARTAS'), 'só uma troca por tela');
    // escolhe; na próxima subida de nível pode trocar de novo
    await j.pagina.evaluate(() => { const g = game.scene.getScene('Game'); g.modalPick(0); if (g.modal) g.closeModal(); g.pendingLevels = 1; g.openNextModal(); });
    assert.ok((await j.pagina.evaluate(textos)).includes('🎬 TROCAR CARTAS'));
    assert.deepEqual(j.erros, []);
  } finally { await j.fechar(); }
});

test('RN-90: 🎬 2x CRÉDITOS no fim da partida dobra os créditos ganhos, ao lado do VOLTAR AO HANGAR', async () => {
  const j = await abrirJogo({ poki: {} });
  try {
    await comecarPartida(j);
    await ligarVideo(j.pagina, true);
    const antes = await j.pagina.evaluate(() => { const g = game.scene.getScene('Game'); g.runCredits = 120; g.endRun('retreat'); return SAVE.credits; });
    const t = await j.pagina.evaluate(textos);
    assert.ok(t.includes('VOLTAR AO HANGAR') && t.includes('🎬 2x CRÉDITOS'));
    await j.pagina.evaluate(clicarBotao, '🎬 2x CRÉDITOS');
    await esperar(800);
    const r = await j.pagina.evaluate(() => ({ c: SAVE.credits, gravado: JSON.parse(localStorage.getItem('star_hunter_survivors_save_v1')).credits }));
    assert.equal(r.c, antes + 120); assert.equal(r.gravado, antes + 120);
    assert.ok(!(await j.pagina.evaluate(textos)).includes('🎬 2x CRÉDITOS'), 'um vídeo, um prêmio');
    assert.deepEqual(j.erros, []);
  } finally { await j.fechar(); }
});

test('RN-90: no prólogo não há vídeo: nem reviver, nem trocar cartas', async () => {
  const j = await abrirJogo({ poki: {}, prologo: true });
  try {
    await esperarCena(j.pagina, 'Game');
    await ligarVideo(j.pagina, true);
    await j.pagina.evaluate(() => { const g = game.scene.getScene('Game'); g.pr.cartaExplicada = false; g.pendingLevels = 1; g.openNextModal(); });
    assert.ok(!(await j.pagina.evaluate(textos)).some((t) => t.startsWith('🎬')), 'cartas do prólogo sem vídeo');
    await j.pagina.evaluate(() => { const g = game.scene.getScene('Game'); if (g.modal) g.closeModal(); });
    await morrer(j.pagina);
    const r = await j.pagina.evaluate(() => ({ modal: game.scene.getScene('Game').modal && game.scene.getScene('Game').modal.kind, eventos: window.__poki.filter((e) => e === 'rewardedBreak').length }));
    assert.notEqual(r.modal, 'reviver');
    assert.equal(r.eventos, 0);
    assert.deepEqual(j.erros, []);
  } finally { await j.fechar(); }
});
