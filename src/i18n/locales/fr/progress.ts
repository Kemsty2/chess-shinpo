export default {
  header: {
    overline: 'Tendances',
    title: 'Votre progression',
    description:
      'Suivez votre précision, votre taux de gaffes par phase et votre maîtrise de vos thèmes d’erreurs.',
  },
  loading: 'Chargement de la progression…',
  empty: {
    title: 'Aucune donnée de progression pour l’instant',
    description:
      'Analysez votre première partie pour voir l’évolution de votre précision, votre taux de gaffes par phase et votre maîtrise des thèmes.',
  },
  nextStep: {
    connect: 'Importer des parties',
    sync: 'Importer des parties',
    analyze: 'Analyser la partie suivante',
    review: 'Ouvrir la dernière partie',
  },
  summary: {
    label: 'Résumé de la progression',
    accuracy: 'Précision',
    accuracyHint: {
      one: 'Moyenne de la dernière partie',
      other: 'Moyenne des {count} dernières parties',
    },
    blunderRate: 'Taux de gaffes',
    blunderRateHint: 'Vos coups dans les parties analysées',
    puzzlesSolved: 'Puzzles résolus',
    puzzleAttempts: {
      one: '{count} tentative',
      other: '{count} tentatives',
    },
    puzzleAttemptsWithRate: {
      one: '{count} tentative · {rate}',
      other: '{count} tentatives · {rate}',
    },
    streak: 'Série',
    streakHint: {
      one: 'Jour actif',
      other: 'Jours actifs consécutifs',
    },
  },
  trend: {
    sectionLabel: 'Aperçu de l’évolution de la précision',
    empty: 'Le graphique de précision apparaît dès qu’une partie a un score.',
    title: 'Évolution de la précision',
    latest: 'Dernière : {accuracy}',
    chartLabel: 'Évolution de la précision sur {count} parties',
    tableLabel: 'Précision par partie',
    columns: {
      game: 'Partie',
      opponent: 'Adversaire',
      accuracy: 'Précision',
    },
    unknownOpponent: 'Inconnu',
    pointTooltip: '{date} · {accuracy}',
  },
  phases: {
    opening: 'Ouverture',
    middlegame: 'Milieu de partie',
    endgame: 'Finale',
  },
  phaseBlunders: {
    sectionLabel: 'Taux de gaffes par phase',
    title: 'Taux de gaffes par phase',
    noMoves: 'Aucun coup',
    value: '{rate} % ({blunders}/{moves})',
    progressLabel: 'Taux de gaffes : {phase}',
  },
  mastery: {
    sectionLabel: 'Aperçu de la maîtrise des thèmes',
    title: 'Maîtrise des thèmes',
    allLessons: 'Toutes les leçons',
    empty:
      'Aucune donnée de thème pour l’instant. Analysez une partie avec des erreurs pour créer des leçons.',
    listLabel: 'Maîtrise des thèmes',
    progressLabel: 'Maîtrise : {theme}',
  },
  activity: {
    sectionLabel: 'Aperçu de l’activité récente',
    title: 'Activité récente',
    empty: 'Aucune activité pour l’instant.',
    listLabel: 'Activité récente',
    kind: {
      analysis: 'Analyse',
      review: 'Puzzle',
    },
    analyzedWithPlayers: 'Analyse de {white} contre {black}',
    analyzedGame: 'Partie analysée',
    accuracyDetail: 'Précision {accuracy}',
    solvedPuzzle: 'Puzzle résolu',
    missedPuzzle: 'Puzzle manqué',
  },
};
