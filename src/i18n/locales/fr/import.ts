export default {
  tabs: {
    chesscom: 'Chess.com',
    lichess: 'Lichess',
    pgn: 'Fichier PGN',
  },
  actions: {
    viewLibrary: 'Voir la bibliothèque',
    analyzeNextGame: 'Analyser la partie suivante',
    tryAgain: 'Réessayer',
    cancel: 'Annuler',
    moreOptions: 'Plus d’options',
    hideOptions: 'Masquer les options',
    sync: 'Synchroniser les parties',
    syncing: 'Synchronisation…',
    syncLichess: 'Synchroniser les parties Lichess',
    choosePgnFile: 'Choisir un fichier PGN',
    importPgn: 'Importer des parties PGN',
    importing: 'Importation…',
  },
  counts: {
    games: { one: '{count} partie', other: '{count} parties' },
    months: { one: '{count} mois', other: '{count} mois' },
    gamesImported: { one: '{count} partie importée', other: '{count} parties importées' },
    skippedParenthetical: { one: ' ({count} ignorée)', other: ' ({count} ignorées)' },
    skippedSuffix: { one: ', {count} ignorée', other: ', {count} ignorées' },
  },
  ranges: {
    months3: '3 mois',
    months6: '6 mois',
    months12: '12 mois',
    all: 'Tous',
  },
  range: {
    lastMonths: 'Derniers {months} mois',
    allMonths: 'Tous les mois',
  },
  importPanel: {
    sourceLabel: 'Source d’import des parties',
  },
  sync: {
    sectionLabel: 'Synchroniser les parties Chess.com',
    usernameLabel: 'Nom d’utilisateur Chess.com',
    usernamePlaceholder: 'ex. alexmorgan',
    help: 'Parties standard publiques uniquement · aucune connexion requise.',
    howFarBack: 'Jusqu’où remonter',
    rangeHelp:
      '6 mois suffisent généralement pour commencer. « Tous » peut prendre plus de temps sur un compte volumineux.',
    progressPreparing: 'Préparation de la synchronisation…',
    progressArchives: 'Récupération des archives Chess.com…',
    progressMonth: 'Synchronisation de {month} · {completed} sur {months}',
    progressLabel: 'Progression de la synchronisation',
    complete:
      'Synchronisation terminée — {games} depuis {months}. Bibliothèque : {totalGamesWord}.',
    noGamesYet:
      'Aucune partie standard publique trouvée pour {username} pour l’instant. Essayez une autre source d’import ou ajoutez un fichier PGN.',
    noGamesAll:
      'Aucune partie standard Chess.com trouvée pour {username}. Essayez une autre source d’import ou ajoutez un fichier PGN.',
    noGamesRange:
      'Aucune partie standard Chess.com trouvée pour {username} sur cette période. Essayez une période plus large ou ajoutez un fichier PGN.',
  },
  lichess: {
    sectionLabel: 'Synchroniser les parties Lichess',
    usernameLabel: 'Nom d’utilisateur Lichess',
    usernamePlaceholder: 'ex. Thibault',
    help: 'Parties Lichess publiques uniquement · aucune connexion requise · jusqu’aux 1000 parties les plus récentes.',
    rangeHelp:
      '6 mois suffisent généralement pour commencer. « Tous » remonte à tout l’historique, limité à vos 1000 parties les plus récentes.',
    progressFetching: 'Récupération des parties Lichess…',
    progressSaving: 'Enregistrement des parties…',
    progressLabel: 'Progression de la synchronisation Lichess',
    complete:
      'Synchronisation Lichess terminée — {imported}{skipped}. Bibliothèque : {total}.{capped}',
    capped:
      ' Seules les 1000 parties les plus récentes sont affichées — réduisez la période pour les parties plus anciennes.',
    noGamesAll:
      'Aucune partie standard Lichess trouvée pour {username}. Essayez une autre source d’import ou ajoutez un fichier PGN.',
    noGamesRange:
      'Aucune partie standard Lichess trouvée pour {username} sur cette période. Essayez une période plus large ou choisissez une autre source.',
  },
  pgn: {
    sectionLabel: 'Importer des parties PGN',
    fileLabel: 'Fichier PGN',
    fileHelp:
      'Exportez au format PGN depuis En Croissant, Lichess ou toute application d’échecs. Parties standard uniquement ; jusqu’à 5 Mo.',
    noFileSelected: 'Aucun fichier sélectionné',
    usernameLabel: 'Votre nom d’utilisateur (facultatif)',
    usernamePlaceholder: 'ex. alexmorgan',
    usernameHelp:
      'Sert à vous reconnaître comme Blancs ou Noirs dans chaque partie. En cas de non-correspondance, le camp de repli est utilisé.',
    fallbackLegend: 'Camp de repli',
    noGames:
      'Aucune partie standard trouvée dans ce fichier PGN{skipped}. Essayez un autre export ou une autre source.',
    summary: {
      one: '{count} partie importée{skipped}. Bibliothèque : {total}.',
      other: '{count} parties importées{skipped}. Bibliothèque : {total}.',
    },
    importFailed: 'Impossible d’importer ce fichier PGN.',
  },
  shared: {
    partialGamesMonths: 'Importé : {games} depuis {months} avant l’arrêt de la synchronisation.',
    partialGames: 'Importé : {games} avant l’arrêt de la synchronisation.',
    partialMonths:
      'Vérifié : {months} avant l’arrêt de la synchronisation ; 0 partie standard importée.',
    partialNone: 'La synchronisation s’est arrêtée avant l’import de la moindre partie.',
    retryRemaining: 'Réessayez pour terminer les mois restants.',
    cancelledWithGames:
      'Synchronisation annulée après l’import de {games}. Votre bibliothèque conserve les parties déjà importées.',
    cancelled: 'Synchronisation annulée. Votre bibliothèque existante est inchangée.',
    storageQuota:
      'Le stockage de votre navigateur est plein ou indisponible. Libérez de l’espace ou exportez une sauvegarde, puis réessayez.',
  },
  validation: {
    chesscomUsername: 'Entrez un nom d’utilisateur Chess.com valide (lettres, chiffres, _ ou -).',
    chesscomUsernameShort: 'Entrez un nom d’utilisateur Chess.com valide.',
    lichessUsername: 'Entrez un nom d’utilisateur Lichess valide (lettres, chiffres, _ ou -).',
    lichessUsernameShort: 'Entrez un nom d’utilisateur Lichess valide.',
    choosePgnFile: 'Choisissez d’abord un fichier PGN.',
    pgnEmpty: 'Ce fichier PGN est vide.',
    pgnTooLarge: 'Ce fichier PGN est trop volumineux (max 5 Mo).',
    pgnTooManyGames: 'Ce fichier PGN contient trop de parties (max {max}).',
    pgnReadFailed: 'Impossible de lire ce fichier.',
  },
  errors: {
    syncFailed: 'Échec de la synchronisation. Veuillez réessayer.',
    chesscom: {
      notFound:
        'Impossible de trouver ce nom d’utilisateur Chess.com. Vérifiez l’orthographe et réessayez.',
      rateLimited:
        'Chess.com limite les requêtes pour le moment. Patientez une minute et réessayez.',
      network: 'Impossible de joindre Chess.com. Vérifiez votre connexion et réessayez.',
      httpError: 'Chess.com a renvoyé une erreur{statusPart}. Veuillez réessayer.',
      httpStatusPart: ' (HTTP {status})',
      unexpected: 'Chess.com a renvoyé une réponse inattendue. Veuillez réessayer plus tard.',
      rawNetwork: 'Impossible de joindre Chess.com.',
      rawNotFound: 'Utilisateur ou ressource Chess.com introuvable.',
      rawRateLimited: 'Chess.com limite les requêtes.',
      rawHttpError: 'La requête Chess.com a échoué avec le code HTTP {status}.',
      rawUnexpected: 'Chess.com a renvoyé une réponse inattendue.',
      rawUnsafeUrl: 'Chess.com a renvoyé une URL d’archive inattendue.',
    },
    lichess: {
      notFound:
        'Impossible de trouver ce nom d’utilisateur Lichess. Vérifiez l’orthographe et réessayez.',
      rateLimited: 'Lichess limite les requêtes pour le moment. Patientez une minute et réessayez.',
      network: 'Impossible de joindre Lichess. Vérifiez votre connexion et réessayez.',
      httpError: 'Lichess a renvoyé une erreur{statusPart}. Veuillez réessayer.',
      httpStatusPart: ' (HTTP {status})',
      unexpected: 'Lichess a renvoyé une réponse inattendue. Veuillez réessayer plus tard.',
      rawNetwork: 'Impossible de joindre Lichess.',
      rawNotFound: 'Utilisateur Lichess introuvable.',
      rawRateLimited: 'Lichess limite les requêtes.',
      rawHttpError: 'La requête Lichess a échoué avec le code HTTP {status}.',
      rawUnexpected: 'Lichess a renvoyé une réponse inattendue.',
    },
  },
  mappers: {
    unknownPlayer: 'Inconnu',
  },
};
