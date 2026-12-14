# Assistant « interroger les données en langage naturel » (PR COM-4357)

Document de relecture. Il décrit le code tel qu'il est sur la branche `COM-4357`, fichier par fichier et fonction par fonction, puis explique comment les fichiers s'appellent entre eux et comment les tests s'y rattachent.

## 1. Ce que fait l'outil, en dix lignes

- Un.e **VENDOR_ADMIN** écrit une question en français (« Combien de formations sont en cours ? »).
- L'API envoie la question à un modèle de langage (**Claude**, en pratique Haiku) avec la description des collections
  MongoDB. Le modèle ne répond **pas** à la question : il écrit une **requête MongoDB** (un pipeline d'agrégation).
- Le serveur **vérifie** cette requête (lecture seule, aucun champ secret, collections autorisées), l'**exécute** sur une
  base en lecture seule, **déchiffre** les champs chiffrés, retire les secrets, et renvoie le résultat à
  l'utilisateur.rice.
- **Les résultats ne sont jamais envoyés au modèle.** Il ne voit que la question, la description du schéma, le
  glossaire métier, et des informations de contrôle (nombres de lignes, noms de colonnes).
- Une seule route : `POST /assistant/ask`. Elle renvoie `{ spec, result }` : `spec` = ce qui a été exécuté
  (collection + pipeline, pour que la personne puisse vérifier), `result` = lignes + phrase de périmètre.
- Cette PR ne contient ni l'enregistrement de requêtes, ni la relance, ni les tâches asynchrones, ni le front : ce sont
  d'autres PR (voir §10).

## 2. Plan de lecture conseillé

1. Ce document, §3 (flux complet) et §4 (sécurité).
2. `src/routes/assistant.js` → `src/controllers/assistantController.js` → `src/helpers/assistant/index.js` (trois
   petits fichiers).
3. `src/helpers/assistant/agent.js` : la boucle qui dialogue avec le modèle. **C'est le cœur.**
4. `src/helpers/assistant/pipeline.js` + `pipelineGuard.js` + `secrets.js` : tout ce qui contrôle et exécute la requête.
5. Le reste (prompt, glossaire, configuration des collections, masquage, déchiffrement) : à lire selon les besoins.
6. Les tests dans l'ordre du §9.

## 3. Le flux complet d'une question

```
Navigateur ──POST /assistant/ask {question}──► routes/assistant.js
                                               │ auth : scope assistant:edit (VENDOR_ADMIN seulement)
                                               │ Joi : question 3–500 caractères, aucun autre champ
                                               ▼
                                     controllers/assistantController.js  ask()
                                               │
                                               ▼
                                     helpers/assistant/index.js  ask(question)
                                               │  db = connection.getAssistantDb()
                                               ▼
                                     helpers/assistant/agent.js  askWithAgent({ question, deps: { llm, db } })
        ┌──────────────────────────────────────┴───────────────────────────────────────────────┐
        │ 1. system  = prompt.buildAgentPrompt(glossaire, date du jour)                        │
        │ 2. messages = [ question, avec emails/IBAN/téléphones remplacés par des jetons ]     │
        │ 3. BOUCLE (12 tours max, 120 s max) :                                                │
        │      réponse = llm.chat({ system, messages, tools })     ← appel HTTP à Anthropic    │
        │      pas d'outil demandé  → le modèle explique pourquoi c'est impossible → erreur 400│
        │      outil demandé        → on l'exécute (voir ci-dessous) et on lui renvoie le      │
        │                             résultat (nombres, noms de colonnes ou message d'erreur) │
        └──────────────────────────────────────┬───────────────────────────────────────────────┘
          les 4 outils :                       │
            list_collections     → schemaDescription.listCollections()      (texte, depuis config.js)
            describe_collection  → schemaDescription.describeCollection(nom)
            test_pipeline        → pipeline.testPipeline(...)   comptages par étape + noms de colonnes
            submit_pipeline      → pipeline.runPipeline(...)    exécution finale, FIN de la boucle
                                               │
                                               ▼
                    { ok: true, spec, result: { documents, scope } }   ou   { ok: false, error }
                                               │ index.js : ok:false → Boom.badRequest(error) (400)
                                               ▼
                                     réponse HTTP 200 { message, data: { spec, result } }
```

Dans `pipeline.js`, toute requête passe par `preparePipeline` avant d'être comptée ou exécutée :

```
pipeline du modèle ──► collection autorisée ? ──► forme (tableau, ≤ 40 étapes, 1 clé par étape)
   ──► secrets.assertNoSecretReference   (aucun champ secret, aucun parent de secret, pas de $$ROOT)
   ──► convertExtensions                 ($date, $oid, $contains, $month → vraies valeurs MongoDB)
   ──► pipelineGuard.assertReadOnlyPipeline (étapes et opérateurs autorisés, $lookup vers liste blanche)
   ──► pipeline prêt à être exécuté
```

## 4. Les garde-fous (à relire en priorité)

| Risque | Protection | Où |
|---|---|---|
| N'importe qui interroge les données | Droit `assistant:edit`, réservé à VENDOR_ADMIN | `src/data/rights.js`, `src/routes/assistant.js` |
| Écriture en base | Étapes et opérateurs en liste blanche (pas de `$out`, `$merge`, `$function`…) ; en production, connexion MongoDB **en lecture seule** obligatoire | `pipelineGuard.js`, `connection.js` |
| Lire un mot de passe ou une session | Refus de toute référence à un champ secret, à son parent (`$local`) ou à un document entier (`$$ROOT`) ; suppression des secrets en sortie, quel que soit le nom de la colonne | `secrets.js` |
| Le modèle voit des données personnelles | Les résultats ne sont jamais renvoyés au modèle ; emails, IBAN, téléphones de la **question** remplacés par des jetons ; les noms de champs créés à partir des données (`$arrayToObject`, `$setField`) sont interdits | `agent.js`, `masking.js`, `pipelineGuard.js` |
| Le modèle invente un identifiant | `$oid` n'est accepté que si l'identifiant figure dans la question | `pipeline.js` (`convertExtensions`, `idsIn`) |
| Requête trop lourde | 15 s par requête, 5 000 lignes maximum, 40 étapes maximum, 12 tours et 120 s maximum par question | `pipeline.js`, `agent.js` |
| Regex coûteuses injectées | `$regex` interdit ; `$contains` produit une regex contrôlée | `pipeline.js`, `contains.js` |
| Coût / abus | Un seul rôle autorisé ; limite de tours ; tokens de sortie bornés | `agent.js`, `llm.js` |

Limites connues, à garder en tête en relisant :
- Le garde-fou est une **liste blanche d'étapes mais une liste noire d'opérateurs** : un nouvel opérateur dangereux ajouté
  par MongoDB ne serait pas bloqué automatiquement.
- Le masquage ne couvre que les **emails, IBAN et téléphones** (pas les noms de personnes) : l'interface avertit de ne pas
  écrire de noms dans la question.
- Le modèle n'est pas déterministe : la même question peut donner des requêtes différentes.

## 5. Fichiers modifiés hors du dossier `assistant`

| Fichier | Changement |
|---|---|
| `src/data/rights.js` | Ajout du droit `assistant:edit` (rôle VENDOR_ADMIN uniquement, description « Interroger les données en langage naturel ») |
| `src/helpers/translate.js` | Message `assistantQueryReceived` en français et en anglais |
| `src/routes/index.js` | Enregistrement du plugin `routes-assistant` avec le préfixe `/assistant` |
| `tests/unit/helpers/authorization.test.js` | Ajout du droit à la liste attendue |

## 6. Couche HTTP

### `src/routes/assistant.js`
Plugin Hapi `routes-assistant`, une route :
- `POST /ask`, `auth: { scope: ['assistant:edit'] }`.
- Validation Joi du payload : `{ question }` obligatoire, nettoyée (`trim`), de 3 à 500 caractères, **aucun autre champ
  accepté**.
- Handler : `ask` du contrôleur.

### `src/controllers/assistantController.js`
- `ask(req)` : appelle `AssistantHelper.ask(req.payload.question)` ; renvoie
  `{ message: translate[language].assistantQueryReceived, data }`. En cas d'erreur : journalise (`req.log('error', e)`),
  renvoie l'erreur telle quelle si c'est une erreur Boom (400, 503…), sinon `Boom.badImplementation(e)` (500).

### `src/helpers/assistant/index.js`
- `ask(question)` : récupère la base de l'assistant (`getAssistantDb`), lance `askWithAgent` avec **le client du modèle
  (`llm`) et la base** passés en dépendances (ce qui permet de les remplacer dans les tests), transforme
  `{ ok: false, error }` en `Boom.badRequest(error)` et renvoie `{ spec, result }`.

## 7. Le dossier `src/helpers/assistant/`, fichier par fichier

### 7.1 `agent.js` — la boucle avec le modèle

Constantes : `DEFAULT_MAX_TURNS = 12` (modifiable par la variable `ASSISTANT_AGENT_MAX_TURNS`), `MAX_DURATION_MS = 120000`.

- `info(message)` : écrit une ligne `[assistant] …` dans les logs (début et fin de chaque question, avec la durée et le
  nombre de tours ; réponses vides).
- `emptyReplyError(reply)` : message d'erreur quand le modèle répond sans texte ni outil. Si la réponse a été coupée
  (`stop_reason = max_tokens`), message « question trop complexe » ; sinon message générique.
- `parsePipeline(pipeline)` : le modèle envoie parfois le pipeline comme **chaîne JSON** au lieu d'un tableau. Si c'est
  une chaîne, on la parse ; si le JSON est invalide, on lève une `ToolInputError` qui indique la position de l'erreur
  (le modèle reçoit ce message et peut se corriger).
- `createToolRunner({ db, allowedIds, masker })` : renvoie la fonction qui exécute **un appel d'outil** demandé par le
  modèle :
  1. remplace les jetons (`<EMAIL_1>`…) par les vraies valeurs dans les arguments (`masker.unmaskDeep`) ;
  2. appelle `parsePipeline` ;
  3. selon le nom de l'outil :
     - `list_collections` → `listCollections()` ;
     - `describe_collection` → `describeCollection(args.name)` ;
     - `test_pipeline` → `testPipeline(...)`, résultat renvoyé au modèle en JSON ;
     - `submit_pipeline` → `runPipeline(...)`, puis construit `spec` (`operation`, `collection`, `pipeline`, et `limit`
       si le résultat a été tronqué) et renvoie un objet `final` qui **termine la boucle** ;
     - autre nom → `ToolInputError('Outil inconnu')`.
- `askWithAgent({ question, deps })` : la boucle.
  1. Crée le masqueur (`createMasker`), le lanceur d'outils, le prompt système (`buildAgentPrompt` avec le glossaire et
     la date du jour) et le premier message (la question **masquée**).
  2. À chaque tour (jusqu'à `maxTurns`) :
     - si plus de 120 s se sont écoulées → erreur « pas pu répondre dans le temps imparti » (vérifié **entre** deux tours,
       pas pendant un appel) ;
     - `llm.chat(...)` ; la réponse du modèle est ajoutée à la conversation ;
     - **aucun outil demandé** → le texte du modèle est la réponse (il explique pourquoi la question est impossible),
       renvoyée comme `{ ok: false, error }` (jetons remplacés par les vraies valeurs) ; si le texte est vide, on
       journalise la raison et on renvoie `emptyReplyError` ;
     - **outils demandés** → chacun est exécuté. Une erreur de type `EncryptionKeyError` met fin à la question ;
       une erreur « attendue » (`isPipelineError` : entrée invalide du modèle ou erreur MongoDB) est renvoyée **au
       modèle** comme résultat d'outil en erreur (`is_error: true`, message masqué) pour qu'il corrige ; toute autre
       erreur est un bug et remonte (500). Si un outil renvoie `final` (soumission), c'est terminé : `{ ok: true, spec, result }`.
  3. Si la boucle va au bout sans soumission : erreur « pas trouvé de requête valide en N étapes ».
  - `finish(response, turns)` (fonction interne) journalise l'issue (« pipeline exécuté » ou « refusé (…) ») avec le
    nombre de tours et la durée.

### 7.2 `llm.js` — l'appel à Claude

Appel HTTP direct à l'API Anthropic avec `axios` (le SDK n'est pas utilisé). Constantes : URL `/v1/messages`, version
d'API `2023-06-01`, `max_tokens` 16000, délai 90 s.

