# Gestione personale 1.4

Una PWA per GTD e pianificazione in cicli di 12 settimane. Il pacchetto contiene i file pronti da pubblicare. GitHub Pages serve l’app via HTTPS. Azioni, progetti, ruoli e goal sono salvati in IndexedDB nel browser di ciascun dispositivo. Il trasferimento dei dati avviene importando ed esportando un file JSON.

## Pubblicazione su GitHub Pages

1. Estrai `GestionePersonale_PWA_1.4.zip`. Entra nella cartella `gestione-personale`, dove trovi `index.html`.
2. Su GitHub crea un repository pubblico, per esempio `gestione-personale`. Dalla scheda **Code** scegli **Add file → Upload files**. Carica i file **dentro** la cartella estratta, così `index.html` sarà alla radice del repository. Carica anche `.nojekyll`; se il file nascosto non compare nel selettore, puoi crearlo in GitHub tramite **Add file → Create new file**.
3. Conferma il commit sul branch `main`. Apri **Settings → Pages**. Sotto **Build and deployment**, seleziona **Deploy from a branch**, scegli `main` e `/(root)`, quindi **Save**.
4. Attendi che GitHub mostri l’indirizzo pubblicato in **Settings → Pages**. Con il nome di esempio sarà `https://TUO-UTENTE.github.io/gestione-personale/`. Usa l’indirizzo HTTPS.
5. Apri quell’indirizzo sul laptop e sul telefono. Attendi lo stato **Disponibile offline** su ogni browser. Su smartphone lo trovi nel menu **Altro**. Se il menu del browser offre **Installa app** o **Aggiungi alla schermata Home**, puoi usarlo per avviare l’app dalla relativa icona. Prova a riaprirla dopo aver disattivato la connessione.

La pubblicazione standard su GitHub Pages è accessibile pubblicamente. Carica i file dell’app e il JSON di esempio fornito nel pacchetto. Conserva gli export con i tuoi dati fuori dal repository.

