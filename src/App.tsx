import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './app/AppShell';
import { ThemeProvider } from './app/ThemeProvider';
import { BatchAnalysisProvider } from './features/analysis/BatchAnalysisProvider';
import { LiveAnalysisPage } from './features/analysis/live/LiveAnalysisPage';
import { GeneratedLessonPage } from './features/coach/GeneratedLessonPage';
import { GameDetailPage } from './features/games/GameDetailPage';
import { GamesPage } from './features/games/GamesPage';
import { LessonDetailPage } from './features/puzzles/LessonDetailPage';
import { LessonsPage } from './features/puzzles/LessonsPage';
import { PuzzlePlayPage } from './features/puzzles/PuzzlePlayPage';
import { PuzzlesPage } from './features/puzzles/PuzzlesPage';
import { ProgressPage } from './features/progress/ProgressPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/PlaceholderPages';

export function AppRoutes() {
  return (
    <BatchAnalysisProvider>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="games" element={<GamesPage />} />
          <Route path="games/:gameId" element={<GameDetailPage />} />
          <Route path="analysis" element={<LiveAnalysisPage />} />
          <Route path="puzzles" element={<PuzzlesPage />} />
          <Route path="puzzles/play" element={<PuzzlePlayPage />} />
          <Route path="lessons" element={<LessonsPage />} />
          <Route path="lessons/ai/:lessonId" element={<GeneratedLessonPage />} />
          <Route path="lessons/:theme" element={<LessonDetailPage />} />
          <Route path="progress" element={<ProgressPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BatchAnalysisProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ThemeProvider>
  );
}