- `settings()` : lit `ANTHROPIC_API_KEY` et `ASSISTANT_LLM_MODEL` (erreur claire s'ils manquent), renvoie les en-têtes, le
  modèle et l'effort de raisonnement (`low`).
- `post(headers, body)` : envoie la requête. Toute erreur devient une `Boom.serverUnavailable` (**503**) avec un message
  lisible (le modèle a renvoyé une erreur / est injoignable / a mis trop de temps) et le détail technique dans `data`
  (non montré à l'utilisateur.rice).
- `chat({ system, messages, tools })` : envoie la conversation et les outils (avec `cache_control` pour mettre le prompt
  en cache) et renvoie `{ blocks, text, toolUses, stopReason }` : les blocs bruts (à renvoyer tels quels au tour
  suivant), le texte concaténé, la liste des appels d'outils, et la raison d'arrêt.

### 7.3 `tools.js` — les outils proposés au modèle

- `ToolInputError` : classe d'erreur pour « le modèle a envoyé quelque chose d'invalide » (son message est destiné au
  modèle ou à l'utilisateur.rice). Beaucoup de fichiers la lancent ; `pipeline.isPipelineError` la reconnaît.
- `TOOLS` : définition (nom, description en français, schéma d'entrée JSON) de `list_collections`,
  `describe_collection`, `test_pipeline`, `submit_pipeline`. `submit_pipeline` demande en plus une phrase `scope`
  (« ce que contient le résultat »).

### 7.4 `prompt.js` — le texte donné au modèle

- `buildAgentPrompt(glossary, today)` : renvoie le prompt système. Il explique : la marche à suivre (lister, décrire,
  tester, relire la question, soumettre), comment faire des jointures avec `$lookup`, les pièges des tableaux et de
  `$elemMatch`, les étapes autorisées (40 maximum), les conventions du projet (`{"$date": "…"}` à écrire **sans** `Z`
  pour l'heure de Paris, `{"$oid": "…"}`, `{"$contains": "mots"}` à la place de `$regex`, `{"$month": "AAAA-MM"}`), les
  interdits (JavaScript, `$arrayToObject`, `$setField`…), puis le **glossaire** inséré tel quel.

### 7.5 `glossary.md` et `glossary.js` — le vocabulaire métier

- `glossary.md` : définitions écrites à la main, une ligne par terme (`- **terme** : définition`). C'est ici qu'on dit au
  modèle ce que veulent dire « formation en cours », « POEI », « montant réglé », « apprenant sans action de
  formation », etc., et comment les calculer avec les collections. **C'est le fichier à modifier quand une réponse est
  fausse à cause d'une définition métier.**
- `getGlossary()` : lit le fichier une seule fois (mis en cache) et le renvoie. `GLOSSARY_PATH` : chemin du fichier
  (utilisé par les tests).

### 7.6 `config.js` — la description des collections exposées

Un gros objet `collections` : 33 collections (`courses`, `courseslots`, `users`, `coursebills`…). Chaque collection a :
`model` (nom du modèle Mongoose), `description`, `fields` (champs), éventuellement `arrays` (tableaux de
sous-documents, avec leurs champs) et `relations` (relations inverses à joindre par `$lookup`).

Petites fonctions d'écriture en tête du fichier : `str`, `num`, `bool`, `date`, `oneOf` (valeurs possibles), `id`,
`ref` (référence vers une autre collection, éventuellement `array`).

Un champ peut avoir : `type` (`string`, `number`, `boolean`, `date`, `objectId`), `description`, `ref`, `array`, `enum`,
`encrypted` (`text` ou `json` : le champ est chiffré en base), `secret: true` (le champ ne peut **jamais** être lu).

Règle de fond : **un champ ou une collection qui n'est pas dans ce fichier n'existe pas pour l'assistant** (le modèle ne
le voit pas, et `preparePipeline` refuse les collections absentes). Les descriptions écrites ici sont lues par le
modèle : leur qualité influence directement la qualité des requêtes.

### 7.7 `schemaDescription.js` — transformer `config.js` en texte pour le modèle

- `describeField(name, def)` : une ligne de description d'un champ (type, valeurs possibles, « chiffré », description).
- `describeRelation(name, def)` : une relation inverse, avec le `$lookup` à écrire.
- `referencesOf(fields)` : liste des champs qui sont des références (sans les champs secrets).
- `listCollections()` : la carte de toutes les collections avec, pour chacune, ses références, ses tableaux et ses
  relations inverses (réponse à `list_collections`).
- `describeCollection(name)` : le détail d'une collection (champs sans les secrets, tableaux, relations) ; collection
  inconnue → `ToolInputError` (réponse à `describe_collection`).

### 7.8 `pipeline.js` — contrôler, tester, exécuter une requête

Constantes : `MAX_STAGES = 40`, `MAX_ROWS = 5000`, `MAX_TIME_MS = 15000` (durée maximale de chaque requête MongoDB),
`COUNT_CAP = 10000` (plafond des comptages), `MAX_SAMPLE_DEPTH = 2`, `MAX_PARALLEL_QUERIES = 4`.

- `isHexId(value)` (interne) : vrai si c'est un identifiant de 24 caractères hexadécimaux.
- `convertExtensions(node, allowedIds)` (interne) : parcourt le pipeline et remplace les « conventions » du projet par de
  vraies valeurs MongoDB :
  - `{"$date": "…"}` → `Date` (lue avec `CompaniDate`, donc à l'heure de Paris si pas de `Z`) ;
  - `{"$oid": "…"}` → `ObjectId`, **seulement** si l'identifiant est dans la question (`allowedIds`) ;
  - `{"$contains": "mots"}` → `{ $regex, $options: 'i' }` via `contains.containsPattern` ;
  - `{"$month": "AAAA-MM"}` (avec une valeur littérale) → `{ $gte, $lt }` via `month.monthBounds` ;
  - refuse `$regex` / `$options` écrits par le modèle, et les identifiants écrits comme de simples chaînes.
- `idsIn(text)` : ensemble des identifiants hexadécimaux présents dans un texte (en minuscules).
- `isPipelineError(e)` : vrai pour une `ToolInputError` ou une erreur MongoDB ; sert à décider qu'une erreur doit être
  renvoyée au modèle plutôt que d'être un bug.
- `preparePipeline(collection, pipeline, allowedIds)` : enchaîne les contrôles du §3 et renvoie le pipeline converti.
- `fieldNames(node, prefix, depth, names)` (interne) : noms des champs d'un document (jusqu'à 2 niveaux, tableaux
  marqués `[]`) ; sert à dire au modèle quelles colonnes sort son pipeline, **sans les valeurs**.
- `runWithLimit(tasks, limit)` (interne) : exécute des tâches asynchrones avec au plus 4 en parallèle, s'arrête de
  démarrer de nouvelles tâches dès qu'une échoue, et garde les résultats dans l'ordre.
- `testPipeline(db, collection, rawPipeline, allowedIds)` : outil `test_pipeline`. Prépare le pipeline, compte les
  lignes **après chaque étape qui change leur nombre** (`$match`, `$unwind`, `$group`, `$count`, `$limit`, `$skip`,
  `$facet`, `$sortByCount`) et à la fin, et exécute un échantillon de 5 lignes pour en lire les noms de champs. Renvoie
  `{ rowCount, stageCounts, outputFields }` : **jamais de valeurs**. Sert au modèle à repérer l'étape où on tombe à 0.
- `decryptValues(node)` (interne) : parcourt un résultat et déchiffre les chaînes qui ont la forme d'une valeur chiffrée
  (via `decryptValue`) ; si le texte déchiffré ressemble à du JSON, il est parsé.
- `runPipeline(db, collection, rawPipeline, allowedIds)` : outil `submit_pipeline`. Prépare, exécute avec une limite de
  5 001 lignes (une de plus que le maximum, pour savoir si on a tronqué), retire les secrets, déchiffre, renvoie
  `{ documents, truncated }`.
- Exporte aussi `MAX_ROWS`.

### 7.9 `pipelineGuard.js` — « est-ce une requête en lecture seule ? »

- `PipelineGuardError` : erreur (sous-classe de `ToolInputError`).
- `ALLOWED_STAGES` : étapes autorisées (`$match`, `$lookup`, `$unwind`, `$project`, `$group`, `$replaceRoot`, `$count`,
  `$sort`, `$limit`, `$addFields`, `$set`, `$unset`, `$skip`, `$sortByCount`, `$facet`).
- `FORBIDDEN_KEYS` : opérateurs interdits **à n'importe quelle profondeur** (`$where`, `$function`, `$accumulator`, `$out`,
  `$merge`, `$unionWith`, `$graphLookup`, `$jsonSchema`, `$arrayToObject`, `$setField`).
- `assertNoForbiddenKeys(node)` (interne) : parcourt l'arbre et refuse ces opérateurs.
- `assertReadOnlyPipeline(pipeline, allowedCollections)` : vérifie que chaque étape est dans la liste, qu'un `$lookup`
  n'utilise que les clés `from`, `localField`, `foreignField`, `as`, `let`, `pipeline` et vise une collection de la liste
  blanche, **récursivement** dans les sous-pipelines de `$lookup` et de `$facet`.

### 7.10 `secrets.js` — ne jamais lire un secret

- `secretPaths()` : chemins des champs marqués `secret: true` dans `config.js` (aujourd'hui `local.password` et
  `refreshSessions`).
- `isSecretName`, `parentsOf`, `isSecretParent`, `isWholeDocument` (internes) : reconnaissent un nom de secret, un
  champ **parent** d'un secret (`local`, qui contient `local.password`) et les références à un document entier
  (`$$ROOT`, `$$CURRENT`).
- `refuse(name)` / `refuseWhole(name)` (internes) : fabriquent le message d'erreur destiné au modèle.
- `assertNoSecretReference(node, paths)` : parcourt le pipeline (clés **et** valeurs) et refuse toute référence à un
  secret, à un parent de secret, ou à un document entier. Seul le test d'existence (`{ "$exists": true }`) est autorisé
  sur un secret.
- `removeSecrets(node, paths)` : **seconde ligne de défense** appliquée aux résultats : supprime, à toute profondeur,
  toute clé qui porte le nom d'un secret, même si le modèle a renommé ou déplacé la colonne.

### 7.11 `masking.js` — masquer les données personnelles de la question

- `PATTERNS` : expressions régulières des emails, IBAN et téléphones français ; `TOKEN_REGEX` : forme des jetons
  (`<EMAIL_1>`, `<IBAN_1>`, `<PHONE_1>`).
- `mapStrings(node, fn)` (interne) : applique une fonction à toutes les chaînes d'une structure.
- `createMasker()` : crée un masqueur propre à **une question**, avec deux fonctions :
  - `mask(text)` : remplace chaque valeur trouvée par un jeton (la même valeur reçoit toujours le même jeton) ;
  - `unmaskDeep(node)` : remet les vraies valeurs dans une structure (arguments d'outil envoyés par le modèle,
    réponse texte finale).

### 7.12 `decryption.js` — champs chiffrés

- `EncryptionKeyError` : erreur « `ENCRYPTION_KEY` manquante ».
- `decryptValue(value, mode)` : si la chaîne a la forme d'une valeur chiffrée (`32 hexadécimaux:hexadécimaux`),
  la déchiffre avec le helper existant `src/helpers/encryption.js` ; sans clé → `EncryptionKeyError` ; valeur illisible →
  `'[illisible]'`. Les autres valeurs sont renvoyées telles quelles. Le déchiffrement se fait **après** la requête,
  côté serveur : le modèle ne voit jamais ces valeurs.

### 7.13 `contains.js` — la recherche « `$contains` »

- `normalize(text)` (interne) : minuscules, ligatures `œ`/`æ`, accents retirés.
- `searchWords(text)` (interne) : découpe en mots ; ignore les mots d'une lettre sauf s'il n'y a que ça.
- `charPattern(char)` / `wordPattern(word)` (internes) : fabriquent, pour chaque lettre, l'ensemble des variantes
  (majuscule, accents, ligatures). Un mot de 5 lettres ou plus est réduit à ses 4 premières lettres (pour trouver les
  variantes : « Établissement » ↔ « Etab »).
- `containsPattern(text)` : renvoie une expression régulière (`^(?=…)(?=…)`) qui exige **tous** les mots, dans
  n'importe quel ordre, chacun au début d'un mot du texte. Les caractères spéciaux sont neutralisés.

### 7.14 `month.js`
- `monthBounds('AAAA-MM')` : début du mois et début du mois suivant, à l'heure de Paris (`CompaniDate`). Utilisé par
  `{"$month": "AAAA-MM"}`.

### 7.15 `connection.js` — la base de l'assistant
- `getAssistantDb()` : renvoie la base à interroger. Si `ASSISTANT_MONGODB_URI` est définie, ouvre (une seule fois,
  même si deux questions arrivent en même temps) une connexion dédiée, qui doit être un **utilisateur MongoDB en lecture
  seule**. Sinon, en production : erreur ; hors production : repli sur la connexion principale avec un avertissement dans
  les logs.

## 8. Variables d'environnement à connaître

| Variable | Rôle |
|---|---|
| `ANTHROPIC_API_KEY` | clé de l'API Anthropic (obligatoire) |
| `ASSISTANT_LLM_MODEL` | modèle utilisé (obligatoire) |
| `ASSISTANT_MONGODB_URI` | connexion MongoDB **en lecture seule** (obligatoire en production) |
| `ASSISTANT_AGENT_MAX_TURNS` | nombre maximum de tours du modèle (12 par défaut) |
| `ENCRYPTION_KEY` | clé de chiffrement déjà utilisée par l'API, nécessaire pour déchiffrer téléphone, adresse, IBAN… |

## 9. Les tests

Aucun test n'appelle la vraie API Anthropic ni une vraie base de données : le modèle (`chat`) est remplacé par un stub
`sinon`, et la base par une fausse base dont `aggregate` est un stub (sauf le test d'intégration de la route, qui utilise
la base de tests habituelle mais remplace `AssistantHelper.ask`).

| Fichier de test | Ce qu'il vérifie |
|---|---|
| `tests/unit/helpers/assistant/agent.test.js` | La boucle complète avec un modèle simulé : exploration puis test puis soumission ; la question est envoyée masquée au modèle et démasquée dans le pipeline ; un refus d'outil est renvoyé au modèle (avec valeurs masquées) ; message précis si le pipeline est une chaîne JSON invalide ; arrêt si la question prend trop de temps (horloge simulée) ; erreur MongoDB renvoyée au modèle ; journalisation d'une réponse vide ; arrêt au nombre maximum de tours ; erreur de clé de chiffrement remontée sans masquer un vrai bug ; glossaire présent dans le prompt |
| `.../pipeline.test.js` | `isPipelineError`, `idsIn`, `testPipeline` (conversion des conventions, comptages, noms de champs seulement, 4 requêtes en parallèle au plus, premier échec rapporté), refus des pipelines invalides, `runPipeline` (secrets retirés, déchiffrement, ligne en plus, troncature, clé manquante) |
| `.../pipelineGuard.test.js` | Étapes autorisées, écritures refusées, `$lookup` hors liste blanche, opérateurs qui créent des noms de champs, JavaScript côté serveur, y compris imbriqués |
| `.../secrets.test.js` | `secretPaths`, `assertNoSecretReference` (cas acceptés et refusés : secret, parent, `$$ROOT`), `removeSecrets` (profondeur, alias, déplacement) |
| `.../masking.test.js` | Masquage et démasquage, même jeton pour la même valeur, jeton inconnu laissé tel quel |
| `.../contains.test.js` | `$contains` : casse, accents, ligatures, ordre des mots, début de mot, caractères spéciaux |
| `.../llm.test.js` | Corps envoyé à Claude et valeurs renvoyées ; erreurs si clé ou modèle manquants ; trois cas de 503 (erreur, injoignable, délai) |
| `.../schemaDescription.test.js` | Description des collections sans secret, avec valeurs possibles et mention « chiffré » ; collection inconnue refusée |
| `.../config.test.js` | **Cohérence entre `config.js` et les modèles Mongoose** : collections existantes sous leur vrai nom, champs existants, tableaux et sous-champs existants, références valides, relations cohérentes |
| `.../glossary.test.js` | Le glossaire est lu tel quel, bien formé, court, sans donnée personnelle |
| `.../prompt.test.js` | Le prompt contient la date, le glossaire, les limites d'étapes et les consignes clés |
| `tests/integration/assistant.test.js` | Route `POST /assistant/ask` : 200 pour VENDOR_ADMIN avec le résultat attendu ; 400 avec la raison si la question ne peut pas être traitée ; 400 pour payload invalide (manquant, trop court, trop long, champ inconnu) ; **403 pour tous les autres rôles** |
| `tests/unit/helpers/authorization.test.js` | La liste des droits contient `assistant:edit` |

Comment les tests s'articulent avec le code : `agent.test.js` est le test « de bout en bout » du cœur (il passe par
`pipeline`, `secrets`, `masking`, `schemaDescription` avec une fausse base) ; les autres fichiers testent une pièce
isolée. `config.test.js` est le garde-fou qui empêche `config.js` de dériver quand un modèle Mongoose change : s'il
échoue après une modification de modèle, il faut mettre `config.js` à jour.

## 10. Pour situer cette PR

La fonctionnalité est livrée en plusieurs PR enchaînées :
1. **COM-4357 (cette PR)** : `POST /assistant/ask`, synchrone, réservé à VENDOR_ADMIN.
2. Suite : exécution **asynchrone** (la requête renvoie un identifiant de tâche, le front interroge ensuite le résultat), pour
   éviter la limite de 30 s du routeur Heroku.
3. Suite : enregistrement d'un export avec ses paramètres (mois, date, texte).
4. Suite : liste et relance des exports enregistrés (VENDOR_ADMIN et TOM), puis suppression.

## 11. Points d'attention pour la relecture

- `agent.js` : ordre des opérations dans la boucle ; les erreurs « renvoyées au modèle » doivent toutes être des
  erreurs attendues (`isPipelineError`) ; les vraies erreurs doivent remonter.
- `pipeline.js` : l'ordre de `preparePipeline` (les secrets sont vérifiés **avant** la conversion, le garde-fou **après**).
- `secrets.js` / `pipelineGuard.js` : exhaustivité des protections ; toute évolution de MongoDB (nouvel opérateur) est à
  réévaluer.
- `config.js` : toute nouvelle collection doit être décrite avec soin (`secret`, `encrypted`) et passe par
  `config.test.js`.
- `connection.js` : le comportement hors production (repli sur la connexion principale) ne protège que par le garde-fou.
- Le glossaire et le prompt sont du **contenu métier** : ils méritent une relecture fonctionnelle, pas seulement technique.
