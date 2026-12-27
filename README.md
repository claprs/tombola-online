# Tombola in famiglia

Tombola italiana online, da 2 a 20 giocatori, da telefono e PC. Soldi finti, solo per gioco.

## Provarla sul PC
Serve [Node.js](https://nodejs.org) 18 o più nuovo. Dalla cartella del progetto:

    npm install
    npm start

Poi apri http://localhost:3000. Le prove automatiche si lanciano con `npm test`.

## Metterla online

**1. GitHub**
1. Vai su github.com, accedi e premi **+ > New repository**.
2. Nome: `tombola-online`. Lascia tutto il resto com'è e premi **Create repository**.
3. Premi **uploading an existing file**.
4. Apri la cartella estratta dallo zip, seleziona **tutto quello che c'è dentro** (non la cartella stessa) e trascinalo nella pagina.
5. Aspetta che finisca il caricamento e premi **Commit changes**.
   Controllo: nella pagina devi vedere `package.json`, `server.js` e le cartelle `gioco`, `public`, `test`.

**2. Render**
1. Vai su render.com e accedi con **GitHub**.
2. Premi **New > Web Service** e scegli `tombola-online`.
3. Controlla: Language **Node**, Build Command `npm install`, Start Command `npm start`, Instance Type **Free**.
4. In **Environment Variables** scrivi `SEGRETO` come nome e premi **Generate** per il valore: serve a tenere salvati i soldi dei giocatori. Non cambiarlo dopo.
5. Premi **Deploy Web Service** e aspetta la scritta **Live**.
6. In alto trovi il link (tipo `https://tombola-online.onrender.com`): è il gioco.

## Da sapere
- Con il piano gratuito il server si addormenta dopo circa 15 minuti senza nessuno collegato: la prima apertura può richiedere circa un minuto.
- Le stanze stanno nella memoria del server: se si addormenta o lo aggiorni, le stanze aperte si perdono e se ne crea una nuova. I soldi invece restano: sono salvati sul dispositivo di ogni giocatore, con lo stesso nome e lo stesso browser.
- Chat a voce: l'audio va dritto da un dispositivo all'altro; se la rete non lo permette passa dal server. Non viene registrato.

## File
- `server.js`: pagina web e collegamenti
- `gioco/regole.js`: cartelle, premi, conti in centesimi
- `gioco/stanza.js`: stanze, turni, estrazioni, pagamenti
- `gioco/borse.js`: soldi salvati e firmati
- `gioco/claude.js`: battute del giocatore automatico
- `public/`: tavolo 3D, suoni, schermate
- `test/prova.js`: prove automatiche
