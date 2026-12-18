// ============ SAVE (no navegador) ============
// A lógica de ler, corrigir e gravar fica em save-dados.js.

// No CrazyGames, o save vai pelo módulo Data do site (mesmos comandos do localStorage):
// o progresso acompanha a conta do jogador no CrazyGames, em qualquer aparelho.
// Se o módulo estiver desligado no envio (erro dataModuleDisabled), volta para o localStorage.
function _storageCrazy() {
  if (typeof NA_CRAZY === 'undefined' || !NA_CRAZY) return null;
  try {
    const d = window.CrazyGames && window.CrazyGames.SDK && window.CrazyGames.SDK.data;
    if (!d || typeof d.getItem !== 'function') return null;
    d.getItem('__sh_teste__');   // dá erro se o módulo Data não foi ligado no envio do jogo
    return d;
  } catch (e) {
    return null;
  }
}

// O localStorage pode não existir ou dar erro (navegador que bloqueia dados de sites)
function obterStorage() {
  const crazy = _storageCrazy();
  if (crazy) return crazy;
  try {
    const s = window.localStorage;
    const k = '__sh_teste__';
    s.setItem(k, '1'); s.removeItem(k);
    return s;
  } catch (e) {
    return null;
  }
}
const STORAGE = obterStorage();
const LEITURA_SAVE = lerSave(STORAGE, SHIPS.map((s) => s.id), Date.now());
let SAVE = LEITURA_SAVE.save;

// Aviso mostrado uma única vez por sessão no hangar (RN-43, CT-03, CT-04)
const AVISO_SAVE = {
  texto: LEITURA_SAVE.status === 'indisponivel'
    ? 'Este navegador não deixa o jogo guardar dados: seu progresso não será salvo.'
    : LEITURA_SAVE.status === 'corrompido'
      ? 'O save anterior não pôde ser lido. Uma cópia foi guardada e o jogo começou do zero.'
      : null,
  mostrado: false
};

function writeSave(s) { gravarSave(STORAGE, s, Date.now()); }
window.addEventListener('beforeunload', () => writeSave(SAVE));
