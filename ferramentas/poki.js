// Gera a versão do jogo para enviar ao Poki: npm run poki
// Cria a pasta dist-poki/ só com o que o jogo precisa, liga o modo Poki (POKI_BUILD)
// e coloca o PokiSDK no index.html.
// Depois é só arrastar a pasta dist-poki para o Poki Inspector (inspector.poki.dev)
// ou compactar em .zip e enviar em Poki for Developers.
const path = require('path');
const { RAIZ, gerarPasta } = require('./portais');

const SAIDA = path.resolve(process.argv[2] || path.join(RAIZ, 'dist-poki'));
const SDK = 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js';

function gerar(saida) {
  // o PokiSDK entra logo depois do </style>, antes do Phaser e dos arquivos do jogo
  return gerarPasta(saida, (html) => html.replace('</style>\n',
    '</style>\n' +
    '  <!-- versão do Poki (gerada por npm run poki) -->\n' +
    '  <script>window.POKI_BUILD = true;</script>\n' +
    `  <script src="${SDK}"></script>\n`));
}

if (require.main === module) {
  const bytes = gerar(SAIDA);
  console.log(`Versão do Poki pronta em: ${SAIDA}`);
  console.log(`Tamanho total: ${(bytes / 1024 / 1024).toFixed(2)} MB (meta do Poki: até ~5 MB)`);
  console.log('Próximo passo: arraste essa pasta para https://inspector.poki.dev');
}

module.exports = { gerar };
