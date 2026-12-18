/* eslint-disable max-len */
const Course = require('../../models/Course');
const Company = require('../../models/Company');
const SubProgram = require('../../models/SubProgram');
const Step = require('../../models/Step');
const Activity = require('../../models/Activity');
const Questionnaire = require('../../models/Questionnaire');
const CourseHistory = require('../../models/CourseHistory');
const CoursePayment = require('../../models/CoursePayment');
const CourseBillingItem = require('../../models/CourseBillingItem');
const TrainerPayment = require('../../models/TrainerPayment');
const Role = require('../../models/Role');
const { CIVILITY_OPTIONS } = require('../../models/schemaDefinitions/identity');
const {
  PRESENT,
  MISSING,
  GROUP,
  TRAINEE,
  ORIGIN_OPTIONS,
  MOBILE_CONNECTION_MODE,
  CARD_TEMPLATES,
  TIMELINE_OPTIONS,
  CREATION_METHOD_TYPES,
  TRAINER_ROLES,
} = require('../constants');

const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
const num = description => ({ type: 'number', description });
const bool = description => ({ type: 'boolean', description });
const date = description => ({ type: 'date', description });
const oneOf = (description, values) => ({ type: 'string', description, enum: values });
const id = description => ({ type: 'objectId', description });
const ref = (to, description, { array = false } = {}) => ({
  type: 'objectId',
  ref: to,
  description,
  ...(array ? { array: true } : {}),
});

const STATUS = SubProgram.STATUS_TYPES;

