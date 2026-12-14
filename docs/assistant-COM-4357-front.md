# Assistant — partie front (webapp), PR COM-4357

Document pour relire la partie `compani-webapp` de la PR COM-4357. À lire avec [assistant-COM-4357.md](assistant-COM-4357.md) (partie API).

Commit concerné : `COM-4357: new tab to export with ai` (6 fichiers, +263 −1). Aucun test automatisé n'existe côté webapp pour cette fonctionnalité (ni unitaire ni Cypress) : la relecture est donc la seule vérification, et le comportement n'a pas été testé dans un navigateur dans cette session.

## 1. Ce que voit l'utilisateur.rice

Un.e VENDOR_ADMIN ouvre l'onglet **Exports → « Poser une question »** :

1. une bannière rappelle que la question part au modèle de langage et que **les résultats ne lui sont jamais envoyés** ;
2. un champ texte (3 à 500 caractères) et un bouton « Interroger » (Ctrl+Entrée marche aussi) ;
3. pendant l'attente, le bouton est en chargement ;
4. à la réponse : le nombre de résultats, le « Périmètre interrogé », un tableau, un bouton « Exporter en CSV », et un panneau repliable « Détail de la requête » qui montre le JSON de la requête exécutée.

Particularité : **le tableau n'a pas de colonnes connues à l'avance.** La requête est écrite par le modèle à chaque question, donc les champs renvoyés changent d'une question à l'autre.

## 2. Fichiers

| Fichier | Rôle |
|---|---|
| `src/core/api/Assistant.js` | Appel HTTP `POST /assistant/ask` |
| `src/core/helpers/assistant.js` | Transforme les documents renvoyés en colonnes + lignes de tableau, et en lignes CSV |
| `src/modules/vendor/pages/ni/assistant/Assistant.vue` | La page : formulaire, appel, affichage, export |
| `src/modules/vendor/router/routes.js` | Route `ni/exports/assistant` (nom `ni assistant`) |
| `src/modules/vendor/composables/MenuItems.js` | Entrée de menu « Poser une question », visible si `isVendorAdmin` |
| `src/core/helpers/rbac.js` | `ni assistant` ajouté à `vendorAdminRoutes` (accès réservé au rôle VENDOR_ADMIN) |

### Comment ils s'enchaînent

```
MenuItems.js ──(lien "ni assistant")──> routes.js ──> Assistant.vue
rbac.js : autorise la route "ni assistant" au VENDOR_ADMIN

Assistant.vue
   ├─ submit()  ──> api/Assistant.js ask() ──> POST /assistant/ask (API)
   │                    renvoie { spec, result: { documents, scope } }
   ├─ documents ──> helpers/assistant.js buildTable() ──> { columns, rows } ──> <ni-simple-table>
   └─ exportCsv() ─> helpers/assistant.js toCsvRows() ──> helpers/file.js downloadCsv()
```

La route API vérifie aussi le droit `assistant:edit` (VENDOR_ADMIN) : le front masque la page, mais c'est l'API qui protège.

## 3. `src/core/api/Assistant.js`

- `ask(payload)` : `POST ${API_HOSTNAME}/assistant/ask` avec `{ question }`, retourne `response.data.data`, c'est-à-dire `{ spec, result: { documents, scope } }` (voir le document API, §6). `spec` est la requête exécutée (collection, pipeline, éventuellement `limit`), `scope` une phrase décrivant le périmètre.

## 4. `src/core/helpers/assistant.js` (fonction par fonction)

Fonctions pures, sans Vue : ce sont les seules qui contiennent de la logique.

- **Clé `rowId`** (dans `buildTable`, et `row-key="rowId"` dans le template) : clé technique ajoutée à chaque ligne (son numéro). Quasar exige une clé unique par ligne (`row-key`), or les documents n'ont pas forcément de `_id` (une agrégation peut tout remodeler).
- **`isPlainObject(value)`** : vrai pour un objet qui n'est ni `null` ni tableau.
- **`flatten(node, prefix)`** : aplatit un document imbriqué en `{ 'chemin.du.champ': valeur }`.
  - objet → on descend, le chemin est suffixé par `.clé` ;
  - valeur simple → `{ [chemin]: valeur }` ;
  - tableau vide → `{ [chemin]: [] }` ;
  - tableau non vide → chaque élément est aplati, puis les valeurs de même chemin sont **regroupées dans un tableau** : `[{ a: 1 }, { a: 2 }]` devient `{ a: [1, 2] }`. C'est ce qui permet d'afficher une liste jointe (ex. plusieurs créneaux) dans une seule cellule.
