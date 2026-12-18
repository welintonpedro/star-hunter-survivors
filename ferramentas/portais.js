// Parte comum dos comandos que geram a versão de cada portal (npm run poki, npm run crazygames).
// Copia só o que o jogo precisa (index.html, lib/ e src/) para uma pasta nova e ajusta o index.html.
// Fica de fora: testes, documentos, ferramentas, node_modules e o CLAUDE.md.
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');

function tamanhoDaPasta(p) {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.size;
  return fs.readdirSync(p).reduce((soma, f) => soma + tamanhoDaPasta(path.join(p, f)), 0);
}

// ajustarHtml(html) devolve o index.html modificado para o portal
function gerarPasta(saida, ajustarHtml) {
  fs.rmSync(saida, { recursive: true, force: true });
  fs.mkdirSync(saida, { recursive: true });
  ['lib', 'src'].forEach((pasta) => fs.cpSync(path.join(RAIZ, pasta), path.join(saida, pasta), { recursive: true }));
  const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  if (!html.includes('</style>\n')) throw new Error('não achei o fim do <style> no index.html');
  fs.writeFileSync(path.join(saida, 'index.html'), ajustarHtml(html));
  return tamanhoDaPasta(saida);
}

module.exports = { RAIZ, gerarPasta };
