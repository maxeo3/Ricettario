/* Ricettario — app statica, nessuna dipendenza.
 * Le ricette condivise stanno in ricette.json (nel repository).
 * Le ricette aggiunte o modificate dal browser vengono salvate in localStorage;
 * con "Esporta" si scarica un ricette.json aggiornato da rimettere nel repository.
 */
(() => {
  const STORAGE_KEY = 'ricettario.v1';
  const CATEGORIES = ['Antipasti', 'Primi', 'Secondi', 'Contorni', 'Pizza e focacce', 'Pane', 'Dolci', 'Salse', 'Bevande', 'Altro'];
  const EMOJI = { Antipasti: '🥗', Primi: '🍝', Secondi: '🍖', Contorni: '🥦', Dolci: '🍰', 'Pizza e focacce': '🍕', Pane: '🍞', Salse: '🥫', Bevande: '🍹', Altro: '🍽️' };

  const app = document.getElementById('app');
  let state = { recipes: [], deleted: [] };
  let filters = { q: '', category: '', fav: false };

  // ---------- Persistenza ----------
  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) state = { recipes: [], deleted: [], ...JSON.parse(raw) };
    } catch { /* dati corrotti: si riparte vuoti */ }
  }

  // Aggiunge le ricette di ricette.json che questo browser non ha ancora visto.
  async function mergeShared() {
    try {
      const res = await fetch('ricette.json', { cache: 'no-store' });
      if (!res.ok) return;
      const shared = await res.json();
      const known = new Set(state.recipes.map(r => r.id));
      const deleted = new Set(state.deleted);
      let added = 0;
      for (const r of shared) {
        if (r.id && !known.has(r.id) && !deleted.has(r.id)) {
          state.recipes.push(normalize(r));
          added++;
        }
      }
      if (added) save();
    } catch { /* aperto da file:// o file assente: si usano solo i dati locali */ }
  }

  function normalize(r) {
    return {
      id: r.id || uid(),
      title: (r.title || '').trim() || 'Senza titolo',
      category: CATEGORIES.includes(r.category) ? r.category : 'Altro',
      servings: Number(r.servings) || 4,
      prepTime: Number(r.prepTime) || 0,
      cookTime: Number(r.cookTime) || 0,
      difficulty: r.difficulty || 'Facile',
      ingredients: Array.isArray(r.ingredients) ? r.ingredients.filter(Boolean) : [],
      steps: Array.isArray(r.steps) ? r.steps.filter(Boolean) : [],
      tags: Array.isArray(r.tags) ? r.tags.filter(Boolean) : [],
      image: r.image || '',
      source: r.source || '',
      notes: r.notes || '',
      author: r.author || '',
      favorite: !!r.favorite,
      createdAt: r.createdAt || new Date().toISOString(),
      updatedAt: r.updatedAt || new Date().toISOString(),
    };
  }

  // ---------- Utilità ----------
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const fmtTime = min => {
    if (!min) return '';
    const h = Math.floor(min / 60), m = min % 60;
    return h ? `${h} h${m ? ' ' + m + ' min' : ''}` : `${m} min`;
  };

  const lines = text => text.split('\n').map(s => s.trim()).filter(Boolean);

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  // Scala la quantità iniziale di un ingrediente ("200 g farina", "1/2 cucchiaino", "1,5 l").
  function scaleIngredient(text, factor) {
    if (factor === 1) return { qty: '', rest: text, raw: true };
    const m = text.match(/^\s*(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)(.*)$/);
    if (!m) return { qty: '', rest: text, raw: true };
    let n;
    const q = m[1].trim();
    if (q.includes('/')) {
      const parts = q.split(/\s+/);
      n = parts.reduce((acc, p) => {
        if (p.includes('/')) { const [a, b] = p.split('/'); return acc + Number(a) / Number(b); }
        return acc + Number(p);
      }, 0);
    } else {
      n = Number(q.replace(',', '.'));
    }
    const v = n * factor;
    const out = v >= 10 ? Math.round(v) : Math.round(v * 100) / 100;
    return { qty: String(out).replace('.', ','), rest: m[2], raw: false };
  }

  // ---------- Router ----------
  function go(hash) { location.hash = hash; }

  function route() {
    const [view, id] = location.hash.replace(/^#\/?/, '').split('/');
    window.scrollTo(0, 0);
    if (view === 'ricetta' && id) return renderDetail(id);
    if (view === 'nuova') return renderForm();
    if (view === 'modifica' && id) return renderForm(id);
    renderList();
  }

  // ---------- Vista: elenco ----------
  function renderList() {
    app.innerHTML = '';
    app.appendChild(document.getElementById('tpl-list').content.cloneNode(true));

    const search = app.querySelector('#search');
    const cat = app.querySelector('#category-filter');
    const fav = app.querySelector('#fav-filter');

    CATEGORIES.forEach(c => cat.insertAdjacentHTML('beforeend', `<option>${esc(c)}</option>`));
    search.value = filters.q;
    cat.value = filters.category;
    fav.checked = filters.fav;

    search.addEventListener('input', () => { filters.q = search.value; drawGrid(); });
    cat.addEventListener('change', () => { filters.category = cat.value; drawGrid(); });
    fav.addEventListener('change', () => { filters.fav = fav.checked; drawGrid(); });

    drawGrid();
    if (!filters.q) search.focus({ preventScroll: true });
  }

  function drawGrid() {
    const grid = app.querySelector('#grid');
    const q = filters.q.trim().toLowerCase();
    const list = state.recipes
      .filter(r => !filters.category || r.category === filters.category)
      .filter(r => !filters.fav || r.favorite)
      .filter(r => !q || [r.title, r.category, r.author, ...r.tags, ...r.ingredients].join(' ').toLowerCase().includes(q))
      .sort((a, b) => a.title.localeCompare(b.title, 'it'));

    app.querySelector('#count').textContent =
      `${list.length} ${list.length === 1 ? 'ricetta' : 'ricette'}` +
      (list.length !== state.recipes.length ? ` su ${state.recipes.length}` : '');

    if (!list.length) {
      grid.innerHTML = state.recipes.length
        ? `<p class="empty">Nessuna ricetta corrisponde alla ricerca.</p>`
        : `<p class="empty">Il ricettario è vuoto.<br><br><a class="btn primary" href="#/nuova">Aggiungi la prima ricetta</a></p>`;
      return;
    }

    grid.innerHTML = list.map(r => {
      const total = r.prepTime + r.cookTime;
      return `
      <article class="card" data-id="${esc(r.id)}">
        <div class="thumb" ${r.image ? `style="background-image:url('${esc(r.image)}')"` : ''}>${r.image ? '' : EMOJI[r.category] || '🍽️'}</div>
        <div class="body">
          <h3>${r.favorite ? '❤️ ' : ''}${esc(r.title)}</h3>
          <div class="meta">
            <span>${esc(r.category)}</span>
            ${total ? `<span>⏱ ${fmtTime(total)}</span>` : ''}
            <span>👥 ${r.servings}</span>
          </div>
          ${r.tags.length ? `<div class="tags">${r.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
        </div>
      </article>`;
    }).join('');

    grid.querySelectorAll('.card').forEach(c => c.addEventListener('click', () => go(`#/ricetta/${c.dataset.id}`)));
  }

  // ---------- Vista: dettaglio ----------
  function renderDetail(id) {
    const r = state.recipes.find(x => x.id === id);
    if (!r) { app.innerHTML = `<p class="empty">Ricetta non trovata. <a href="#/">Torna all'elenco</a></p>`; return; }
    let servings = r.servings;

    app.innerHTML = `
      <article class="detail">
        ${r.image ? `<img class="hero" src="${esc(r.image)}" alt="${esc(r.title)}">` : ''}
        <div class="content">
          <h2>${esc(r.title)} <button class="fav" title="Preferita">${r.favorite ? '❤️' : '🤍'}</button></h2>
          <div class="meta">
            <span>${EMOJI[r.category] || ''} ${esc(r.category)}</span>
            <span>📊 ${esc(r.difficulty)}</span>
            ${r.prepTime ? `<span>🔪 Preparazione: ${fmtTime(r.prepTime)}</span>` : ''}
            ${r.cookTime ? `<span>🔥 Cottura: ${fmtTime(r.cookTime)}</span>` : ''}
            ${r.author ? `<span>👩‍🍳 ${esc(r.author)}</span>` : ''}
          </div>
          ${r.tags.length ? `<div class="tags">${r.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}

          <div class="toolbar">
            <a class="btn" href="#/">← Elenco</a>
            <a class="btn" href="#/modifica/${esc(r.id)}">✏️ Modifica</a>
            <button class="btn" id="print-btn">🖨️ Stampa</button>
            <button class="btn danger" id="delete-btn">🗑 Elimina</button>
          </div>

          <div class="columns">
            <section>
              <h3>Ingredienti</h3>
              <p class="servings">Porzioni:
                <button class="btn small" id="less">−</button>
                <strong id="servings">${servings}</strong>
                <button class="btn small" id="more">+</button>
              </p>
              <ul class="ingredients" id="ingredients"></ul>
            </section>
            <section>
              <h3>Procedimento</h3>
              <ol class="steps">${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
              ${r.notes ? `<h3>Note</h3><div class="notes">${esc(r.notes)}</div>` : ''}
              ${r.source ? `<p class="meta">Fonte: ${/^https?:\/\//.test(r.source) ? `<a href="${esc(r.source)}" target="_blank" rel="noopener">${esc(r.source)}</a>` : esc(r.source)}</p>` : ''}
            </section>
          </div>
        </div>
      </article>`;

    const drawIngredients = () => {
      const factor = servings / r.servings;
      app.querySelector('#servings').textContent = servings;
      app.querySelector('#ingredients').innerHTML = r.ingredients.map(i => {
        const s = scaleIngredient(i, factor);
        const label = s.raw ? esc(i) : `<span class="qty">${esc(s.qty)}</span>${esc(s.rest)}`;
        return `<li><label><input type="checkbox"><span>${label}</span></label></li>`;
      }).join('');
    };
    drawIngredients();

    app.querySelector('#less').onclick = () => { if (servings > 1) { servings--; drawIngredients(); } };
    app.querySelector('#more').onclick = () => { servings++; drawIngredients(); };
    app.querySelector('#print-btn').onclick = () => window.print();
    app.querySelector('.fav').onclick = e => {
      r.favorite = !r.favorite;
      save();
      e.currentTarget.textContent = r.favorite ? '❤️' : '🤍';
    };
    app.querySelector('#delete-btn').onclick = () => {
      if (!confirm(`Eliminare "${r.title}"?`)) return;
      state.recipes = state.recipes.filter(x => x.id !== r.id);
      state.deleted.push(r.id);
      save();
      toast('Ricetta eliminata');
      go('#/');
    };
  }

  // ---------- Vista: nuova / modifica ----------
  function renderForm(id) {
    const existing = id ? state.recipes.find(x => x.id === id) : null;
    if (id && !existing) { app.innerHTML = `<p class="empty">Ricetta non trovata.</p>`; return; }
    const r = existing || normalize({});

    app.innerHTML = `
      <form class="form" autocomplete="off">
        <h2>${existing ? 'Modifica ricetta' : 'Nuova ricetta'}</h2>
        <label>Titolo<input name="title" required value="${existing ? esc(r.title) : ''}" placeholder="Es. Lasagne della nonna"></label>
        <div class="row">
          <label>Categoria<select name="category">${CATEGORIES.map(c => `<option ${c === r.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
          <label>Difficoltà<select name="difficulty">${['Facile', 'Media', 'Difficile'].map(d => `<option ${d === r.difficulty ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
          <label>Porzioni<input name="servings" type="number" min="1" value="${r.servings}"></label>
          <label>Preparazione <small>(minuti)</small><input name="prepTime" type="number" min="0" value="${r.prepTime || ''}"></label>
          <label>Cottura <small>(minuti)</small><input name="cookTime" type="number" min="0" value="${r.cookTime || ''}"></label>
        </div>
        <label>Ingredienti <small>Uno per riga, con la quantità all'inizio (es. "200 g farina") così si possono ricalcolare le porzioni</small>
          <textarea name="ingredients" required>${esc(r.ingredients.join('\n'))}</textarea></label>
        <label>Procedimento <small>Un passaggio per riga</small>
          <textarea name="steps" required>${esc(r.steps.join('\n'))}</textarea></label>
        <div class="row">
          <label>Tag <small>Separati da virgola</small><input name="tags" value="${esc(r.tags.join(', '))}" placeholder="vegetariano, veloce, natale"></label>
          <label>Chi l'ha aggiunta<input name="author" value="${esc(r.author)}"></label>
        </div>
        <div class="row">
          <label>Foto <small>Link a un'immagine</small><input name="image" type="url" value="${esc(r.image)}" placeholder="https://…"></label>
          <label>Fonte <small>Libro, sito, persona…</small><input name="source" value="${esc(r.source)}"></label>
        </div>
        <label>Note<textarea name="notes" style="min-height:80px">${esc(r.notes)}</textarea></label>
        <div class="buttons">
          <a class="btn" href="${existing ? `#/ricetta/${esc(r.id)}` : '#/'}">Annulla</a>
          <button class="btn primary" type="submit">Salva</button>
        </div>
      </form>`;

    const form = app.querySelector('form');
    form.querySelector('[name=title]').focus();
    form.addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(form);
      const data = normalize({
        ...r,
        title: f.get('title'),
        category: f.get('category'),
        difficulty: f.get('difficulty'),
        servings: f.get('servings'),
        prepTime: f.get('prepTime'),
        cookTime: f.get('cookTime'),
        ingredients: lines(f.get('ingredients')),
        steps: lines(f.get('steps')),
        tags: f.get('tags').split(',').map(t => t.trim().toLowerCase()).filter(Boolean),
        author: f.get('author').trim(),
        image: f.get('image').trim(),
        source: f.get('source').trim(),
        notes: f.get('notes').trim(),
        updatedAt: new Date().toISOString(),
      });
      if (existing) Object.assign(existing, data);
      else state.recipes.push(data);
      save();
      toast('Ricetta salvata');
      go(`#/ricetta/${data.id}`);
    });
  }

  // ---------- Import / export ----------
  document.getElementById('export-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state.recipes, null, 2) + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ricette.json';
    a.click();
    URL.revokeObjectURL(a.href);
    document.querySelector('.menu').open = false;
  });

  document.getElementById('import-input').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data)) throw new Error();
      let added = 0, updated = 0;
      for (const raw of data) {
        const r = normalize(raw);
        const i = state.recipes.findIndex(x => x.id === r.id);
        if (i === -1) { state.recipes.push(r); added++; }
        else if (r.updatedAt > state.recipes[i].updatedAt) { state.recipes[i] = r; updated++; }
      }
      state.deleted = state.deleted.filter(id => !data.some(r => r.id === id));
      save();
      toast(`Importate: ${added} nuove, ${updated} aggiornate`);
      route();
    } catch {
      toast('File non valido');
    }
    e.target.value = '';
    document.querySelector('.menu').open = false;
  });

  document.querySelectorAll('[data-nav]').forEach(el => el.addEventListener('click', () => {
    go(el.dataset.nav === 'new' ? '#/nuova' : '#/');
  }));

  // ---------- Avvio ----------
  window.addEventListener('hashchange', route);
  load();
  route();
  mergeShared().then(() => { if (!location.hash || location.hash === '#/') route(); });
})();
