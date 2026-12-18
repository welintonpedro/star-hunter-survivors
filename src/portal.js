// ============ PORTAIS DE JOGOS (Poki e CrazyGames) ============
// Os portais precisam saber quando o jogo terminou de carregar e quando o jogador está
// jogando ou parado (pausa, fim de partida). É assim que medem o jogo e escolhem a hora
// certa de mostrar um anúncio. Cada portal tem o seu "SDK" (o conector dele):
// - Poki: PokiSDK (npm run poki liga POKI_BUILD);
// - CrazyGames: window.CrazyGames.SDK (npm run crazygames liga PORTAL_BUILD = 'crazygames').
// No GitHub Pages não existe portal: tudo aqui vira "não faz nada" e o jogo segue igual.
//
// O resto do jogo só chama portalCarregou, portalJogando, portalParado, portalIntervalo,
// portalMedir e portalFesta. A diferença entre os portais fica toda neste arquivo.
//
// Regras em comum (developers.poki.com e docs.crazygames.com):
// - "jogando" no primeiro toque/tecla do jogador, nunca ao carregar;
// - nunca o mesmo aviso duas vezes seguidas (jogando, jogando ou parado, parado);
// - som mudo e controles desligados enquanto o anúncio passa;
// - o jogo tem que funcionar mesmo se o anúncio for bloqueado ou falhar.
// Só do CrazyGames:
// - anúncio só entre partidas (depois de morrer ou voltar à base), nunca ao sair da pausa;
// - trocar de aba não conta como "parado" (o próprio site cuida disso);
// - se o site mandar ficar sem som (muteAudio), o jogo fica sem som.

const PORTAL_NOME = (typeof window === 'undefined') ? null
  : (window.PORTAL_BUILD === 'crazygames' ? 'crazygames'
    : (window.PORTAL_BUILD === 'poki' || window.POKI_BUILD === true) ? 'poki' : null);
const NA_POKI = PORTAL_NOME === 'poki';
const NA_CRAZY = PORTAL_NOME === 'crazygames';
const NUM_PORTAL = PORTAL_NOME !== null;   // em portal: sem modo de teste e sem botão de tela cheia

const PORTAL = {
  jogando: false,       // último aviso enviado foi "jogando"
  carregou: false,      // aviso de fim de carregamento já foi enviado
  emIntervalo: false,   // um anúncio pode estar passando agora
  pronto: null,         // promessa do init() do SDK
  rolagemTravada: false,
  somMudo: false,       // som desligado por causa de um anúncio
  mudoPeloSite: false,  // som desligado pelo próprio site (CrazyGames: muteAudio)
  somDesligado: false   // resultado aplicado no jogo (anúncio OU site)
};

// ---------- os dois conectores ----------
function _sdkPoki() { return (typeof PokiSDK !== 'undefined' && PokiSDK) ? PokiSDK : null; }
function _sdkCrazy() {
  return (typeof window !== 'undefined' && window.CrazyGames && window.CrazyGames.SDK) ? window.CrazyGames.SDK : null;
}

const _ADAPTADORES = {
  poki: {
    sdk: _sdkPoki,
    iniciar: (sdk) => sdk.init(),
    carregou: (sdk) => sdk.gameLoadingFinished(),
    jogando: (sdk) => sdk.gameplayStart(),
    parado: (sdk) => sdk.gameplayStop(),
    medir: (sdk, c, i, a) => { if (typeof sdk.measure === 'function') sdk.measure(c, i, a); },
    festa: null,
    contaTrocaDeAba: true,   // no Poki, pausar ao trocar de aba avisa "parado"
    jogandoAoAbrir: false,   // Poki: "jogando" só no primeiro toque/tecla
    intervaloNa: { pausa: true, partida: true },
    // anúncio: devolve uma promessa que termina quando o anúncio acaba (ou falha)
    anuncio: (sdk, comecou) => sdk.commercialBreak(comecou)
  },
  crazygames: {
    sdk: _sdkCrazy,
    // o init roda antes dos arquivos do jogo (index.html da versão CrazyGames), então aqui só espera
    iniciar: (sdk) => (typeof window !== 'undefined' && window.__crazyPronto) || sdk.init(),
    carregou: (sdk) => sdk.game.loadingStop(),
    jogando: (sdk) => sdk.game.gameplayStart(),
    parado: (sdk) => sdk.game.gameplayStop(),
    medir: null,
    festa: (sdk) => sdk.game.happytime(),
    contaTrocaDeAba: false,
    // CrazyGames: "jogando" assim que a partida fica jogável, sem esperar toque
    // (o QA deles mede o primeiro gameplayStart sozinho e reprova se não aparecer)
    jogandoAoAbrir: true,
    intervaloNa: { pausa: false, partida: true },
    anuncio: (sdk, comecou) => new Promise((acabou) => {
      sdk.ad.requestAd('midgame', { adStarted: comecou, adFinished: acabou, adError: acabou });
    })
  }
};
function _adaptador() { return PORTAL_NOME ? _ADAPTADORES[PORTAL_NOME] : null; }
function _sdk() { const a = _adaptador(); return a ? a.sdk() : null; }

