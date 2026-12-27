export default {
  header: {
    overline: 'Trends',
    title: 'Your progress',
    description: 'Track accuracy, blunder rate by phase, and mastery across your mistake themes.',
  },
  loading: 'Loading progress…',
  empty: {
    title: 'No progress data yet',
    description:
      'Analyze your first game to see accuracy trends, blunder rate by phase, and theme mastery.',
  },
  nextStep: {
    connect: 'Import games',
    sync: 'Import games',
    analyze: 'Analyze next game',
    review: 'Open latest game',
  },
  summary: {
    label: 'Progress summary',
    accuracy: 'Accuracy',
    accuracyHint: {
      one: 'Average of last {count} game',
      other: 'Average of last {count} games',
    },
    blunderRate: 'Blunder rate',
    blunderRateHint: 'Your moves in analyzed games',
    puzzlesSolved: 'Puzzles solved',
    puzzleAttempts: {
      one: '{count} attempt',
      other: '{count} attempts',
    },
    puzzleAttemptsWithRate: {
      one: '{count} attempt · {rate}',
      other: '{count} attempts · {rate}',
    },
    streak: 'Streak',
    streakHint: {
      one: 'Active day',
      other: 'Consecutive active days',
    },
  },
  trend: {
    sectionLabel: 'Accuracy trend overview',
    empty: 'Accuracy chart appears once a game has a score.',
    title: 'Accuracy trend',
    latest: 'Latest {accuracy}',
    chartLabel: 'Accuracy trend across {count} games',
    tableLabel: 'Accuracy by game',
    columns: {
      game: 'Game',
      opponent: 'Opponent',
      accuracy: 'Accuracy',
    },
    unknownOpponent: 'Unknown',
    pointTooltip: '{date} · {accuracy}',
  },
  phases: {
    opening: 'Opening',
    middlegame: 'Middlegame',
    endgame: 'Endgame',
  },
  phaseBlunders: {
    sectionLabel: 'Blunder rate by phase',
    title: 'Blunder rate by phase',
    noMoves: 'No moves',
    value: '{rate}% ({blunders}/{moves})',
    progressLabel: '{phase} blunder rate',
  },
  mastery: {
    sectionLabel: 'Theme mastery overview',
    title: 'Theme mastery',
    allLessons: 'All lessons',
    empty: 'No theme data yet. Analyze a game with mistakes to build lessons.',
    listLabel: 'Theme mastery',
    progressLabel: '{theme} mastery',
  },
  activity: {
    sectionLabel: 'Recent activity overview',
    title: 'Recent activity',
    empty: 'No activity yet.',
    listLabel: 'Recent activity',
    kind: {
      analysis: 'Analysis',
      review: 'Puzzle',
    },
    analyzedWithPlayers: 'Analyzed {white} vs. {black}',
    analyzedGame: 'Analyzed game',
    accuracyDetail: 'Accuracy {accuracy}',
    solvedPuzzle: 'Solved puzzle',
    missedPuzzle: 'Missed puzzle',
  },
} as const;
