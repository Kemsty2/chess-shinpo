export default {
  panel: {
    overline: 'Coach IA',
    title: 'Transformez vos faiblesses en nouveaux puzzles',
    description:
      'Analyse vos parties analysées, repère les erreurs que vous répétez et demande à un LLM de nouveaux puzzles et une leçon que vous n’avez encore jamais vus.',
    loading: 'Lecture de vos parties analysées…',
    noAnalysisTitle: 'Analysez d’abord des parties',
    noAnalysisDescription:
      'Analysez au moins une partie pour que le coach repère vos erreurs récurrentes et crée des puzzles ciblés.',
    analyzeGames: 'Ouvrir les parties',
    analyzedSummary: '{analyzed} parties analysées sur {total}',
    accuracy: 'Précision',
    blunderRate: 'Taux de gaffes',
    weaknesses: 'Thèmes les plus fragiles',
    weaknessDetail: '{loss} % de perte moyenne · {count} erreurs',
    noWeaknessYet:
      'Aucune erreur grave étiquetée pour l’instant — des puzzles positionnels seront générés.',
    formLegend: 'Options de génération',
    countLabel: 'Nombre de puzzles',
    randomLengthNote: 'Chaque puzzle reçoit une longueur aléatoire de 1 à 5 coups.',
    focusLabel: 'Priorité',
    focusAuto: 'Thèmes les plus fragiles (recommandé)',
    generate: 'Générer des puzzles',
    generating: 'Génération des puzzles…',
    privacyNote:
      'Seules des statistiques agrégées de vos faiblesses sont envoyées au générateur — jamais vos parties ni vos positions brutes.',
    success: {
      one: '1 puzzle et 1 leçon générés.',
      other: '{count} puzzles et 1 leçon générés.',
    },
    skipped: {
      one: '1 candidat a été écarté après validation des coups.',
      other: '{count} candidats ont été écartés après validation des coups.',
    },
    historyTitle: 'Leçons IA',
    historyEmpty: 'Aucune leçon IA pour l’instant. Générez un lot pour créer la première.',
    openLesson: 'Ouvrir la leçon IA',
    puzzleCount: { one: '{count} puzzle', other: '{count} puzzles' },
    createdAt: 'Généré le {date}',
  },
  errors: {
    llm_not_configured:
      'Le générateur IA n’est pas configuré sur le serveur. Définissez LLM_API_KEY (ou OPENAI_API_KEY) côté serveur.',
    llm_rate_limited:
      'Le fournisseur IA limite le nombre de requêtes. Patientez un instant puis réessayez.',
    llm_timeout:
      'Le fournisseur IA a dépassé le délai. Réessayez, demandez moins de puzzles ou augmentez LLM_TIMEOUT_MS côté serveur.',
    llm_upstream_error:
      'Le fournisseur IA a renvoyé une erreur. Vérifiez la clé, l’URL et le nom du modèle dans les logs du serveur.',
    llm_invalid_response: 'La réponse de l’IA est illisible. Réessayez.',
    invalid_request: 'La requête de génération est invalide.',
    request_failed: 'Impossible de générer des puzzles pour le moment.',
    network_error: 'Erreur réseau pendant l’appel au générateur.',
    no_valid_puzzles: 'L’IA n’a renvoyé aucun puzzle légal pour cette demande. Réessayez.',
  },
  game: {
    title: 'Puzzles IA issus de cette partie',
    description:
      'Générez 1 ou 2 nouveaux puzzles ciblés sur les erreurs repérées par Stockfish dans cette partie.',
    countLabel: 'Nombre de puzzles IA',
    countOption: { one: '{count} puzzle', other: '{count} puzzles' },
    generate: 'Générer les puzzles IA',
    generating: 'Génération des puzzles IA…',
    privacyNote:
      'Seules les statistiques de l’analyse de cette partie sont envoyées au générateur — jamais vos coups ni vos positions.',
    success: {
      one: '1 puzzle IA généré à partir de cette partie.',
      other: '{count} puzzles IA générés à partir de cette partie.',
    },
    lessonsTitle: 'Puzzles IA de cette partie',
    openLesson: 'Ouvrir la leçon IA',
    practice: 'S’entraîner',
  },
  lesson: {
    overline: 'Leçon du coach IA',
    kicker: 'Leçon IA',
    loading: 'Chargement de la leçon IA…',
    notFoundTitle: 'Leçon introuvable',
    notFoundDescription: 'Cette leçon IA n’est plus dans votre bibliothèque.',
    backToLessons: 'Retour aux leçons',
    conceptTitle: 'Notion',
    examplesTitle: 'Positions à travailler',
    examplesListLabel: 'Puzzles de la leçon IA',
    examplePosition: 'Position de puzzle IA {index}',
    puzzleCount: { one: '{count} puzzle', other: '{count} puzzles' },
    moveCount: { one: 'Solution en {count} coup', other: 'Solution en {count} coups' },
    moveCountRange: 'Solutions de {min} à {max} coups',
    solution: 'Solution : {line}',
    practice: 'Travailler ces puzzles',
    emptyTitle: 'Aucun puzzle dans cette leçon',
    emptyDescription: 'Les puzzles de cette leçon sont absents de votre bibliothèque.',
  },
} as const;
