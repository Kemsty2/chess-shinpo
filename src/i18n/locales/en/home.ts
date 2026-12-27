export default {
  page: {
    overline: 'Chess study',
    title: {
      welcomeBack: 'Welcome back',
      welcomeBackWithHandle: 'Welcome back, {handle}',
      welcome: 'Welcome to Chess Shinpo',
    },
    description: {
      returning:
        'Review your latest game, clear today’s puzzles, and keep your study streak alive.',
      new: 'Import your games from chess.com, Lichess or PGN files, see where you lost ground, and practice the exact positions you got wrong.',
    },
    loading: 'Loading home…',
  },
  shared: {
    openingUnknown: 'Opening unknown',
    vsOpponent: 'vs. {opponent}',
    progress: 'Progress',
  },
  status: {
    analyzed: 'Analyzed',
    analysisFailed: 'Analysis failed',
    paused: 'Paused',
    notAnalyzed: 'Not analyzed',
  },
  activity: {
    title: 'Latest activity',
    empty: 'Analyze a game or solve a puzzle to start your activity feed.',
    kind: {
      analysis: 'Analysis',
      puzzle: 'Puzzle',
    },
  },
  daily: {
    region: 'Daily puzzle',
    kicker: {
      due: 'Puzzle of the day',
      preview: 'Puzzle preview',
    },
    chip: {
      due: 'Due now',
      next: 'Up next',
    },
    boardAria: 'Puzzle position, {side} to move',
    toMove: '{side} to move',
    meta: '{theme} · from move {move}',
    nextReview: 'Next review {date}',
    solve: 'Solve puzzle',
    open: 'Open puzzles',
  },
  dashboard: {
    practiceKicker: 'Practice',
    noPuzzlesTitle: 'No puzzles yet',
    noPuzzlesAnalyze: 'Analyze a game to turn your mistakes into puzzles you can drill.',
    noPuzzlesReview: 'Open your latest game to review it or analyze at a deeper depth.',
  },
  onboarding: {
    getStarted: 'Get started',
    hero: {
      titleWithHandle: 'Your library is ready for its first game.',
      title: 'Turn your last game into your next lesson.',
      textWithHandle:
        'Import your public chess.com or Lichess games, or add a PGN export, to start reviewing them. Stockfish analyzes every move locally and turns your mistakes into practice.',
      text: 'Import your public chess.com or Lichess games, or a PGN export, analyze them locally with Stockfish, and review your mistakes move by move.',
    },
    emptyNotice:
      'No public standard games were found for {handles} yet. Try a wider range or another import source below.',
    stepKicker: 'Step 1 · Import',
    importTitle: 'Import your games',
    importText:
      'Sync public chess.com or Lichess games, or import a PGN export. No password or login needed — games are stored in this browser.',
    goToDashboard: 'Go to dashboard',
    howItWorks: 'How it works',
    steps: {
      import: {
        title: 'Import',
        text: 'Connect chess.com or Lichess, or import a PGN export from any chess app.',
      },
      analyze: {
        title: 'Analyze',
        text: 'Stockfish reviews each move locally in your browser and scores every mistake.',
      },
      practice: {
        title: 'Practice',
        text: 'The positions you got wrong become spaced-repetition puzzles and theme lessons.',
      },
    },
    browseLessons: 'Browse theme lessons →',
  },
  keepData: {
    kicker: 'Keep your data',
    title: 'Protect your local library',
    text: 'Chess Shinpo keeps your games, analyses and puzzles in this browser on this device. Request persistent storage so the browser is less likely to clear it, and export a backup you can restore anytime.',
    persisted: 'Persistent storage is on for this device.',
    protected: 'Storage protected',
    keep: 'Keep data on this device',
    export: 'Export backup',
    dontShowAgain: "Don't show again",
    exportNotice: 'Backup exported — {games}, {puzzles}.',
    puzzleCount: {
      one: '{count} puzzle',
      other: '{count} puzzles',
    },
    exportError: 'Could not export your backup.',
  },
  lastGame: {
    label: 'Last game',
    sparklineAria: {
      one: 'Accuracy trend across last {count} analyzed game',
      other: 'Accuracy trend across last {count} analyzed games',
    },
    notAnalyzedDetail:
      'Not analyzed yet. Run Stockfish locally to find the moments that decided this game.',
    analyzedAtDepth: 'Analyzed at depth {depth}',
    review: 'Review last game',
    analyze: 'Analyze last game',
  },
  features: {
    kicker: 'Inside Chess Shinpo',
    title: 'Everything you need to improve',
    listLabel: 'Feature highlights',
    review: {
      title: 'Game review',
      text: 'Stockfish scores every move locally and flags the exact mistakes that decided the game.',
    },
    puzzles: {
      title: 'Own-game puzzles',
      text: 'Every blunder and mistake becomes a puzzle scheduled for spaced review.',
    },
    lessons: {
      title: 'Theme lessons',
      text: 'See the pattern behind repeated errors with examples from your games.',
    },
    progress: {
      title: 'Progress trends',
      text: 'Track accuracy, blunder rate by phase, and mastery over time.',
    },
  },
  quick: {
    region: 'Quick actions',
    gameHint: {
      analyzed: '{accuracy}% accuracy · {outcome}',
      failed: 'Analysis failed — retry from games',
      paused: 'Analysis paused — resume from games',
      notAnalyzed: 'Not analyzed yet',
    },
    gameReview: 'Game review',
    puzzles: 'Puzzles',
    lessons: 'Lessons',
    openGames: 'Open games',
    syncHint: 'Sync and review your chess.com games',
    dueCount: '{count} due',
    allCaughtUp: 'All caught up',
    noPuzzles: 'No puzzles yet',
    puzzleCount: {
      one: '{count} puzzle from your games',
      other: '{count} puzzles from your games',
    },
    unlockPuzzles: 'Analyze a game to unlock puzzles',
    noThemes: 'No themes yet',
    themeHint: {
      one: '{mastery}% mastery · {count} theme',
      other: '{mastery}% mastery · {count} themes',
    },
    buildLessons: 'Analyze mistakes to build theme lessons',
    progressHint: 'Accuracy trend, phases & study stats',
  },
  recent: {
    title: 'Recent games',
    analyzedSummary: {
      one: '{analyzed} of {count} game analyzed',
      other: '{analyzed} of {count} games analyzed',
    },
    allGames: 'All games',
    resultAria: 'Result: {result}',
    accuracy: 'accuracy',
  },
  stats: {
    region: 'Study stats',
    accuracy: 'Accuracy',
    accuracyAverage: {
      one: 'Average of last {count} game',
      other: 'Average of last {count} games',
    },
    accuracyEmpty: 'Analyze a game to see accuracy',
    blunderRate: 'Blunder rate',
    blunderRateHint: 'Your moves in analyzed games',
    puzzlesSolved: 'Puzzles solved',
    noReviews: 'No reviews yet',
    puzzleAttempts: {
      one: '{count} attempt',
      other: '{count} attempts',
    },
    streak: 'Streak',
    streakHint: {
      empty: 'Solve or analyze today',
      one: 'Active day',
      many: 'Consecutive active days',
    },
  },
  themes: {
    title: 'Weakest themes',
    kicker: 'Focus areas',
    listLabel: 'Theme mastery',
    masteryLabel: '{theme} mastery',
    mistakeCount: {
      one: '{count} mistake',
      other: '{count} mistakes',
    },
    weakestHint: '{mistakes} · {drop}% avg loss · {due}',
    dueCount: '{count} due',
    caughtUp: 'caught up',
    openLesson: 'Open lesson',
    allLessons: 'All lessons',
  },
  today: {
    label: "Today's review",
    dueTitle: {
      one: '{count} puzzle due',
      other: '{count} puzzles due',
    },
    caughtUp: "You're caught up",
    weakestTheme: 'Weakest theme: {theme} · {drop}% average loss.',
    fallbackText: 'Review your mistakes from recent games.',
    solvedMeta: {
      one: 'Solved {solved} of {count} review attempt.',
      other: 'Solved {solved} of {count} review attempts.',
    },
    startReview: 'Start due review',
    openPuzzles: 'Open puzzles',
  },
  accuracyDelta: {
    unchanged: 'No accuracy change vs previous analyzed game',
    changed: '{delta} vs previous analyzed game',
  },
  mistakeSummary: {
    clean: 'Clean game — no mistakes flagged.',
    inaccuracy: {
      one: '{count} inaccuracy',
      other: '{count} inaccuracies',
    },
    mistake: {
      one: '{count} mistake',
      other: '{count} mistakes',
    },
    miss: {
      one: '{count} miss',
      other: '{count} misses',
    },
    blunder: {
      one: '{count} blunder',
      other: '{count} blunders',
    },
  },
} as const;
