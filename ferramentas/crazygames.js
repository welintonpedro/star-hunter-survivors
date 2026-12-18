// Gera a versão do jogo para enviar ao CrazyGames: npm run crazygames
// Cria a pasta dist-crazygames/ só com o que o jogo precisa e coloca o SDK v3 do CrazyGames.
//
// Por que os arquivos do jogo carregam depois do SDK: o save (módulo Data), o idioma (locale)
// e o "sem som" do site (muteAudio) só ficam prontos depois de CrazyGames.SDK.init().
// Então o index.html gerado espera o init (no máximo 8 s; se o SDK for bloqueado, segue sem ele)
// e só então carrega os arquivos de src/, na mesma ordem de sempre.
//
// Depois: compacte a pasta dist-crazygames em .zip e envie em https://developer.crazygames.com
const path = require('path');
const { RAIZ, gerarPasta } = require('./portais');

const SAIDA = path.resolve(process.argv[2] || path.join(RAIZ, 'dist-crazygames'));
const SDK = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
const LINHA_SCRIPT = /^ *<script src="(src\/[^"]+)"><\/script>\n/gm;

function gerar(saida) {
  return gerarPasta(saida, (html) => {
    const arquivos = [];
    html = html.replace(LINHA_SCRIPT, (linha, src) => { arquivos.push(src); return ''; });
    if (arquivos.length === 0) throw new Error('não achei os scripts de src/ no index.html');
    // o SDK e a marca do portal entram logo depois do </style>
    html = html.replace('</style>\n',
      '</style>\n' +
      '  <!-- versão do CrazyGames (gerada por npm run crazygames) -->\n' +
      "  <script>window.PORTAL_BUILD = 'crazygames';</script>\n" +
      `  <script src="${SDK}"></script>\n`);
    // os arquivos do jogo entram no fim do <body>, depois do init do SDK
    const carregador =
      '  <script>\n' +
      '    // espera o SDK do CrazyGames ficar pronto e só então carrega o jogo (veja ferramentas/crazygames.js)\n' +
      '    (function () {\n' +
      `      var arquivos = ${JSON.stringify(arquivos)};\n` +
      '      var sdk = window.CrazyGames && window.CrazyGames.SDK;\n' +
      '      var limite = new Promise(function (ok) { setTimeout(ok, 8000); });\n' +
      '      window.__crazyPronto = sdk ? Promise.race([Promise.resolve().then(function () { return sdk.init(); }), limite]).catch(function () {}) : Promise.resolve();\n' +
      '      window.__crazyPronto.then(function () {\n' +
      '        arquivos.forEach(function (src) {\n' +
      "          var s = document.createElement('script');\n" +
      '          s.src = src; s.async = false;   // baixa em paralelo, mas roda na ordem\n' +
      '          document.body.appendChild(s);\n' +
      '        });\n' +
      '      });\n' +
      '    })();\n' +
      '  </script>\n';
    if (!html.includes('</body>')) throw new Error('não achei o </body> no index.html');
    return html.replace('</body>', carregador + '</body>');
  });
}

if (require.main === module) {
  const bytes = gerar(SAIDA);
  console.log(`Versão do CrazyGames pronta em: ${SAIDA}`);
  console.log(`Tamanho total: ${(bytes / 1024 / 1024).toFixed(2)} MB (limite do CrazyGames no celular: 20 MB)`);
  console.log('Próximo passo: compacte a pasta em .zip e envie em https://developer.crazygames.com');
}

module.exports = { gerar };