- **`formatDate(value)`** : formate avec `CompaniDate` ; `JJ/MM/AAAA` si l'heure est `00:00`, sinon `JJ/MM/AAAA HH:mm`. L'heure affichée est celle du navigateur.
- **`formatCell(value)`** : texte affiché dans une cellule. `null`/`undefined` → vide ; tableau → éléments formatés séparés par `, ` ; booléen → `Oui`/`Non` ; chaîne au format ISO UTC (`…T…Z`) → date formatée ; le reste → `String(value)`.
- **`buildTable(documents)`** : voir §5.
- **`toCsvCell(value)`** : une cellule CSV. Deux protections :
  1. si le texte commence par `=`, `@`, ou `+`/`-` **non suivi d'un chiffre**, on préfixe par `'` : sinon Excel l'interprèterait comme une formule (injection de formule CSV) ;
  2. si le texte contient `;`, `"` ou un retour à la ligne, il est entouré de guillemets (les `"` sont doublés). Le séparateur est `;` car `downloadCsv` joint avec `;`.
- **`toCsvRows(columns, rows)`** : tableau de lignes pour `downloadCsv` : première ligne = libellés des colonnes, puis une ligne par ligne du tableau (valeur lue par `column.name`).

## 5. Pourquoi le tableau est construit par une fonction

D'habitude, dans cette webapp, les colonnes sont écrites à la main dans le composant (`columns = [{ name, label, field, ... }]`) parce que l'on sait quels champs afficher. Ici ce n'est pas possible : les champs dépendent de la requête que le modèle a écrite pour la question. Une question sur les factures renvoie `number`, `netInclTaxes`… une question sur les apprenant.e.s renvoie autre chose.

`buildTable(documents)` fait donc, à chaque réponse :

1. aplatit chaque document (`flatten`) ;
2. **découvre les colonnes** en parcourant les chemins dans l'ordre d'apparition (`columnNames`) ;
3. fabrique les lignes : chaque valeur est passée par `formatCell`, et on ajoute `rowId` ;
4. déclare une colonne par chemin : `{ name, label: name, field: row => row[name], align: 'left' }`. Le libellé est le chemin technique du champ (ex. `company.name`), faute de libellé métier connu.

Remarque : `field` est une fonction, mais un simple texte (`field: name`) devrait donner le même résultat pour Quasar (non vérifié dans cette session) ; c'est un point à trancher en relecture.

Dans `Assistant.vue`, `table = computed(() => buildTable(documents))` : colonnes et lignes se recalculent à chaque nouvelle réponse.

## 6. `Assistant.vue` (fonction par fonction)

Template : bannière d'information → champ question → bouton → bannière d'erreur → (si réponse) en-tête résumé + bouton CSV, périmètre, bannière « résultat limité », tableau, détail de la requête.

État (`ref`) : `question`, `loading`, `errorMessage`, `response`.

Valeurs calculées :
- **`isQuestionValid`** : question (sans espaces de bord) entre 3 et 500 caractères. La limite 500 est aussi posée sur le champ (`maxlength`) ; elle doit rester cohérente avec l'API.
- **`documents`** : `response.result.documents` (ou `[]`).
- **`table`, `columns`, `rows`** : résultat de `buildTable`.
- **`summary`** : « Aucun résultat » ou « N résultat(s) ».
- **`isLimited`** : vrai si `response.spec.limit` existe ; affiche la bannière orange « Résultat limité à N lignes : affinez votre question ». Le champ `limit` vient de l'API (voir le document API pour son origine).
- **`scope`** : phrase « Périmètre interrogé » renvoyée par l'API, affichée si non vide.
- **`specJson`** : `spec` en JSON indenté, pour le panneau « Détail de la requête » (permet à l'utilisateur.rice de vérifier ce qui a été exécuté).

Méthodes :
- **`submit()`** : ne fait rien si la question est invalide ou si un appel est en cours. Sinon : `loading = true`, efface l'erreur et l'ancienne réponse, appelle `Assistant.ask`. Gestion des erreurs :
  - **400** → affiche le message de l'API (ex. « question ambiguë », collection refusée…) ou un message par défaut ;
  - **503** → message de l'API ou « momentanément indisponible ou trop long » (le modèle ou le délai de 120 s côté API) ;
  - autre → `NotifyNegative` générique.
  Dans tous les cas `loading` repasse à `false` (`finally`).
- **`exportCsv()`** : `downloadCsv(toCsvRows(columns, rows), 'assistant.csv')`. On exporte **ce qui est affiché** (valeurs déjà formatées : dates en `JJ/MM/AAAA`, `Oui`/`Non`).

Le tableau utilise le composant existant `ni-simple-table` (`@components/table/SimpleTable`) avec `rowsPerPage: 0` (pas de pagination, tout est affiché) et `row-key = rowId`.

## 7. Routage, menu, droits

- `routes.js` : `path: 'ni/exports/assistant'`, `name: 'ni assistant'`, composant chargé à la demande, `meta.parent: 'exports'` (la page apparaît dans l'espace Exports), cookies `alenvi_token` et `refresh_token` requis comme les autres pages vendor.
- `MenuItems.js` : l'entrée n'est ajoutée que si `isVendorAdmin.value`.
- `rbac.js` : `{ name: 'ni assistant' }` dans `vendorAdminRoutes`. Les autres rôles vendor (ex. TOM) n'ont pas accès à la page.

## 8. Points d'attention pour la relecture

1. **Aucun test** côté front. Les fonctions de `helpers/assistant.js` sont pures et facilement testables (aplatissement, formatage, neutralisation de formule CSV) ; ce serait la première chose à ajouter.
2. **Sécurité CSV** : la neutralisation des formules (`toCsvCell`) est la seule protection ; elle ne s'applique qu'à l'export, pas à l'affichage (Vue échappe le HTML dans les cellules).
3. **Dates** : seules les chaînes ISO terminées par `Z` sont reconnues ; une date renvoyée sous une autre forme s'affiche telle quelle. L'affichage suit le fuseau du navigateur.
4. **Libellés de colonnes techniques** (`company.name`) : choix assumé car les champs sont libres, mais moins lisible qu'un libellé métier.
5. **Limite de lignes** : le tableau affiche tout sans pagination ; l'API plafonne le nombre de lignes (voir document API, `MAX_ROWS`), ce qui borne la taille de la page.
6. **Relation avec les PR suivantes** : les composants de relance (exports enregistrés, paramètres) ne sont pas dans cette PR ; cette page ne contient que la question et le résultat.
