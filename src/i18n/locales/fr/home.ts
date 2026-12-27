export default {
  page: {
    overline: 'Étude des échecs',
    title: {
      welcomeBack: 'Bon retour',
      welcomeBackWithHandle: 'Bon retour, {handle}',
      welcome: 'Bienvenue sur Chess Shinpo',
    },
    description: {
      returning:
        'Analysez votre dernière partie, faites vos puzzles du jour et gardez votre série d’étude.',
      new: 'Importez vos parties depuis chess.com, Lichess ou des fichiers PGN, repérez où vous avez perdu du terrain et entraînez-vous sur les positions exactes que vous avez manquées.',
    },
    loading: 'Chargement de l’accueil…',
  },
  shared: {
    openingUnknown: 'Ouverture inconnue',
    vsOpponent: 'contre {opponent}',
    progress: 'Progression',
  },
  status: {
    analyzed: 'Analysée',
    analysisFailed: 'Analyse échouée',
    paused: 'En pause',
    notAnalyzed: 'Non analysée',
  },
  activity: {
    title: 'Activité récente',
    empty: 'Analysez une partie ou résolvez un puzzle pour démarrer votre fil d’activité.',
    kind: {
      analysis: 'Analyse',
      puzzle: 'Puzzle',
    },
  },
  daily: {
    region: 'Puzzle du jour',
    kicker: {
      due: 'Puzzle du jour',
      preview: 'Aperçu du puzzle',
    },
    chip: {
      due: 'À faire maintenant',
      next: 'À venir',
    },
    boardAria: 'Position du puzzle, trait aux {side}',
    toMove: 'Trait aux {side}',
    meta: '{theme} · à partir du coup {move}',
    nextReview: 'Prochaine révision {date}',
    solve: 'Résoudre le puzzle',
    open: 'Ouvrir les puzzles',
  },
  dashboard: {
    practiceKicker: 'Entraînement',
    noPuzzlesTitle: 'Aucun puzzle pour l’instant',
    noPuzzlesAnalyze: 'Analysez une partie pour transformer vos erreurs en puzzles à travailler.',
    noPuzzlesReview:
      'Ouvrez votre dernière partie pour l’analyser ou lancer une analyse plus poussée.',
  },
  onboarding: {
    getStarted: 'Premiers pas',
    hero: {
      titleWithHandle: 'Votre bibliothèque attend sa première partie.',
      title: 'Transformez votre dernière partie en prochaine leçon.',
      textWithHandle:
        'Importez vos parties publiques chess.com ou Lichess, ou ajoutez un export PGN, pour commencer à les analyser. Stockfish analyse chaque coup localement et transforme vos erreurs en exercices.',
      text: 'Importez vos parties publiques chess.com ou Lichess, ou un export PGN, analysez-les localement avec Stockfish et passez vos erreurs en revue coup par coup.',
    },
    emptyNotice:
      'Aucune partie standard publique n’a été trouvée pour {handles} pour l’instant. Essayez une plage plus large ou une autre source d’import ci-dessous.',
    stepKicker: 'Étape 1 · Importer',
    importTitle: 'Importez vos parties',
    importText:
      'Synchronisez des parties publiques chess.com ou Lichess, ou importez un export PGN. Aucun mot de passe ni connexion requis — les parties restent dans ce navigateur.',
    goToDashboard: 'Aller au tableau de bord',
    howItWorks: 'Comment ça marche',
    steps: {
      import: {
        title: 'Importer',
        text: 'Connectez chess.com ou Lichess, ou importez un export PGN depuis n’importe quelle application d’échecs.',
      },
      analyze: {
        title: 'Analyser',
        text: 'Stockfish analyse chaque coup localement dans votre navigateur et note chaque erreur.',
      },
      practice: {
        title: 'S’entraîner',
        text: 'Les positions que vous avez manquées deviennent des puzzles de répétition espacée et des leçons par thème.',
      },
    },
    browseLessons: 'Parcourir les leçons par thème →',
  },
  keepData: {
    kicker: 'Gardez vos données',
    title: 'Protégez votre bibliothèque locale',
    text: 'Chess Shinpo conserve vos parties, analyses et puzzles dans ce navigateur, sur cet appareil. Demandez un stockage persistant pour limiter le risque d’effacement par le navigateur, et exportez une sauvegarde que vous pourrez restaurer à tout moment.',
    persisted: 'Le stockage persistant est activé pour cet appareil.',
    protected: 'Stockage protégé',
    keep: 'Conserver les données sur cet appareil',
    export: 'Exporter la sauvegarde',
    dontShowAgain: 'Ne plus afficher',
    exportNotice: 'Sauvegarde exportée — {games}, {puzzles}.',
    puzzleCount: {
      one: '{count} puzzle',
      other: '{count} puzzles',
    },
    exportError: 'Impossible d’exporter votre sauvegarde.',
  },
  lastGame: {
    label: 'Dernière partie',
    sparklineAria: {
      one: 'Tendance de précision sur la dernière partie analysée',
      other: 'Tendance de précision sur les {count} dernières parties analysées',
    },
    notAnalyzedDetail:
      'Pas encore analysée. Lancez Stockfish localement pour trouver les moments qui ont décidé cette partie.',
    analyzedAtDepth: 'Analysée à la profondeur {depth}',
    review: 'Revoir la dernière partie',
    analyze: 'Analyser la dernière partie',
  },
  features: {
    kicker: 'Dans Chess Shinpo',
    title: 'Tout ce qu’il faut pour progresser',
    listLabel: 'Points forts',
    review: {
      title: 'Analyse de partie',
      text: 'Stockfish note chaque coup localement et signale les erreurs exactes qui ont décidé la partie.',
    },
    puzzles: {
      title: 'Puzzles issus de vos parties',
      text: 'Chaque gaffe et erreur devient un puzzle programmé pour une révision espacée.',
    },
    lessons: {
      title: 'Leçons par thème',
      text: 'Repérez le schéma derrière vos erreurs répétées avec des exemples tirés de vos parties.',
    },
    progress: {
      title: 'Tendances de progression',
      text: 'Suivez votre précision, votre taux de gaffes par phase et votre maîtrise dans le temps.',
    },
  },
  quick: {
    region: 'Actions rapides',
    gameHint: {
      analyzed: '{accuracy} % de précision · {outcome}',
      failed: 'Analyse échouée — relancez depuis les parties',
      paused: 'Analyse en pause — reprenez depuis les parties',
      notAnalyzed: 'Pas encore analysée',
    },
    gameReview: 'Analyse de partie',
    puzzles: 'Puzzles',
    lessons: 'Leçons',
    openGames: 'Ouvrir les parties',
    syncHint: 'Synchronisez et analysez vos parties chess.com',
    dueCount: '{count} à revoir',
    allCaughtUp: 'Tout est à jour',
    noPuzzles: 'Aucun puzzle pour l’instant',
    puzzleCount: {
      one: '{count} puzzle issu de vos parties',
      other: '{count} puzzles issus de vos parties',
    },
    unlockPuzzles: 'Analysez une partie pour débloquer des puzzles',
    noThemes: 'Aucun thème pour l’instant',
    themeHint: {
      one: '{mastery} % de maîtrise · {count} thème',
      other: '{mastery} % de maîtrise · {count} thèmes',
    },
    buildLessons: 'Analysez vos erreurs pour créer des leçons par thème',
    progressHint: 'Tendance de précision, phases et statistiques d’étude',
  },
  recent: {
    title: 'Parties récentes',
    analyzedSummary: {
      one: 'Parties analysées : {analyzed} sur {count}',
      other: 'Parties analysées : {analyzed} sur {count}',
    },
    allGames: 'Toutes les parties',
    resultAria: 'Résultat : {result}',
    accuracy: 'précision',
  },
  stats: {
    region: 'Statistiques d’étude',
    accuracy: 'Précision',
    accuracyAverage: {
      one: 'Moyenne de la dernière partie',
      other: 'Moyenne des {count} dernières parties',
    },
    accuracyEmpty: 'Analysez une partie pour voir votre précision',
    blunderRate: 'Taux de gaffes',
    blunderRateHint: 'Vos coups dans les parties analysées',
    puzzlesSolved: 'Puzzles résolus',
    noReviews: 'Aucune révision pour l’instant',
    puzzleAttempts: {
      one: '{count} tentative',
      other: '{count} tentatives',
    },
    streak: 'Série',
    streakHint: {
      empty: 'Résolvez un puzzle ou analysez une partie aujourd’hui',
      one: 'Journée active',
      many: 'Jours d’activité consécutifs',
    },
  },
  themes: {
    title: 'Thèmes les plus faibles',
    kicker: 'Points à travailler',
    listLabel: 'Maîtrise par thème',
    masteryLabel: 'Maîtrise : {theme}',
    mistakeCount: {
      one: '{count} erreur',
      other: '{count} erreurs',
    },
    weakestHint: '{mistakes} · {drop} % de perte moyenne · {due}',
    dueCount: '{count} à revoir',
    caughtUp: 'à jour',
    openLesson: 'Ouvrir la leçon',
    allLessons: 'Toutes les leçons',
  },
  today: {
    label: 'Révision du jour',
    dueTitle: {
      one: '{count} puzzle à réviser',
      other: '{count} puzzles à réviser',
    },
    caughtUp: 'Vous êtes à jour',
    weakestTheme: 'Thème le plus faible : {theme} · {drop} % de perte moyenne.',
    fallbackText: 'Révisez vos erreurs de vos parties récentes.',
    solvedMeta: {
      one: 'Résolu : {solved} sur {count} tentative de révision.',
      other: 'Résolu : {solved} sur {count} tentatives de révision.',
    },
    startReview: 'Commencer la révision',
    openPuzzles: 'Ouvrir les puzzles',
  },
  accuracyDelta: {
    unchanged: 'Aucun changement de précision par rapport à la partie analysée précédente',
    changed: '{delta} par rapport à la partie analysée précédente',
  },
  mistakeSummary: {
    clean: 'Partie propre — aucune erreur signalée.',
    inaccuracy: {
      one: '{count} imprécision',
      other: '{count} imprécisions',
    },
    mistake: {
      one: '{count} erreur',
      other: '{count} erreurs',
    },
    miss: {
      one: '{count} occasion manquée',
      other: '{count} occasions manquées',
    },
    blunder: {
      one: '{count} gaffe',
      other: '{count} gaffes',
    },
  },
};
