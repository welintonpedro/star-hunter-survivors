// Ajustes de 18/12/2026 (teste do dono no prólogo): chefe parado, subchefes repetidos e demorados,
// ritmo dos monstros no primeiro minuto (RN-91)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrirJogo, esperarCena } = require('./ajuda/navegador');

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

test('Chefe não herda o "parado" de uma Sentinela reaproveitada: ele anda e ataca', async () => {
  const { pagina, erros, fechar } = await abrirJogo();
  try {
    await esperarCena(pagina, 'Hangar');
    await pagina.evaluate(() => game.scene.getScene('Hangar').scene.start('Game', { ship: 0 }));
    await esperarCena(pagina, 'Game');
    await esperar(300);
    const r = await pagina.evaluate(() => {
      const s = game.scene.getScene('Game');
      // todos os inimigos guardados (inativos) ficam com as marcas de uma Sentinela/fantasma
      s.enemies.children.iterate((e) => { if (e && !e.active) { e.parado = true; e.intangivel = true; e.atordoado = 9; e.comp = 'sentinela'; e.setAlpha(0.2); } });
      s.spawnBoss(0);
      const b = s.boss;
      return { parado: b.parado, intangivel: b.intangivel, atordoado: b.atordoado, comp: b.comp, alpha: b.alpha };
    });
    assert.deepEqual(r, { parado: false, intangivel: false, atordoado: 0, comp: null, alpha: 1 });
    const antes = await pagina.evaluate(() => { const s = game.scene.getScene('Game'); return Math.hypot(s.boss.x - s.player.x, s.boss.y - s.player.y); });
    await esperar(1200);
    const depois = await pagina.evaluate(() => { const s = game.scene.getScene('Game'); return Math.hypot(s.boss.x - s.player.x, s.boss.y - s.player.y); });
    assert.ok(depois < antes - 20, `o chefe veio na direção da nave (${antes.toFixed(0)} → ${depois.toFixed(0)})`);
    assert.deepEqual(erros, []);
  } finally { await fechar(); }
});

test('Prólogo: subchefes variam de tipo e nascem na beirada da tela, sem demorar', async () => {
  const { pagina, erros, fechar } = await abrirJogo({ prologo: true });
  try {
    await esperarCena(pagina, 'Game');
    await esperar(300);
    const r = await pagina.evaluate(() => {
      const s = game.scene.getScene('Game');
      s.elapsed = 200;   // vários tipos de monstro já liberados
      const tipos = [], distancias = [], velocidades = [];
      for (let k = 0; k < 3; k++) {
        const antes = new Set();
        s.enemies.children.iterate((e) => { if (e && e.active && e.isElite) antes.add(e); });
        s.subchefePrologo();
        let ultimo = null;
        s.enemies.children.iterate((e) => { if (e && e.active && e.isElite && !antes.has(e)) ultimo = e; });
        tipos.push(ultimo.idInimigo);
        distancias.push(Math.hypot(ultimo.x - s.player.x, ultimo.y - s.player.y));
        velocidades.push(ultimo.speedV);
      }
      return { tipos, distancias, velocidades, W, H };
    });
    assert.ok(new Set(r.tipos).size >= 2, 'tipos diferentes: ' + r.tipos.join(', '));
    r.distancias.forEach((d) => assert.ok(d <= Math.hypot(r.W / 2 + 10, r.H / 2 + 10) + 1, 'nasce na beirada da tela, não longe dela'));
    r.velocidades.forEach((v) => assert.ok(v >= 90, 'anda pelo menos 90 px/s'));
    assert.deepEqual(erros, []);
  } finally { await fechar(); }
});

test('Prólogo: primeiro minuto em ondas que crescem, sem tela vazia (tabela PROLOGO_COMECO)', async () => {
  const { pagina, erros, fechar } = await abrirJogo({ prologo: true });
  try {
    await esperarCena(pagina, 'Game');
    await esperar(500);
    const r = await pagina.evaluate(() => {
      const s = game.scene.getScene('Game');
      const comeco = s.contarComuns();
      const limpar = () => s.enemies.children.iterate((e) => { if (e && e.active && !e.isBoss && !e.isElite) e.disableBody(true, true); });
      // tela cheia no comecinho: não chega mais ninguém acima do limite da linha (30)
      s.elapsed = 10; s.pr.ondaT = 0; s.manterOnda(0.016, 1.5, 10, 50);
      const cheia = s.contarComuns();
      // tela vazia em qualquer momento do primeiro minuto: chegam reforços na hora
      const minimos = [5, 25, 50].map((t) => { limpar(); s.elapsed = t; s.pr.ondaT = 5; s.manterOnda(0.016, 1.5, 10, 50); return s.contarComuns(); });
      // depois do primeiro minuto, volta o ritmo de cada passo do roteiro
      limpar(); s.elapsed = 70; s.pr.ondaT = 0; s.manterOnda(0.016, 1.5, 10, 50);
      const depois = s.contarComuns();
      return { comeco, cheia, minimos, depois, tabela: PROLOGO_COMECO };
    });
    assert.ok(r.comeco >= 25, 'primeira leva grande logo de cara: ' + r.comeco);
    assert.ok(r.cheia <= Math.max(r.comeco, 30), 'não passa do limite da primeira linha: ' + r.cheia);
    assert.deepEqual(r.minimos, r.tabela.ondas.map((l) => l.minimo), 'nunca fica abaixo do mínimo da linha');
    assert.equal(r.depois, 10, 'depois de 1 minuto, vale o ritmo do roteiro');
    assert.deepEqual(erros, []);
  } finally { await fechar(); }
});
