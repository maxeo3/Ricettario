/* Trasforma il testo di una ricetta copiato da Instagram o da un sito
 * nei campi del ricettario. È un'euristica: il risultato va sempre ricontrollato.
 */
(function (root) {
  const UNITS = '(?:kg|g|gr|grammi|mg|l|lt|litri?|dl|cl|ml|cucchia(?:i|io|ini|ino)|tazz(?:a|e)|bicchier(?:e|i)|bustin(?:a|e)|cubett(?:o|i)|pizzic(?:o|hi)|spicchi(?:o)?|fogli(?:a|e|o)|fett(?:a|e)|pz|pezzi|noce|rametti?|mazzett(?:o|i))';
  const NUM = '(\\d+(?:[.,]\\d+)?(?:\\s*\\/\\s*\\d+)?|½|¼|¾|mezz[oa])';
  const RE_ING_HEAD = /^(?:gli\s+)?ingredienti\b|^ingredients\b|^occorrente\b|^cosa (?:ti )?serve\b/i;
  const RE_STEP_HEAD = /^(?:procedimento|preparazione|metodo|istruzioni|esecuzione|come (?:si )?(?:fa|prepara)|method|directions|instructions|steps)\b/i;
  const RE_NOTE_HEAD = /^(?:note|consigli|suggerimenti|tips?|conservazione|varianti)\b/i;
  const RE_QB = /\bq\.?\s?b\.?\b|quanto basta|a piacere|q\.b/i;
  const RE_URL = /https?:\/\/\S+/i;
  const FRACT = { '½': '1/2', '¼': '1/4', '¾': '3/4' };

  // toglie emoji, elenchi puntati e numerazioni all'inizio della riga
  const clean = s => s
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2B00}-\u{2BFF}]/gu, ' ')
    .replace(/^[\s•●▪◦‣∙·*\-–—>→✓✔]+/, '')
    .replace(/\s+/g, ' ').trim();
  const stripNum = s => s.replace(/^(?:step\s*)?\d{1,2}\s*[.)°:\-–]\s*/i, '').trim();

  // "Farina 00 300 g" / "Farina: 300g" / "300gr di farina" → "300 g farina 00"
  function normIngredient(s) {
    s = s.replace(/[½¼¾]/g, m => FRACT[m]).replace(/(\d)\s*(gr|g|kg|ml|l|cl)\b\.?/gi, (m, n, u) => `${n} ${u.toLowerCase() === 'gr' ? 'g' : u.toLowerCase()}`);
    const front = s.match(new RegExp(`^${NUM}\\s*(${UNITS})?\\.?\\s*(.+)$`, 'i'));
    if (front) {
      const [, n, u, rest] = front;
      return `${n}${u ? ' ' + u : ''} ${rest}`.replace(/\s+/g, ' ').trim();
    }
    const back = s.match(new RegExp(`^(.+?)[\\s:,\\-–]+${NUM}\\s*(${UNITS})?\\.?(\\s*\\(.*\\))?$`, 'i'));
    if (back) {
      const [, name, n, u, extra] = back;
      const nm = name.replace(/[:\-–]\s*$/, '').trim();
      return `${n}${u ? ' ' + u : ''} ${nm.charAt(0).toLowerCase() + nm.slice(1)}${extra || ''}`.replace(/\s+/g, ' ').trim();
    }
    return s;
  }

  const looksIngredient = s => s.length <= 90 && (
    new RegExp(`^${NUM}\\s*(${UNITS})?\\b`, 'i').test(s) ||
    new RegExp(`[\\s:]${NUM}\\s*(${UNITS})\\.?(\\s*\\(.*\\))?$`, 'i').test(s) ||
    RE_QB.test(s));
  const looksSection = s => s.length <= 45 && (/:\s*$/.test(s) || /^per\s+(?:il|la|lo|l'|i|gli|le)\b/i.test(s)) && !/\d/.test(s);

  function guessCategory(t) {
    const x = t.toLowerCase();
    const rules = [
      ['Pizza e focacce', /pizz|focacc|schiacciat|calzon/],
      ['Pane', /\bpane\b|panin|pagnott|\bbuns?\b|baguette|bagel|grissin|ciabatt|piadin/],
      ['Dolci', /tort[ae]|biscott|cookie|pancake|crep|waffle|crostat|tiramis|cheesecake|pandoro|panettone|muffin|plumcake|ciambell|brownie|crema|dolc|budino|gelato|colomba|cannoli|bign|frittell|chiacchier/],
      ['Primi', /risott|pasta|spaghett|lasagn|gnocch|tagliatell|ravioli|tortellin|zuppa|minestr|vellutat|penne|fusill|carbonara|orecchiett/],
      ['Secondi', /pollo|manzo|maiale|vitell|polpett|pesce|salmone|tonno|arrost|bistecc|scaloppin|cotolett|spezzatin|frittat|merluzz|gamber|hamburger/],
      ['Contorni', /insalat|verdur|patate|zucchin|melanzan|peperon|carciof|spinac|funghi/],
      ['Antipasti', /antipast|bruschett|tartin|crostin|hummus|polpettin/],
      ['Salse', /\bsugo\b|salsa|pesto|ragù|ragu|maionese|besciamella|confettura|marmellata/],
      ['Bevande', /cocktail|spritz|smoothie|frullat|tisana|limoncello|liquore/],
    ];
    for (const [c, re] of rules) if (re.test(x)) return c;
    return 'Altro';
  }

  function parseRecipe(text, url) {
    const out = { title: '', ingredients: [], steps: [], notes: [], tags: [], source: url || '', servings: 0, yieldUnit: '', prepTime: 0, cookTime: 0, category: '' };
    const raw = String(text || '').replace(/\r/g, '').split('\n');
    let mode = '';
    for (let line of raw) {
      const u = line.match(RE_URL);
      if (u) { if (!out.source) out.source = u[0].replace(/[).,]+$/, ''); line = line.replace(RE_URL, ''); }
      // hashtag → tag (al massimo 5), il resto della riga continua
      line = line.replace(/#([\p{L}\d_]+)/gu, (m, t) => { if (out.tags.length < 5 && t.length < 25) out.tags.push(t.toLowerCase()); return ''; });
      let s = clean(line);
      if (!s || /^@\S+$/.test(s)) continue;

      // dosi e tempi, ovunque si trovino
      const dose = s.match(/(?:dosi\s+)?(?:per|x)\s+(\d{1,3})\s+(persone|porzioni|pezzi|biscotti|panini|buns|pizze|teglie?|muffin|cookies|polpette|fette|bicchieri|vasetti)\b/i);
      if (dose && !out.servings) { out.servings = +dose[1]; out.yieldUnit = dose[2].toLowerCase(); }
      const time = (re) => { const m = s.match(re); if (!m) return 0; const h = m[1] && /h|or/i.test(m[2]) ? +m[1] * 60 : +m[1]; return h; };
      if (!out.prepTime && /^(?:tempo di )?preparazione\s*[:\-]/i.test(s)) out.prepTime = time(/(\d+)\s*(min|minuti|h|ore|ora)/i);
      if (!out.cookTime && /^(?:tempo di )?cottura\s*[:\-]/i.test(s)) out.cookTime = time(/(\d+)\s*(min|minuti|h|ore|ora)/i);

      if (RE_ING_HEAD.test(s)) {
        mode = 'ing';
        const after = s.replace(RE_ING_HEAD, '').replace(/^[\s:.\-–]+/, '');
        const d = after.match(/^per\s+(\d+)\s+(\w+)/i);
        if (d && !out.servings) { out.servings = +d[1]; out.yieldUnit = d[2].toLowerCase(); }
        continue;
      }
      if (RE_STEP_HEAD.test(s) && s.length < 40) { mode = 'step'; continue; }
      if (RE_NOTE_HEAD.test(s) && s.length < 40) { mode = 'note'; continue; }
      if (/^(?:tempo di )?(?:preparazione|cottura|lievitazione|riposo)\s*[:\-]/i.test(s) && s.length < 60) { if (!/^(?:tempo di )?(?:preparazione|cottura)/i.test(s)) out.notes.push(s); continue; }
      if (dose && s.length < 40 && !looksIngredient(s.replace(dose[0], ''))) continue;

      if (!out.title && !mode && s.length <= 80 && !looksIngredient(s)) { out.title = s.replace(/^ricetta\s*[:\-]?\s*/i, '').replace(/[.:!]+$/, ''); continue; }

      if (mode === 'ing' || (!mode && looksIngredient(s))) {
        if (mode === 'ing' && !looksIngredient(s) && s.length > 90) { mode = 'step'; }
        else {
          if (looksSection(s)) out.ingredients.push(s.replace(/\s*:?\s*$/, ':').replace(/^./, c => c.toUpperCase()));
          else out.ingredients.push(normIngredient(s));
          continue;
        }
      }
      if (mode === 'note') { out.notes.push(s); continue; }
      // testo prima degli ingredienti (la descrizione del post) → note
      if (!mode && !out.ingredients.length) { out.notes.push(s); continue; }
      s = stripNum(s);
      if (!s) continue;
      if (looksSection(s) && mode === 'step') { out.steps.push(s.replace(/\s*:?\s*$/, ':')); continue; }
      const prev = out.steps[out.steps.length - 1];
      // riga spezzata a metà frase: la attacco alla precedente
      if (prev && !/[.!?:;)]$/.test(prev) && /^[a-zà-ù]/.test(s)) out.steps[out.steps.length - 1] = prev + ' ' + s;
      else out.steps.push(s.replace(/^./, c => c.toUpperCase()));
      if (!mode) mode = 'step';
    }
    if (out.title && out.title === out.title.toUpperCase()) out.title = out.title.charAt(0) + out.title.slice(1).toLowerCase();
    out.category = guessCategory([out.title, ...out.ingredients].join(' '));
    return out;
  }

  root.parseRecipe = parseRecipe;
  if (typeof module !== 'undefined') module.exports = { parseRecipe, normIngredient };
})(typeof window !== 'undefined' ? window : globalThis);