// Liga o SDK uma vez. Se der erro (bloqueador de anúncio), o jogo segue normalmente.
// Todos os avisos esperam essa promessa, então saem na mesma ordem em que foram pedidos.
function _portalPronto() {
  if (!PORTAL.pronto) {
    const a = _adaptador(), sdk = _sdk();
    PORTAL.pronto = (a && sdk)
      ? Promise.resolve().then(() => a.iniciar(sdk)).then(() => _lerSomDoSite(sdk)).catch(() => { /* bloqueado: segue sem portal */ })
      : Promise.resolve();
  }
  return PORTAL.pronto;
}
function _portalChamar(acao, ...args) {
  const a = _adaptador(), sdk = _sdk();
  if (!a || !sdk || typeof a[acao] !== 'function') return;
  _portalPronto().then(() => { try { a[acao](sdk, ...args); } catch (e) { /* sem portal: ignora */ } });
}

// ---------- som ----------
// Liga/desliga o som do jogo todo (efeitos e música passam pelo volume geral do Phaser).
// Fica mudo se um anúncio estiver passando OU se o site pediu silêncio.
function _aplicarSom() {
  const jogo = typeof game !== 'undefined' ? game : null;
  PORTAL.somDesligado = PORTAL.somMudo || PORTAL.mudoPeloSite;
  if (jogo && jogo.sound) jogo.sound.mute = PORTAL.somDesligado;
}
function _somDoAnuncio(mudo) { PORTAL.somMudo = mudo; _aplicarSom(); }
// CrazyGames: o jogador pode desligar o som no próprio site (muteAudio). Vale mais que o volume do jogo.
function _lerSomDoSite(sdk) {
  if (!NA_CRAZY || !sdk.game || !sdk.game.settings) return;
  const aplicar = (s) => { PORTAL.mudoPeloSite = !!(s && s.muteAudio); _aplicarSom(); };
  aplicar(sdk.game.settings);
  if (typeof sdk.game.addSettingsChangeListener === 'function') sdk.game.addSettingsChangeListener(aplicar);
}

// ---------- o que o jogo chama ----------

// Estatísticas (RN-87). Só o Poki usa: PokiSDK.measure(categoria, item, ação).
// Ex.: portalMedir('partida', 'campanha_g1', 'start'). Nomes curtos, sem acento, sempre os mesmos.
function portalMedir(categoria, item, acao) {
  _portalChamar('medir', String(categoria), String(item), String(acao));
}

// Comemoração do site (CrazyGames: confete na página). Só em conquista grande:
// chefe derrotado, campanha vencida. Nunca a cada inimigo ou item.
function portalFesta() { _portalChamar('festa'); }

// Fim do carregamento (fim da cena Boot)
function portalCarregou() {
  _travarRolagem();
  _aplicarSom();
  if (PORTAL.carregou) return;
  PORTAL.carregou = true;
  _portalChamar('carregou');
}

// O jogador está jogando (primeiro toque/tecla ou saiu da pausa)
function portalJogando() {
  if (PORTAL.jogando || PORTAL.emIntervalo) return;
  PORTAL.jogando = true;
  _portalChamar('jogando');
}

