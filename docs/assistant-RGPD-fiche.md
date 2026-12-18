# Assistant d'export (IA) — fiche flux de données, pour relecture DPO / juridique

Document technique, rédigé d'après le code des branches COM-4357 (question → requête → résultat) et COM-4358 (enregistrement des requêtes). Il décrit **ce que fait le code** ; il ne contient **aucune appréciation de conformité**. Les points marqués « à vérifier » n'ont pas pu l'être.

## 1. Finalité et utilisateur.rice.s

- Finalité : permettre à un.e administrateur.rice de la plateforme (rôle `VENDOR_ADMIN`) d'obtenir un export de données en posant une demande en français, sans écrire de requête.
- Droits : poser une demande et enregistrer un export = `VENDOR_ADMIN`. Consulter et relancer un export enregistré = `VENDOR_ADMIN` et `TRAINING_ORGANISATION_MANAGERx`.
- Les données interrogées sont celles de la base Compani (formations, structures, apprenant.e.s, formateur.rice.s, facturation, questionnaires).

## 2. Flux de données

1. L'utilisateur.rice saisit une demande (3 à 500 caractères) dans la webapp.
2. L'API remplace dans la demande les **emails, IBAN et numéros de téléphone** par des jetons (`<EMAIL_1>`…). Les **noms et adresses de personnes ne sont pas masqués** ; la page affiche un avertissement.
3. L'API envoie à **Anthropic** (service de modèle de langage, par appel API) : la demande masquée, la description des collections et champs, un glossaire métier, la date du jour.
4. Le modèle écrit une requête de lecture. L'API la vérifie (lecture seule, collections et opérations autorisées, champs secrets refusés), l'exécute sur la base, puis renvoie **au modèle uniquement** : nombres de lignes, **noms** de champs du résultat, messages d'erreur.
5. Les **résultats (valeurs) ne sont jamais envoyés à Anthropic.** Ils sont renvoyés au navigateur de l'utilisateur.rice, qui peut les exporter en CSV.
6. Les champs chiffrés en base (IBAN, BIC, téléphone, adresse des utilisateur.rice.s…) sont **déchiffrés** dans le résultat affiché et exporté.

## 3. Données personnelles concernées

- Dans la **demande** envoyée à Anthropic : celles que l'utilisateur.rice y écrit. Les emails, IBAN et téléphones sont masqués ; un nom ou une adresse écrit(e) dans la demande part en clair.
- Dans les **résultats** (sans quitter Compani) : identité, email, téléphone, adresse, IBAN/BIC, informations de formation et de facturation, réponses et commentaires de questionnaires, selon la demande.
- Champs jamais lisibles : mot de passe haché et sessions de connexion (marqués secrets).

## 4. Sous-traitant et transfert

- Sous-traitant : Anthropic (appels API). L'accès passe par des clés API propres à Compani.
- **À vérifier** : accord de traitement des données (DPA) applicable à l'usage par API ; lieu de traitement et garanties en cas de transfert hors UE ; durée de conservation des demandes et réponses côté Anthropic, et option éventuelle de rétention nulle ; utilisation ou non des données pour l'entraînement des modèles dans l'offre souscrite ; réglages du compte d'organisation auquel les clés sont liées.

## 5. Conservation et traces côté Compani

- **Journaux serveur** (code de COM-4357) : événements techniques (démarrage et fin de l'agent, durée, nombre de tours, motif de refus). Ils ne contiennent ni l'identité de la personne, ni la demande, ni les résultats. Le motif de refus est le texte rédigé par le modèle et peut reprendre des éléments de la demande.
- **Pas de journal d'audit** « qui a demandé quoi, quand » dans COM-4357. À décider : une trace est-elle nécessaire pour des exports de données personnelles ?
- **Exports enregistrés** (COM-4358, modèle `AssistantQuery`) : titre, texte de la demande, requête, périmètre, paramètres, identifiant du créateur, nombre d'exécutions, dernière exécution. Aucune durée de conservation n'est définie dans le code. Le texte de la demande peut contenir des données personnelles saisies par l'utilisateur.rice.
- Les résultats ne sont pas stockés : ils sont recalculés à chaque exécution.
- Le CSV téléchargé n'est plus protégé par la plateforme.

## 6. Mesures techniques en place

- Accès limité par rôle, côté API et côté interface.
- Requêtes en lecture seule (étapes autorisées en liste blanche, écriture refusée, plafond de lignes, délai maximal) ; connexion dédiée en lecture seule **obligatoire en production** (le code refuse de démarrer sans elle).
- Masquage des emails, IBAN et téléphones dans la demande.
- Champs secrets interdits par nom ; les résultats ne passent pas par le modèle.
- Neutralisation des formules dans l'export CSV (injection de formules de tableur).

## 7. Points ouverts (décisions attendues)

1. Noms et adresses de personnes non masqués dans la demande : accepter, renforcer l'avertissement, ou ajouter une détection ?
2. Journal d'audit des demandes et des exports : oui/non, et durée de conservation.
3. Durée de conservation et purge des exports enregistrés.
4. Politique d'usage du CSV déchiffré (stockage, partage).
5. Vérifications contractuelles Anthropic (§ 4).
6. Inscription au registre des traitements (nouvelle finalité, nouveau sous-traitant), mise à jour de la politique de confidentialité et de la liste des sous-traitants, nécessité d'une analyse d'impact : à instruire par le DPO.
7. Le champ `loginCode` (code de connexion mobile) est exposé en clair dans la configuration et n'est pas encore marqué secret ; un correctif a été proposé, non appliqué à la date de rédaction.
