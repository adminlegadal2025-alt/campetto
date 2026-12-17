# CAMPETTO — versione con account server

## Funzionalità incluse
- Registrazione e login reali via server.
- Password salvate con hash bcrypt (mai in chiaro).
- Sessioni server-side persistenti in SQLite.
- Foto profilo selezionabile dalla galleria/telefono, ridimensionata nel browser e salvata sul server.
- Profilo giocatore sincronizzato tra dispositivi.
- Dati campionato salvati in `data/campetto.json`; aggiornamenti del pannello amministratore protetti lato server.

## Avvio in locale
1. Installa Node.js 20 o superiore.
2. Copia `.env.example` in `.env`.
3. Imposta `SESSION_SECRET` con una chiave casuale lunga.
4. Imposta `ADMIN_PASSWORD` (il valore iniziale indicato nel file di esempio è `SBC_2030`; cambialo prima di rendere pubblico il sito).
5. Esegui `npm install`.
6. Esegui `npm start`.
7. Apri `http://localhost:3000`.

Account amministratore: `admin@calciohub.it`, password uguale al valore `ADMIN_PASSWORD` impostato nel file `.env`.

## Pubblicazione
Carica questa cartella su un servizio hosting Node.js che supporti disco persistente (necessario per `data/` e SQLite). Imposta le variabili `NODE_ENV=production`, `SESSION_SECRET` e `ADMIN_PASSWORD`. Attiva HTTPS. Non pubblicare mai `.env` o la cartella `data/`.

## Importante
Questa consegna prepara il sito per essere pubblicato, ma non lo rende raggiungibile su Internet da sola: per completare la pubblicazione occorre collegare un account hosting e configurare le variabili segrete. Il server è predisposto per un singolo processo Node con storage persistente; per scalare su più istanze va usato uno storage condiviso per database e sessioni.


## Deploy su Render
Il progetto include `render.yaml` per Render Blueprint. Pubblica il repository GitHub e crea un nuovo Blueprint su Render. Render chiederà `ADMIN_PASSWORD`; inserisci `SBC_2030` solo se vuoi mantenere la password già scelta, ma è fortemente consigliato cambiarla prima del lancio pubblico. `SESSION_SECRET` viene generato automaticamente e il disco persistente conserva database e sessioni.
