import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './app/AppShell';
import { ThemeProvider } from './app/ThemeProvider';
import { GameDetailPage } from './features/games/GameDetailPage';
import { GamesPage } from './features/games/GamesPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage, ProgressPage, PuzzlesPage } from './pages/PlaceholderPages';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="games" element={<GamesPage />} />
        <Route path="games/:gameId" element={<GameDetailPage />} />
        <Route path="puzzles" element={<PuzzlesPage />} />
        <Route path="progress" element={<ProgressPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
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
