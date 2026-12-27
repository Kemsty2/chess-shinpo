export default {
  practiceTabs: {
    label: 'Sections d’entraînement',
    puzzles: 'Puzzles',
    lessons: 'Leçons',
  },
  actions: {
    openGames: 'Ouvrir les parties',
    browseLessons: 'Parcourir les leçons',
    showAllThemes: 'Afficher tous les thèmes',
    backToPuzzles: 'Retour aux puzzles',
  },
  errors: {
    prepareTitle: 'Impossible de préparer les puzzles',
    tryAgain: 'Réessayer',
    refresh: 'Impossible d’actualiser les puzzles : {error}',
    retryRefresh: 'Réessayer l’actualisation',
    prepareFailed: 'Impossible de préparer les puzzles.',
    puzzleNotFound: 'Puzzle introuvable.',
    saveReview: 'Impossible d’enregistrer cette révision.',
  },
  empty: {
    noPuzzlesTitle: 'Aucun puzzle pour l’instant',
    noPuzzlesDescription:
      'Analysez une partie et vos erreurs deviendront des puzzles de révision ici.',
    noDueInThemeTitle: 'Aucun puzzle à réviser pour ce thème',
    noDueInThemeDescription:
      'Aucun puzzle du thème {theme} n’est à réviser pour le moment. Essayez un autre thème ou revenez après votre prochaine révision.',
    caughtUpTitle: 'Vous êtes à jour',
    caughtUpDescription:
      'Aucun puzzle n’est à réviser pour le moment. Analysez une partie ou parcourez les leçons pour ajouter de l’entraînement.',
    puzzleUnavailableTitle: 'Puzzle indisponible',
    puzzleUnavailableDescription:
      'Ce puzzle n’est plus dans votre bibliothèque. Revenez aux puzzles pour en choisir un autre.',
  },
  puzzlesPage: {
    overline: 'Entraînement',
    title: 'Vos puzzles',
    description:
      'Des puzzles construits à partir de vos propres erreurs et révisés par répétition espacée.',
    loading: 'Chargement des puzzles…',
    filterLabel: 'Filtrer les puzzles par thème',
    allThemes: 'Tous les thèmes',
    dueTag: 'à réviser',
    dueReview: 'À réviser',
    readyCount: { one: '{count} puzzle prêt', other: '{count} puzzles prêts' },
    startTextAll:
      'Résolvez des positions issues de vos propres parties. La progression est enregistrée au fur et à mesure.',
    startTextTheme: 'Entraînez-vous sur des positions « {theme} » issues de vos parties.',
    due: 'À réviser',
    total: 'Total',
    themes: 'Thèmes',
    startPuzzles: 'Commencer les puzzles',
  },
  session: {
    summaryLabel: 'Résumé de la session',
    reviewComplete: 'Révision terminée',
    sessionComplete: 'Session terminée',
    solvedOf: 'Résolus : {solved} sur {total}.',
    missedReturn:
      'Les puzzles manqués reviennent dans environ {minutes} minutes pour un nouvel essai.',
    reviewGame: 'Analyser une partie',
    sourceVs: 'De votre partie contre {opponent} · Coup {move}',
    sourceMove: 'Coup {move}',
    sourceGenerated: {
      one: 'Coach IA · {theme} · 1 coup',
      other: 'Coach IA · {theme} · {count} coups',
    },
    solvedSoFar: 'Résolu {solved} jusqu’ici · {total} dans cette session',
  },
  playPage: {
    titleSolve: 'Résoudre des puzzles',
    titleLesson: 'Puzzles de la leçon IA',
    backToOverview: 'Retour à l’aperçu des puzzles',
    backToLesson: 'Retour à la leçon IA',
    kicker: 'Puzzles',
    kickerLesson: 'Leçon IA',
    loading: 'Chargement du puzzle…',
  },
  trainer: {
    label: 'Entraîneur de puzzles',
    dueReview: 'À réviser',
    counter: 'Puzzle {current} sur {total}',
    progressLabel: 'Progression de la session de puzzles',
    startingPosition: 'Position initiale',
    promptStatus: '{title}. {hint}',
    boardDefault: 'Échiquier du puzzle',
    boardAt: 'Échiquier du puzzle : {label}',
    boardBeforePrevious: 'Échiquier du puzzle avant le coup précédent',
    boardAfterMove: 'Échiquier du puzzle après votre coup',
    boardSolutionArrows: 'Échiquier du puzzle avec les flèches de la solution',
    watchPrevious: 'Observez le coup précédent',
    watchPreviousHint: 'Observez le coup précédent.',
    opponentPlays: 'L’adversaire joue {move}.',
    watchOpponentStatus: 'Observez le coup précédent. L’adversaire joue {move}.',
    puzzleSolved: 'Puzzle résolu',
    solutionRevealed: 'Solution dévoilée',
    wrongHint: 'Ce n’est pas le meilleur coup. Réessayez.',
    goodRecoveryHint: 'Bien rattrapé. Toujours marqué comme manqué.',
    foundBestHint: 'Vous avez trouvé le meilleur coup.',
    reviewBestHint: 'Examinez le meilleur coup ci-dessous.',
    findBestHint: 'Trouvez le meilleur coup. Touchez ou déplacez une pièce.',
    findBestMultiHint: 'Trouvez le coup {current} sur {total}. Touchez ou déplacez une pièce.',
    afterOpponentHint: 'L’adversaire a joué {move}. Trouvez le coup {current} sur {total}.',
    aiGenerated: 'Coach IA',
    legalMoves: 'Coups légaux : {moves}.',
    bestLine: 'Meilleure ligne : {line}',
    feedbackWrongTitle: 'Pas tout à fait — réessayez',
    feedbackWrongBody: 'Vous avez joué {move}. Ce n’est pas le meilleur coup.',
    feedbackWrongDetail:
      'Essayez un autre coup ou affichez la solution pour voir le meilleur coup.',
    feedbackCorrectTitle: 'Correct !',
    feedbackRetryTitle: 'Résolu au second essai',
    feedbackRetryBody:
      'Bien rattrapé. Ce puzzle reste marqué comme manqué et reviendra pour révision. {explanation}',
    feedbackRevealedTitle: 'Meilleur coup : {move}',
    incorrectStatus: 'Incorrect — réessayez. Vous avez joué {move}.',
    correctStatus: 'Correct.',
    retryStatus: 'Résolu au second essai. Ce puzzle reste marqué comme manqué.',
    actionsLabel: 'Actions du puzzle',
    retryPuzzle: 'Réessayer le puzzle',
    showSolution: 'Afficher la solution',
    seeResults: 'Voir les résultats',
    nextPuzzle: 'Puzzle suivant',
    movesLabel: 'Coups du puzzle',
    previousMove: 'Coup précédent',
    nextMove: 'Coup suivant',
    replayPreviousMove: 'Rejouer le coup précédent',
    previousMoveSource: 'Coup précédent : {move}',
    saveError:
      'Impossible d’enregistrer cette révision. Votre progression n’a pas été enregistrée.',
    retrySave: 'Réessayer l’enregistrement',
    liveAnalysis: 'Analyse en direct',
    previousPuzzle: 'Puzzle précédent',
  },
  lessonsPage: {
    overline: 'Thèmes',
    title: 'Leçons',
    description:
      'Les erreurs que vous répétez, regroupées par thèmes avec des exemples tirés de vos parties.',
    loading: 'Chargement des leçons…',
    errorTitle: 'Impossible de préparer les leçons',
    emptyTitle: 'Aucune leçon pour l’instant',
    emptyDescription: 'Analysez une partie et vos erreurs seront regroupées en leçons par thème.',
    listLabel: 'Thèmes des leçons',
    dueCount: '{count} à réviser',
    caughtUp: 'À jour',
    mistakeCount: { one: '{count} erreur', other: '{count} erreurs' },
    avgLoss: '{value} % de perte moyenne',
    masteryLabel: 'Maîtrise : {theme}',
    lastDrilled: 'Dernière révision : {date}',
    notDrilled: 'Pas encore révisé',
    openLesson: 'Ouvrir la leçon',
  },
  lessonDetail: {
    backToLessons: 'Retour aux leçons',
    loading: 'Chargement de la leçon…',
    errorTitle: 'Impossible de charger cette leçon',
    themeNotFoundTitle: 'Thème introuvable',
    themeNotFoundDescription:
      'Ce thème de leçon n’existe pas. Parcourez la liste des leçons pour en choisir un autre.',
    noExamplesTitle: 'Aucun exemple pour l’instant',
    noExamplesDescription:
      'Analysez une partie contenant cette erreur pour voir des exemples et travailler ce thème.',
    allLessons: 'Toutes les leçons',
    kicker: 'Leçon',
    yourMistakes: 'Vos erreurs',
    averageLoss: 'Perte moyenne',
    mastery: 'Maîtrise',
    drillTheme: 'Travailler ce thème',
    conceptTitle: 'Notion',
    examplesTitle: 'Vos exemples',
    examplesListLabel: 'Exemples de la leçon',
    examplePosition: 'Position d’exemple après le coup {move}',
    bestPrefix: 'Meilleur coup : {move}',
    openGameReview: 'Ouvrir l’analyse de la partie',
  },
  answer: {
    whiteToPlay: 'Trait aux Blancs',
    blackToPlay: 'Trait aux Noirs',
    explain: {
      missed_mate: 'Un mat forcé était disponible. Le meilleur coup était {best}.',
      allowed_mate: 'Votre coup a permis un mat forcé. Le meilleur coup était {best}.',
      missed_capture: 'Une capture était disponible. Le meilleur coup était {best}.',
      allowed_capture:
        'Votre coup a laissé une capture à votre adversaire. Le meilleur coup était {best}.',
      missed_fork: 'Une fourchette était disponible. Le meilleur coup était {best}.',
      positional: 'Un coup plus fort était disponible. Le meilleur coup était {best}.',
    },
  },
  lessons: {
    missed_mate: {
      overline: 'Terminer l’attaque',
      concept:
        'Quand un mat forcé est sur l’échiquier, les coups de force concluent généralement l’affaire. Avant de choisir un coup calme, passez en revue tous les échecs, captures et menaces de la position, puis calculez la ligne forcée la plus courte.',
      tips: {
        first:
          'Listez d’abord tous les échecs et toutes les captures — les coups de force réduisent les réponses de l’adversaire.',
        second:
          'Si un mat existe, vérifiez que l’adversaire n’a ni case de fuite, ni blocage, ni capture.',
      },
    },
    allowed_mate: {
      overline: 'La sécurité du roi d’abord',
      concept:
        'Une seule menace non vérifiée peut terminer la partie avant que votre propre plan ne compte. Après avoir choisi un coup candidat, changez de camp un instant et demandez-vous comment l’adversaire attaquerait votre roi.',
      tips: {
        first: 'Vérifiez que votre roi a de l’air avant d’avancer les pions qui l’entourent.',
        second:
          'Quand l’adversaire dispose d’un échec ou d’un sacrifice de force, calculez d’abord cette réponse.',
      },
    },
    missed_capture: {
      overline: 'Prendre le matériel',
      concept:
        'Le matériel gratuit reste rarement gratuit. Avant de vous engager dans un plan, vérifiez toutes les captures de l’échiquier et confirmez si la reprise est réelle ou si la pièce est défendue.',
      tips: {
        first:
          'Passez en revue toutes les captures après chaque coup adverse — surtout les pions et les pièces non défendues.',
        second:
          'Avant de capturer, vérifiez s’il existe un échec intermédiaire ou une contre-capture.',
      },
    },
    allowed_capture: {
      overline: 'Attention aux pièces non défendues',
      concept:
        'Les pièces non défendues tombent. Après chaque coup candidat, demandez-vous ce que votre adversaire peut capturer et si une pièce reste sans défense ou surchargée.',
      tips: {
        first:
          'Avant de jouer, vérifiez que chaque pièce que vous laissez derrière vous est défendue ou en sécurité.',
        second:
          'Méfiez-vous des défenseurs surchargés qui gardent deux cibles précieuses à la fois.',
      },
    },
    missed_fork: {
      overline: 'Créer une double menace',
      concept:
        'Une fourchette gagne du matériel en attaquant deux cibles précieuses à la fois. Cherchez les sauts de cavalier et les poussées de pion qui touchent le roi et une autre pièce, ou deux pièces non défendues ensemble.',
      tips: {
        first:
          'Vérifiez les coups de cavalier qui atterrissent sur une case attaquant deux pièces ennemies.',
        second:
          'Les fourchettes sont plus fortes quand une cible est le roi et l’autre la dame ou une tour.',
      },
    },
    positional: {
      overline: 'Comparer les coups candidats',
      concept:
        'Les bons coups améliorent les pièces, créent des menaces ou corrigent une faiblesse. Ralentissez et comparez deux ou trois coups candidats au lieu de jouer le premier coup plausible.',
      tips: {
        first:
          'Demandez-vous ce que chaque coup candidat améliore : l’activité des pièces, la sécurité du roi ou la structure de pions.',
        second: 'Vérifiez la meilleure réponse de l’adversaire avant de vous engager sur le coup.',
      },
    },
  },
};
