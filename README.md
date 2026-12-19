# 🍝 Ricettario di famiglia

App web per salvare, cercare e consultare le ricette di casa, dal telefono o dal computer. Le ricette sono **condivise tra i telefoni della famiglia**, come in MenuCasa.

## Cosa si può fare

- **Aggiungere, modificare ed eliminare** ricette: categoria, resa (porzioni, pezzi, pagnotte…), tempi, difficoltà, ingredienti, procedimento, tag, **foto**, fonte, note.
- **Cercare** su tutto il testo (nome, ingredienti, procedimento, note, tag), anche con più parole, e **filtrare** per categoria o solo le preferite ★.
- **Ricalcolare le dosi**: con − e + le quantità si aggiornano (basta scrivere la quantità all'inizio della riga, es. `200 g farina`).
- **Sottotitoli** negli ingredienti e nel procedimento: una riga che finisce con `:` (es. `Per il sugo:`).
- In cucina: **spuntare gli ingredienti**, toccare i passaggi fatti, tenere lo **schermo sempre acceso**, **stampare**.
- **Installabile** sul telefono (Aggiungi a schermata Home) e utilizzabile **offline**.

## Condivisione tra telefoni (Firebase)

Usa lo **stesso progetto Firebase di MenuCasa** (piano gratuito: accesso anonimo + Firestore), già configurato in `firebase-config.js`. Le ricette stanno in `families/<codice famiglia>/ricette` e le foto in `families/<codice famiglia>/foto`: le regole di Firestore di MenuCasa coprono già questi percorsi, non serve toccare la console.

Nell'app: **Famiglia** (in alto a destra)
- *Collega* con un codice esistente: può essere **lo stesso codice di MenuCasa**;
- oppure *Crea il ricettario di famiglia*, che carica anche le ricette di partenza;
- poi **Invia il link** agli altri telefoni (una volta sola).

Il codice famiglia è la chiave di accesso: tenetelo per voi. Senza codice l'app mostra in sola lettura le ricette di partenza di `ricette.json`.

## Pubblicazione

GitHub Pages: *Settings → Pages → Deploy from a branch → `main` / root* (come MenuCasa).
GitHub Pages gratuito funziona solo con repository **pubblici** (per quelli privati serve GitHub Pro).

## File

- `index.html`, `style.css`, `app.js`: l'app
- `firebase-config.js`: progetto Firebase (non è un segreto: la protezione sta nelle regole e nel codice famiglia)
- `ricette.json`: le ricette di partenza
- `manifest.json`, `sw.js`, `icon*`: installazione sul telefono e funzionamento offline