// A partida acabou de abrir e já dá para jogar. Poki: espera o primeiro toque (não faz nada aqui);
// CrazyGames: já avisa "jogando".
function portalPartidaAbriu() {
  const a = _adaptador();
  if (a && a.jogandoAoAbrir) portalJogando();
}

// O jogador parou de jogar (pausa, fim de partida, saiu para o menu).
// porTrocaDeAba = a pausa veio de trocar de aba/minimizar: o CrazyGames não quer esse aviso.
function portalParado(porTrocaDeAba) {
  if (!PORTAL.jogando) return;
  const a = _adaptador();
  if (porTrocaDeAba && a && !a.contaTrocaDeAba) return;
  PORTAL.jogando = false;
  _portalChamar('parado');
}

// Um intervalo onde o portal PODE mostrar um anúncio (ele decide se mostra).
// momento: 'pausa' (voltando da pausa) ou 'partida' (começando uma partida nova).
// "depois" roda quando o intervalo acabar. Sem portal, ou se o portal não quer anúncio
// nesse momento, roda na hora (jogo igual ao de antes).
function portalIntervalo(depois, momento) {
  const a = _adaptador(), sdk = _sdk();
  if (!a || !sdk || !a.intervaloNa[momento || 'pausa']) { depois(); return; }
  if (PORTAL.emIntervalo) return;   // dois cliques seguidos: o primeiro já está cuidando
  portalParado();
  PORTAL.emIntervalo = true;
  const jogo = typeof game !== 'undefined' ? game : null;
  const teclado = jogo && jogo.input && jogo.input.keyboard;
  // controles desligados desde o pedido do anúncio até ele acabar (regra do CrazyGames)
  if (teclado) teclado.enabled = false;
  if (jogo && jogo.input) jogo.input.enabled = false;
  let terminou = false;
  const fim = () => {
    if (terminou) return;
    terminou = true;
    _somDoAnuncio(false);
    if (teclado) teclado.enabled = true;
    if (jogo && jogo.input) jogo.input.enabled = true;
    PORTAL.emIntervalo = false;
    depois();
  };
  _portalPronto().then(() => {
    let anuncio;
    try {
      anuncio = a.anuncio(sdk, () => _somDoAnuncio(true));   // som mudo só quando o anúncio começa de fato
    } catch (e) { fim(); return; }
    Promise.resolve(anuncio).then(fim, fim);
  });
}

// Idioma que o portal informa ('en', 'pt'...), ou null. Usado só quando o jogador não escolheu um.
function portalIdioma() {
  try {
    if (NA_CRAZY) {
      const c = _sdkCrazy();
      const info = c && c.user && c.user.systemInfo;
      return info && info.locale ? String(info.locale) : null;
    }
    // Poki: basta o PokiSDK existir (comportamento de antes, RN-61)
    const p = _sdkPoki();
    if (p && typeof p.getLanguage === 'function') return p.getLanguage() || null;
  } catch (e) { /* sem portal */ }
  return null;
}

// Espaço, setas e a roda do mouse não podem rolar a página do portal (o jogo fica dentro dela).
// Cuidado: o Phaser ignora tecla já "bloqueada" (defaultPrevented). Por isso isto só é ligado
// depois que o Phaser já está ouvindo o teclado (fim da cena Boot): ele recebe a tecla primeiro.
function _travarRolagem() {
  if (PORTAL.rolagemTravada || typeof window === 'undefined' || !window.addEventListener) return;
  PORTAL.rolagemTravada = true;
  window.addEventListener('keydown', (ev) => {
    if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', ' '].includes(ev.key)) ev.preventDefault();
  });
  window.addEventListener('wheel', (ev) => ev.preventDefault(), { passive: false });
}

// Nomes antigos (da época em que só existia o Poki), usados pelos testes do Poki
const POKI = PORTAL;
const pokiMedir = portalMedir;

if (typeof module !== 'undefined') module.exports = { portalCarregou, portalPartidaAbriu, portalJogando, portalParado, portalIntervalo, portalMedir, portalFesta, portalIdioma, PORTAL };
