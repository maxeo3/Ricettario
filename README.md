# 🍝 Ricettario

Il nostro ricettario di famiglia: un'app web semplice, senza installazioni, per salvare, cercare e consultare le ricette.

## Cosa si può fare

- **Aggiungere, modificare ed eliminare** ricette (titolo, categoria, porzioni, tempi, difficoltà, ingredienti, procedimento, tag, foto, fonte, note).
- **Cercare** per nome, ingrediente o tag e **filtrare** per categoria o solo le preferite ❤️.
- **Ricalcolare le porzioni**: le quantità degli ingredienti si aggiornano da sole (basta scrivere la quantità all'inizio della riga, es. `200 g farina`).
- **Spuntare gli ingredienti** mentre si cucina e **stampare** la ricetta.
- **Esportare / importare** tutte le ricette in un file JSON.

## Versione per telefono (claude.ai)

`claude/index.html` è la versione pubblicata come pagina su claude.ai, che si apre anche dal telefono. Lì le ricette (e le foto) sono salvate in un archivio online condiviso: chi aggiunge una ricetta la fa vedere subito a tutti, su qualsiasi dispositivo.

## Versione GitHub Pages

Online: abilitare GitHub Pages (Settings → Pages → Source: **GitHub Actions**). Ad ogni push su `main` il sito viene pubblicato automaticamente.

In locale: serve un piccolo server, perché il browser non legge `ricette.json` da `file://`:

```bash
python3 -m http.server 8000
# poi aprire http://localhost:8000
```

## Dove sono salvate le ricette

- **`ricette.json`** (in questo repository) è la raccolta **condivisa**: chiunque apre il sito vede queste ricette.
- Le ricette aggiunte o modificate dal browser sono salvate **nel browser** (localStorage) di chi le scrive.

Per condividere le nuove ricette con tutti: menu **⋯ → Esporta ricette (JSON)**, poi sostituire `ricette.json` nel repository con il file scaricato (anche direttamente da GitHub con *Add file → Upload files*). Per unire le ricette di qualcun altro nel proprio browser: **⋯ → Importa ricette (JSON)**.

## Formato di una ricetta

```json
{
  "id": "esempio-tiramisu",
  "title": "Tiramisù",
  "category": "Dolci",
  "servings": 6,
  "prepTime": 30,
  "cookTime": 0,
  "difficulty": "Facile",
  "ingredients": ["500 g mascarpone", "4 uova"],
  "steps": ["Monta i tuorli con lo zucchero…"],
  "tags": ["classico"],
  "image": "",
  "source": "",
  "notes": "",
  "author": "",
  "favorite": false
}
```

Categorie disponibili: Antipasti, Primi, Secondi, Contorni, Dolci, Pane e lievitati, Salse, Bevande, Altro.