[Guida ufficiale GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [HTTPS su GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https)

## Come usare l’app

- **Inbox.** Scrivi solo il titolo per la cattura rapida. Riapri la voce per chiarirla, assegnarle contesti, tempo ed energia e scegliere la lista.
- **Projects.** Crea un progetto e aggiungi azioni dal dettaglio oppure collegale modificando un’azione esistente. **Rendi next action** la rende visibile anche in **Next Actions**. I progetti attivi privi di azioni aperte in **Next Actions** vengono evidenziati.
- **Checklist.** Nel dettaglio del progetto, sotto le azioni, scegli **+ Aggiungi step** e scrivi uno step per riga. Puoi modificarli toccando il titolo, riordinarli con le frecce, spuntarli o riaprirli. **Crea next action** apre il normale modulo di una nuova azione già collegata al progetto, con titolo precompilato; puoi cambiarlo prima di salvare. Gli step restano indipendenti: la creazione o il completamento di una next action non spunta automaticamente lo step. Dopo avere completato una voce in Next Actions, **Apri progetto e checklist** permette di tornare alla pianificazione.
- **Tickler.** Imposta la data di ripresa. Le azioni sono raggruppate per settimana, da lunedì a domenica. Quando arriva la data, la voce è disponibile anche in Inbox finché la chiarisci, la riprogrammi o la completi.
- **Waiting For.** Indica la persona, il team o il fornitore da cui aspetti qualcosa. Le voci con lo stesso nome, a prescindere da maiuscole e spazi ripetuti, sono raccolte sotto la stessa entità. Puoi registrare una data di sollecito.
- **Next Actions.** Assegna una priorità P1, P2, P3 o P4 dalla riga o dal dettaglio dell’azione. Le sezioni seguono importanza e urgenza. Apri **Da classificare** per assegnare una priorità alle azioni che ne sono prive.
- **Tag e filtri.** Imposta **Today** e **This week** direttamente dalla riga. Sono tag manuali, anche cumulabili, e restano attivi finché li togli. I filtri rapidi **Tutte**, **Today** e **This week** si combinano con Contesto, Tempo ed Energia. Su smartphone, questi ultimi si aprono dall’icona **Filtri** nella scheda **Azioni**.
- **Completamento e riapertura.** Tocca il cerchio vuoto per completare un’azione. Attiva **Completate** e tocca lo stesso cerchio, ora spuntato, per riaprirla. Un’azione del Tickler già ripresa in Inbox è visibile anche lì con **Completate** attivo.
- **Goals.** Crea un ciclo con un codice come `A27`, poi compila i cinque campi del goal. Se scegli una data di inizio, l’app propone una durata di 12 settimane, modificabile. Per un ciclo `E` puoi indicare un periodo di durata diversa. Dal piano settimanale aggiungi le next actions collegate ai goal attivi del ciclo. Il punteggio conta le azioni pianificate con una data di completamento nella settimana selezionata. Ogni azione eredita il goal del progetto se il collegamento diretto è vuoto.
- **Roles, Vision & Purpose e Impostazioni.** Collega progetti e goal ai ruoli, annota visione e scopo e personalizza i valori di Contesto, Tempo ed Energia. Tra i contesti predefiniti trovi **PC** e **Telefono** dopo **Viaggio**.

## Scambio tra dispositivi e backup su NFS

1. Sul dispositivo A apri **Archivio JSON → Esporta JSON**. Lascia **Backup completo** selezionato per una copia integrale, oppure scegli i tipi di dati da includere.
2. Trasferisci il file al dispositivo B. Puoi usare la tua cartella NFS come punto di scambio o inviarlo con il metodo che preferisci.
3. Sul dispositivo B scegli **Importa e unisci**. Il primo import di un backup completo su un’app vuota ripristina l’archivio. Se entrambi i dispositivi hanno già dati di archivi diversi, l’app chiede conferma prima di unirli.
4. Se B aveva modifiche proprie, o se hai risolto un conflitto su B, esporta da B e importa su A per riportare anche quelle modifiche.
5. Per il backup, conserva sul NFS più export datati. Per ripristinarne uno, apri la PWA in un profilo browser vuoto e importa il file. Un import in un profilo che contiene già dati li unisce.

Un export parziale può includere **Azioni**, **Progetti**, **Goal e cicli**, **Piano settimanale**, **Ruoli**, **Visione e scopo** e **Configurazioni generali**. I riferimenti ai progetti, ai goal e alle categorie sono conservati. Quando importi un file, le voci escluse restano nel dispositivo di destinazione. I collegamenti diventano visibili quando i relativi elementi sono già presenti o vengono importati in seguito.

### Trasferire le catture del telefono

1. Sul telefono apri **Archivio JSON → Esporta JSON → Solo Inbox**. Il file contiene le azioni aperte assegnate all’Inbox. Le azioni del Tickler visibili temporaneamente in Inbox e i conflitti da risolvere restano sul telefono.
2. Se vuoi svuotare l’Inbox locale, seleziona **Rimuovi da questo dispositivo dopo l’esportazione**, quindi **Scarica JSON**. L’opzione è disponibile anche per gli export per tipo di dato.
3. Verifica che il file sia stato salvato. Scegli **Rimuovi da qui** per rimuovere soltanto le voci esportate che hanno ancora la stessa revisione. Puoi scegliere **Mantieni le voci** e tenere comunque il file. La rimozione è locale e il JSON contiene le revisioni precedenti alla rimozione.
4. Sul PC apri **Archivio JSON → Importa e unisci** e seleziona il file. Il file resta importabile anche una seconda volta e le azioni mantengono lo stesso identificativo.

Le modifiche a record diversi vengono unite. Se due dispositivi modificano lo stesso record in parallelo, **Archivio JSON** conserva le versioni concorrenti e permette di sceglierne una, anche nel caso di una modifica concorrente con un’eliminazione. Importare di nuovo lo stesso file non duplica le voci.

Il JSON è leggibile e non è cifrato. IndexedDB è legato al profilo del browser e all’indirizzo dell’app. Prima di cambiare indirizzo, browser o cancellare i dati dei siti, esporta una copia. Usa **Importa e unisci** dal nuovo indirizzo o profilo per recuperarla.

## Prova locale e aggiornamenti

Per provarla senza GitHub su Linux, dalla cartella estratta avvia `python3 -m http.server 8000 --bind 127.0.0.1` e apri [http://localhost:8000/](http://localhost:8000/).

Per aggiornare alla 1.4, pubblica i file della cartella estratta nella sorgente già configurata per il tuo sito GitHub Pages. Mantieni lo stesso indirizzo per accedere all’archivio IndexedDB esistente. Dopo il deploy, apri l’app con connessione, chiudi tutte le schede e le finestre dell’app, poi riaprila per attivare la nuova cache offline.

## Formato JSON

Il pacchetto include `archivio.schema.json` (JSON Schema Draft 2020-12) e `archivio.esempio.json` (archivio vuoto con le categorie iniziali). La 1.4 esporta nel formato JSON 3 e importa anche i backup in formato 1 e 2 (i progetti esistenti ricevono una checklist vuota). Non importare gli export 3 in applicazioni precedenti: aggiornare prima tutti i dispositivi. La checklist è parte del record progetto e viene inclusa nell’export Progetti; modifiche concorrenti allo stesso progetto sono gestite come conflitti, come prima. Il formato JSON 3 contiene gli ID degli archivi uniti, l’elenco `includedKinds` delle raccolte incluse e le revisioni dei record. Ogni revisione conserva un contatore per dispositivo, così l’unione distingue le modifiche successive da quelle concorrenti senza usare l’orologio come criterio di scelta. L’eliminazione ordinaria di una voce è rappresentata da una revisione con `data: null`, che permette di propagare l’eliminazione. Le date di ripresa, scadenza e completamento sono date di calendario `AAAA-MM-GG`. Gli orari tecnici delle revisioni sono in UTC.

Oltre allo schema, l’import controlla l’unicità di ogni coppia tipo/ID, la coerenza degli ID del piano, le date effettive e che siano presenti solo le revisioni correnti di ogni record. Eventuali collegamenti a record eliminati o in conflitto restano nell’archivio per conservare la relazione originaria.