module.exports = {
  collections: {
    // ---------------------------------------------------------------- Formations
    courses: {
      model: 'Course',
      arrays: {
        interruptions: {
          description: 'Interruptions (pauses) de la formation (une interruption sans endDate est en cours)',
          fields: {
            startDate: date('Début de l’interruption'),
            endDate: date('Fin de l’interruption (absente si l’interruption est en cours)'),
          },
        },
        rolesPerTrainer: {
          description: 'Rôle(s) de chaque formateur·rice sur la formation',
          fields: {
            trainer: ref('users', 'Formateur·rice'),
            roles: { type: 'string', description: 'Rôles sur la formation (liste)', enum: TRAINER_ROLES, array: true },
          },
        },
        prices: {
          description: 'Prix de la formation par structure',
          fields: {
            company: ref('companies', 'Structure'),
            trainerFees: num('Frais de formateur'),
            global: num('Prix global'),
          },
        },
        billingPurchaseList: {
          description: 'Coûts de la formation (lignes d’achat)',
          fields: {
            billingItem: ref('coursebillingitems', 'Article de facturation'),
            price: num('Prix'),
            count: num('Quantité'),
            description: str('Description'),
            trainer: ref('users', 'Formateur·rice concerné·e (ligne issue d’un ordre de mission)'),
          },
        },
      },
      description: 'Formations (sessions de formation) proposées par Compani.',
      relations: {
        slots: {
          to: 'courseslots',
          localField: '_id',
          foreignField: 'course',
          array: true,
          description: 'Créneaux de la formation',
        },
      },
      fields: {
        _id: id('Identifiant de la formation'),
        subProgram: ref('subprograms', 'Sous-programme suivi'),
        studyTrack: ref('studytracks', 'Parcours type'),
        companies: ref('companies', 'Structures clientes (absent pour une formation e-learning de type inter_b2c : voir accessRules, et usercompanies pour la structure des apprenants)', { array: true }),
        accessRules: ref('companies', 'Structures ayant accès à une formation e-learning (type inter_b2c). Liste vide : accès ouvert à toutes les structures. Dit qui peut s\'y inscrire, pas qui la suit réellement', { array: true }),
        holding: ref('holdings', 'Société-mère ou groupe de structures (formation intra_holding uniquement)'),
        trainees: ref('users', 'Stagiaires inscrit.e.s à la formation, toutes structures confondues (pour une formation inter, on ne sait pas de quelle structure vient chaque stagiaire : passer par attendances.company pour filtrer par structure)', { array: true }),
        trainers: ref('users', 'Formateur.rice.s', { array: true }),
        tutors: ref('users', 'Tuteur.rice.s', { array: true }),
        contact: ref('users', 'Contact de la formation'),
        operationsRepresentative: ref('users', 'Chargé.e des opérations'),
        salesRepresentative: ref('users', 'Chargé.e d’accompagnement'),
        companyRepresentative: ref('users', 'Chargé.e de formation structure'),
        type: oneOf(
          'Type de formation : intra (une structure), inter_b2b (plusieurs structures), intra_holding (structures d’une société-mère ou d’un groupe), single (individuelle), inter_b2c (e-learning rattaché à un programme, sans structure : les apprenant.e.s s\'y inscrivent eux-mêmes, avec un accès ouvert à toutes les structures ou limité à accessRules)',
          Course.COURSE_TYPES
        ),
        format: oneOf('Format : blended (mixte) ou strictly_e_learning (100 % e-learning)', Course.COURSE_FORMATS),
        tradeName: str('Nom commercial (tradeName) de la formation'),
        estimatedStartDate: date('Date de début estimée'),
        archivedAt: date('Date d’archivage (absent si la formation n’est pas archivée)'),
        misc: str('Note libre sur la formation'),
        isAbandoned: bool('Formation abandonnée'),
        maxTrainees: num('Nombre maximal de stagiaires'),
        expectedBillsCount: num('Nombre de factures attendues'),
        certificateGenerationMode: oneOf(
          'Mode de génération des certificats de réalisation : global ou monthly (mensuel)',
          Course.CERTIFICATE_GENERATION_MODE
        ),
        createdAt: date('Date de création'),
        updatedAt: date('Date de dernière modification'),
      },
    },

    courseslots: {
      model: 'CourseSlot',
      arrays: {
        trainerBillings: {
          description: 'Facturation du créneau par formateur·rice : uniquement pour les créneaux de formation individuelle (un créneau qui en a un est facturé). Pour une formation collective, la facture est rattachée à la formation : voir trainerbills.course',
          fields: {
            trainer: ref('users', 'Formateur·rice'),
            trainerBill: ref('trainerbills', 'Facture du ou de la formateur·rice'),
          },
        },
      },
      description: 'Créneaux (séances datées) d’une formation.',
      fields: {
        _id: id('Identifiant du créneau'),
        course: ref('courses', 'Formation du créneau'),
        step: ref('steps', 'Étape du programme'),
        trainees: ref('users', 'Stagiaires du créneau : quasiment jamais renseigné (28 créneaux sur 44 000), ne pas s\'en servir pour savoir qui est inscrit à une formation (utiliser courses.trainees) ni qui a assisté (utiliser attendances)', { array: true }),
        trainers: ref('users', 'Formateur.rice.s du créneau', { array: true }),
        startDate: date('Début du créneau (absent si le créneau est à planifier)'),
        endDate: date('Fin du créneau'),
        'address.fullAddress': str('Adresse complète du lieu'),
        'address.city': str('Ville du lieu'),
        createdAt: date('Date de création'),
      },
    },

    attendances: {
      model: 'Attendance',
      description: 'Émargements : présence ou absence d’un.e stagiaire à un créneau. Sert à savoir qui a effectivement suivi une formation.',
      fields: {
        _id: id('Identifiant de l’émargement'),
        trainee: ref('users', 'Stagiaire'),
        courseSlot: ref('courseslots', 'Créneau'),
        company: ref('companies', 'Structure du ou de la stagiaire pour cet émargement'),
        status: oneOf('Statut : present ou missing (absent)', [PRESENT, MISSING]),
        createdAt: date('Date de saisie'),
      },
    },

    attendancesheets: {
      model: 'AttendanceSheet',
      description: 'Feuilles d’émargement. Les fichiers et signatures ne sont pas exposés.',
      fields: {
        _id: id('Identifiant de la feuille'),
        course: ref('courses', 'Formation'),
        trainee: ref('users', 'Stagiaire (feuille individuelle)'),
        trainer: ref('users', 'Formateur.rice'),
        companies: ref('companies', 'Structures', { array: true }),
        date: date('Date de la feuille'),
        origin: oneOf('Origine : webapp ou mobile', ORIGIN_OPTIONS),
        createdAt: date('Date de création'),
      },
    },

    completioncertificates: {
      model: 'CompletionCertificate',
      description: 'Certificats de réalisation. Les fichiers ne sont pas exposés.',
      fields: {
        _id: id('Identifiant du certificat'),
        course: ref('courses', 'Formation'),
        trainee: ref('users', 'Stagiaire'),
        month: str('Mois du certificat, au format MM-AAAA (ex. 03-2026)'),
        vaeSupportRemainingMinutes: num('Minutes d’accompagnement VAE restantes'),
        createdAt: date('Date de création'),
      },
    },

    coursehistories: {
      model: 'CourseHistory',
      description: 'Historique des modifications d’une formation (créneaux, stagiaires, structures, formateur.rice.s, interruption).',
      fields: {
        _id: id('Identifiant de l’événement'),
        course: ref('courses', 'Formation'),
        createdBy: ref('users', 'Auteur.rice de la modification'),
        trainee: ref('users', 'Stagiaire concerné.e'),
        trainer: ref('users', 'Formateur.rice concerné.e'),
        company: ref('companies', 'Structure concernée'),
        action: oneOf('Type de modification', CourseHistory.schema.path('action').enumValues),
        'slot.startDate': date('Début du créneau concerné'),
        'slot.endDate': date('Fin du créneau concerné'),
        interruptionDate: date('Date d’interruption ou de reprise de la formation'),
        createdAt: date('Date de la modification'),
      },
    },

    studytracks: {
      model: 'StudyTrack',
      description: 'Parcours types d’un sous-programme.',
      fields: {
        _id: id('Identifiant du parcours'),
        subProgram: ref('subprograms', 'Sous-programme'),
        name: str('Nom du parcours'),
        isDefault: bool('Parcours par défaut du sous-programme'),
        isReusable: bool('Parcours réutilisable'),
        createdAt: date('Date de création'),
      },
    },

    // ---------------------------------------------------------------- Structures et personnes
    companies: {
      model: 'Company',
      arrays: {
        debitMandates: {
          description: 'Mandats de prélèvement SEPA (le fichier n’est pas exposé)',
          fields: {
            rum: str('Référence unique du mandat (RUM)'),
            createdAt: date('Date de création'),
            signedAt: date('Date de signature'),
          },
        },
      },
      description: 'Structures clientes (EHPAD, services à domicile, structures du handicap...).',
      fields: {
        _id: id('Identifiant de la structure'),
        salesRepresentative: ref('users', 'Chargé.e d’accompagnement'),
        billingRepresentatives: ref('users', 'Chargé.e.s de facturation', { array: true }),
        name: str('Raison sociale de la structure'),
        type: oneOf('Type de structure : company (entreprise) ou association', Company.COMPANY_TYPES),
        iban: str('IBAN', { encrypted: 'text' }),
        bic: str('BIC', { encrypted: 'text' }),
        'address.fullAddress': str('Adresse complète'),
        'address.zipCode': str('Code postal'),
        'address.city': str('Ville'),
        createdAt: date('Date de création'),
      },
    },

    users: {
      model: 'User',
      description: 'Comptes utilisateur.rice.s (apprenant.e.s, formateur.rice.s, équipe). Contient des données personnelles : à renvoyer uniquement si la demande les réclame.',
      fields: {
        _id: id('Identifiant du compte'),
        'identity.firstname': str('Prénom'),
        'identity.lastname': str('Nom de famille'),
        'identity.title': oneOf('Civilité : mr, mrs ou couple', CIVILITY_OPTIONS),
        'local.email': str('Adresse email'),
        'local.password': str('Mot de passe haché : seul le test d’existence est possible (compte avec ou sans mot de passe)', { secret: true }),
        refreshSessions: str('Session : seul le test d’existence est possible', { secret: true }),
        loginCode: str('Code de connexion à l’application mobile (absent si le compte n’en a pas)'),
        iban: str('IBAN', { encrypted: 'text' }),
        bic: str('BIC', { encrypted: 'text' }),
        biography: str('Biographie', { encrypted: 'text' }),
        'contact.countryCode': str('Indicatif pays du téléphone'),
        'role.client': ref('roles', 'Rôle sur l’interface client (ex. client_admin, coach, auxiliary)'),
        'role.vendor': ref('roles', 'Rôle sur l’interface Compani (ex. vendor_admin, training_organisation_manager, trainer)'),
        'role.holding': ref('roles', 'Rôle sur l’interface société mère (holding_admin)'),
        'contact.phone': str('Téléphone', { encrypted: 'text' }),
        'contact.address.fullAddress': str('Adresse complète', { encrypted: 'json' }),
        'contact.address.street': str('Rue', { encrypted: 'json' }),
        'contact.address.zipCode': str('Code postal', { encrypted: 'json' }),
        'contact.address.city': str('Ville', { encrypted: 'json' }),
        origin: oneOf('Origine de création du compte : webapp ou mobile', ORIGIN_OPTIONS),
        isProgramEditor: bool('Peut éditer les programmes'),
        firstMobileConnectionDate: date('Date de première connexion à l’application mobile'),
        firstMobileConnectionMode: oneOf(
          'Mode de première connexion mobile',
          MOBILE_CONNECTION_MODE
        ),
        createdAt: date('Date de création du compte'),
      },
    },

    usercompanies: {
      model: 'UserCompany',
      description: 'Périodes de rattachement d’un.e utilisateur.rice à une structure : sert à connaître la structure d’un.e apprenant.e, notamment pour une formation e-learning qui n’a pas de structure propre.',
      fields: {
        user: ref('users', 'Compte'),
        company: ref('companies', 'Structure'),
        startDate: date('Début du rattachement'),
        endDate: date('Fin du rattachement (absent si toujours en cours)'),
      },
    },

    holdings: {
      model: 'Holding',
      description: 'Sociétés-mères (aussi appelées groupes de structures).',
      fields: {
        _id: id('Identifiant du groupe'),
        name: str('Nom du groupe'),
        address: str('Adresse du groupe'),
        createdAt: date('Date de création'),
      },
    },

    companyholdings: {
      model: 'CompanyHolding',
      description: 'Rattachement d’une structure à une société-mère (groupe).',
      fields: {
        holding: ref('holdings', 'Société-mère (groupe)'),
        company: ref('companies', 'Structure'),
        createdAt: date('Date de création'),
      },
    },

    // ---------------------------------------------------------------- Catalogue
    programs: {
      model: 'Program',
      arrays: {
        tradeNames: {
          description: 'Noms commerciaux du programme',
          fields: { name: str('Nom commercial') },
        },
      },
      description: 'Programmes de formation du catalogue (ex. « Cœur de métier - POEI Domicile »).',
      fields: {
        _id: id('Identifiant du programme'),
        subPrograms: ref('subprograms', 'Sous-programmes', { array: true }),
        name: str('Nom du programme'),
        description: str('Description du programme'),
        learningGoals: str('Objectifs pédagogiques'),
        archivedAt: date('Date d’archivage (absent si le programme n’est pas archivé)'),
        createdAt: date('Date de création'),
      },
    },

    subprograms: {
      model: 'SubProgram',
      arrays: {
        trainerPriceVersions: {
          description: 'Versions des tarifs horaires des formateur·rice·s, par date d’effet',
          fields: { effectiveDate: date('Date d’effet de cette version') },
          arrays: {
            prices: {
              description: 'Tarifs horaires par étape et par rôle',
              fields: {
                step: ref('steps', 'Étape'),
                role: oneOf('Rôle du ou de la formateur·rice', TRAINER_ROLES),
                hourlyAmount: num('Tarif horaire'),
              },
            },
          },
        },
        hourlyPaymentPlans: {
          description: 'Plans de paiement horaires',
          fields: {
            _id: id('Identifiant du plan (référencé par coursebills.hourlyPaymentPlan)'),
            name: str('Nom du plan'),
            elearningPrice: num('Prix e-learning'),
            elearningLimit: num('Limite e-learning, en secondes'),
          },
          arrays: {
            prices: {
              description: 'Tarifs horaires par étape',
              fields: { step: ref('steps', 'Étape'), hourlyAmount: num('Tarif horaire') },
            },
          },
        },
        paymentPlans: {
          description: 'Plans de paiement (échéanciers)',
          fields: { prices: { type: 'number', description: 'Montants des échéances (liste)', array: true } },
        },
      },
      description: 'Sous-programmes (versions d’un programme).',
      relations: {
        program: {
          to: 'programs',
          localField: '_id',
          foreignField: 'subPrograms',
          array: false,
          description: 'Programme auquel appartient le sous-programme',
        },
      },
      fields: {
        _id: id('Identifiant du sous-programme'),
        steps: ref('steps', 'Étapes', { array: true }),
        name: str('Nom du sous-programme'),
        status: oneOf('Statut : draft (brouillon) ou published (publié)', STATUS),
        subjectToVat: bool('Soumis à la TVA'),
        archivedAt: date('Date d’archivage (absent si non archivé)'),
        createdAt: date('Date de création'),
      },
    },

    steps: {
      model: 'Step',
      description: 'Étapes d’un sous-programme.',
      fields: {
        _id: id('Identifiant de l’étape'),
        activities: ref('activities', 'Activités', { array: true }),
        name: str('Nom de l’étape'),
        type: oneOf('Type d’étape : e_learning, on_site (présentiel) ou remote (distanciel)', Step.STEP_TYPES),
        status: oneOf('Statut : draft (brouillon) ou published (publié)', STATUS),
        theoreticalDuration: num('Durée théorique, en secondes'),
        durationCountedPerTrainer: bool('Durée comptée par formateur.rice'),
        createdAt: date('Date de création'),
      },
    },

    activities: {
      model: 'Activity',
      description: 'Activités pédagogiques d’une étape e-learning.',
      fields: {
        _id: id('Identifiant de l’activité'),
        cards: ref('cards', 'Cartes', { array: true }),
        name: str('Nom de l’activité'),
        type: oneOf('Type d’activité', Activity.ACTIVITY_TYPES),
        status: oneOf('Statut : draft (brouillon) ou published (publié)', STATUS),
        createdAt: date('Date de création'),
      },
    },

    cards: {
      model: 'Card',
      arrays: {
        qcAnswers: {
          description: 'Réponses proposées (QCM / QCU)',
          fields: { text: str('Texte de la réponse'), isCorrect: bool('Bonne réponse') },
        },
        gapAnswers: {
          description: 'Réponses du texte à trous',
          fields: { text: str('Texte de la réponse'), isCorrect: bool('Bonne réponse') },
        },
        orderedAnswers: {
          description: 'Réponses à remettre dans l’ordre',
          fields: { text: str('Texte de la réponse') },
        },
      },
      description: 'Cartes pédagogiques (contenu des activités). Les médias ne sont pas exposés.',
      fields: {
        _id: id('Identifiant de la carte'),
        template: oneOf('Modèle de carte', CARD_TEMPLATES.map(template => template.value)),
        title: str('Titre'),
        question: str('Question'),
        text: str('Texte de la carte'),
        backText: str('Texte du verso (flashcard)'),
        gappedText: str('Texte à trous'),
        explanation: str('Explication de la réponse'),
        isMandatory: bool('Réponse obligatoire'),
        canSwitchAnswers: bool('Les réponses peuvent être permutées'),
        isQuestionAnswerMultipleChoiced: bool('Question à réponses multiples'),
        isChronological: bool('Ordre chronologique attendu'),
        allowOtherAnswer: bool('Autorise une autre réponse'),
        createdAt: date('Date de création'),
      },
    },

    activityhistories: {
      model: 'ActivityHistory',
      arrays: {
        questionnaireAnswersList: {
          description: 'Réponses aux cartes questionnaire de l’activité',
          fields: {
            card: ref('cards', 'Carte (question)'),
            answerList: { type: 'string', description: 'Réponses (liste)', array: true },
          },
        },
        quizzAnswersList: {
          description: 'Réponses aux cartes quiz de l’activité',
          fields: {
            card: ref('cards', 'Carte (question)'),
            answerList: { type: 'string', description: 'Réponses (liste)', array: true },
          },
        },
      },
      description: 'Activités réalisées par les apprenant.e.s (score et durée). Les réponses ne sont pas exposées.',
      fields: {
        user: ref('users', 'Apprenant.e'),
        activity: ref('activities', 'Activité réalisée'),
        date: date('Date de réalisation'),
        score: num('Score'),
        duration: num('Durée, en secondes'),
      },
    },

    // ---------------------------------------------------------------- Questionnaires
    questionnaires: {
      model: 'Questionnaire',
      description: 'Questionnaires (attentes, fin de formation, auto-positionnement).',
      fields: {
        _id: id('Identifiant du questionnaire'),
        program: ref('programs', 'Programme concerné'),
        cards: ref('cards', 'Cartes', { array: true }),
        name: str('Nom du questionnaire'),
        status: oneOf('Statut : draft (brouillon) ou published (publié)', STATUS),
        type: oneOf('Type de questionnaire', Questionnaire.QUESTIONNAIRE_TYPES),
        publishedAt: date('Date de publication'),
        archivedAt: date('Date d’archivage'),
        createdAt: date('Date de création'),
      },
    },

    questionnairehistories: {
      model: 'QuestionnaireHistory',
      arrays: {
        questionnaireAnswersList: {
          description: 'Réponses, une par carte du questionnaire',
          fields: {
            card: ref('cards', 'Carte (question)'),
            answerList: { type: 'string', description: 'Réponses du ou de la stagiaire (liste) : note en texte (carte survey) ou texte libre (carte open_question)', array: true },
            trainerAnswerList: { type: 'string', description: 'Réponses du ou de la formateur·rice (liste)', array: true },
          },
        },
      },
      description: 'Questionnaires remplis par les stagiaires : une réponse par carte dans questionnaireAnswersList (answerList : pour une carte survey, une note en texte, de 1 à 5 ou de 1 à 10 selon la carte ; pour une carte open_question, le texte libre) et le commentaire du ou de la formateur·rice.',
      fields: {
        _id: id('Identifiant de la réponse'),
        course: ref('courses', 'Formation'),
        user: ref('users', 'Stagiaire'),
        questionnaire: ref('questionnaires', 'Questionnaire'),
        company: ref('companies', 'Structure'),
        origin: oneOf('Origine : webapp ou mobile', ORIGIN_OPTIONS),
        timeline: oneOf('Moment : start_course, end_course ou unknown', TIMELINE_OPTIONS),
        isValidated: bool('Réponse validée'),
        trainerComment: str('Commentaire du ou de la formateur·rice'),
        createdAt: date('Date de réponse'),
      },
    },

    // ---------------------------------------------------------------- Facturation de formation
    coursebills: {
      model: 'CourseBill',
      arrays: {
        billingPurchaseList: {
          description: 'Lignes d’achat de la facture',
          fields: {
            billingItem: ref('coursebillingitems', 'Article de facturation'),
            price: num('Prix'),
            percentage: num('Pourcentage'),
            count: num('Quantité'),
            description: str('Description'),
          },
        },
      },
      description: 'Factures de formation.',
      relations: {
        payments: {
          to: 'coursepayments',
          localField: '_id',
          foreignField: 'courseBill',
          array: true,
          description: 'Paiements rattachés à la facture (un paiement réglé est au statut received)',
        },
        courseCreditNote: {
          to: 'coursecreditnotes',
          localField: '_id',
          foreignField: 'courseBill',
          array: false,
          description: 'Avoir de la facture, s\'il y en a un (une facture avec avoir est considérée comme réglée en totalité)',
        },
      },
      fields: {
        _id: id('Identifiant de la facture'),
        course: ref('courses', 'Formation facturée'),
        companies: ref('companies', 'Structures concernées', { array: true }),
        'payer.company': ref('companies', 'Structure qui paie'),
        'payer.fundingOrganisation': ref('coursefundingorganisations', 'Organisme financeur qui paie'),
        number: str('Numéro de facture (absent tant que la facture n’est pas émise)'),
        billedAt: date('Date de facturation'),
        maturityDate: date('Date d’échéance'),
        'mainFee.price': num('Prix unitaire du tarif principal'),
        'mainFee.percentage': num('Pourcentage du tarif principal'),
        'mainFee.count': num('Quantité du tarif principal'),
        'mainFee.countUnit': oneOf('Unité de la quantité : group ou trainee', [GROUP, TRAINEE]),
        'mainFee.description': str('Description du tarif principal'),
        vat: num('TVA'),
        sendingDates: date('Dates d’envoi de la facture (liste)'),
        hourlyPaymentPlan: id('Identifiant du plan de paiement horaire du sous-programme'),
        createdAt: date('Date de création'),
      },
    },

    coursepayments: {
      model: 'CoursePayment',
      description: 'Paiements de factures de formation.',
      fields: {
        _id: id('Identifiant du paiement'),
        courseBill: ref('coursebills', 'Facture payée'),
        companies: ref('companies', 'Structures', { array: true }),
        number: str('Numéro du paiement'),
        date: date('Date du paiement'),
        netInclTaxes: num('Montant TTC'),
        nature: oneOf('Nature : refund (remboursement) ou payment (paiement)', CoursePayment.schema.path('nature').enumValues),
        type: oneOf('Moyen de paiement', CoursePayment.COURSE_PAYMENT_TYPES),
        status: oneOf('Statut du paiement : pending (En attente), received (Reçu : paiement réglé), xml_generated (Fichier XML associé : prélèvement en cours), cancelled (Annulé)', CoursePayment.COURSE_PAYMENT_STATUS),
      },
    },

    coursecreditnotes: {
      model: 'CourseCreditNote',
      description: 'Avoirs de formation.',
      fields: {
        _id: id('Identifiant de l’avoir'),
        courseBill: ref('coursebills', 'Facture concernée'),
        companies: ref('companies', 'Structures', { array: true }),
        number: str('Numéro de l’avoir'),
        date: date('Date de l’avoir'),
        misc: str('Note libre sur l’avoir'),
      },
    },

    coursebillingitems: {
      model: 'CourseBillingItem',
      description: 'Articles de facturation de formation.',
      fields: {
        _id: id('Identifiant de l’article'),
        name: str('Nom de l’article'),
        type: oneOf('Type d’article', CourseBillingItem.COURSE_BILLING_ITEM_TYPES),
      },
    },

    coursefundingorganisations: {
      model: 'CourseFundingOrganisation',
      description: 'Organismes financeurs de formation.',
      fields: {
        _id: id('Identifiant de l’organisme'),
        name: str('Nom de l’organisme'),
        address: str('Adresse de l’organisme'),
        billingInfos: str('Informations de facturation'),
      },
    },

    // ---------------------------------------------------------------- Formateur.rice.s
    trainerbills: {
      model: 'TrainerBill',
      description: 'Factures déposées par les formateur.rice.s. Les fichiers ne sont pas exposés.',
      fields: {
        _id: id('Identifiant de la facture formateur.rice'),
        trainer: ref('users', 'Formateur.rice'),
        course: ref('courses', 'Formation facturée : renseignée pour une facture de formation collective (absente sinon)'),
        courseSlots: ref('courseslots', 'Créneaux facturés : renseignés pour une facture de formation individuelle (absents sinon)', { array: true }),
        number: str('Numéro de facture'),
        amount: num('Montant'),
        submittedAt: date('Date de dépôt (envoi) de la facture par le ou la formateur·rice'),
      },
    },

    trainermissions: {
      model: 'TrainerMission',
      description: 'Ordres de mission des formateur.rice.s. Les fichiers ne sont pas exposés.',
      fields: {
        _id: id('Identifiant de la mission'),
        trainer: ref('users', 'Formateur.rice'),
        courses: ref('courses', 'Formations concernées', { array: true }),
        createdBy: ref('users', 'Créé par'),
        date: date('Date de la mission'),
        fee: num('Rémunération'),
        creationMethod: oneOf('Mode de création : upload ou generation', CREATION_METHOD_TYPES),
        cancelledAt: date('Date d’annulation (absent si la mission n’est pas annulée)'),
      },
    },

    trainerpayments: {
      model: 'TrainerPayment',
      description: 'Paiements des factures de formateur.rice.s.',
      fields: {
        _id: id('Identifiant du paiement'),
        trainerBill: ref('trainerbills', 'Facture payée'),
        number: str('Numéro du paiement'),
        amount: num('Montant'),
        date: date('Date du paiement'),
        status: oneOf('Statut du paiement', TrainerPayment.TRAINER_PAYMENT_STATUS),
      },
    },

    trainingcontracts: {
      model: 'TrainingContract',
      description: 'Conventions de formation (le fichier n’est pas exposé).',
      fields: {
        _id: id('Identifiant de la convention'),
        course: ref('courses', 'Formation'),
        company: ref('companies', 'Structure'),
        startDate: date('Date de début de la convention'),
        createdAt: date('Date de création'),
      },
    },

    vendorcompanies: {
      model: 'VendorCompany',
      description: 'Informations légales et bancaires de Compani (configuration générale de facturation).',
      fields: {
        _id: id('Identifiant'),
        billingRepresentative: ref('users', 'Référent.e facturation'),
        name: str('Raison sociale'),
        'address.fullAddress': str('Adresse complète'),
        'address.zipCode': str('Code postal'),
        'address.city': str('Ville'),
        siret: str('SIRET'),
        activityDeclarationNumber: str('Numéro de déclaration d’activité'),
        iban: str('IBAN', { encrypted: 'text' }),
        bic: str('BIC', { encrypted: 'text' }),
        ics: str('Identifiant créancier SEPA (ICS)', { encrypted: 'text' }),
        shareCapital: num('Capital social'),
        vat: num('TVA'),
      },
    },

    xmlsepafileinfos: {
      model: 'XmlSEPAFileInfos',
      description: 'Fichiers XML de prélèvements SEPA (nom du fichier et paiements inclus).',
      fields: {
        _id: id('Identifiant du fichier'),
        coursePayments: ref('coursepayments', 'Paiements inclus', { array: true }),
        name: str('Nom du fichier'),
        createdAt: date('Date de création'),
      },
    },

    roles: {
      model: 'Role',
      description: 'Rôles des comptes (ex. vendor_admin, trainer, client_admin).',
      fields: {
        _id: id('Identifiant du rôle'),
        name: str('Nom du rôle'),
        interface: oneOf('Interface : client, vendor ou holding', Role.schema.path('interface').enumValues),
      },
    },

    trainerpaymentsxmlfileinfos: {
      model: 'TrainerPaymentsXmlFileInfos',
      description: 'Fichiers XML de virements aux formateur.rice.s (nom du fichier et paiements inclus).',
      fields: {
        _id: id('Identifiant du fichier'),
        trainerPayments: ref('trainerpayments', 'Paiements inclus', { array: true }),
        name: str('Nom du fichier'),
        createdAt: date('Date de création'),
      },
    },
  },
};
