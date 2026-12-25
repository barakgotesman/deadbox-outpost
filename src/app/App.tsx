import { Navigate, Route, Routes } from 'react-router';
import { EnemiesPage } from '../features/guide/EnemiesPage';
import { GuideLayout } from '../features/guide/GuideLayout';
import { HowToPlayPage } from '../features/guide/HowToPlayPage';
import { ModesPage } from '../features/guide/ModesPage';
import { StructuresPage } from '../features/guide/StructuresPage';
import { WeaponsPage } from '../features/guide/WeaponsPage';
import { PrivacyPage } from '../features/legal/PrivacyPage';
import { TermsPage } from '../features/legal/TermsPage';
import { useDeviceMode } from '../hooks/useDeviceMode';
import { BrowseRoute } from './BrowseRoute';
import { MenuRoute } from './MenuRoute';
import { OnlineRoute } from './OnlineRoute';
import { PlayRoute } from './PlayRoute';

/**
 * Composition root: the URL decides the screen. Touch devices are forced into landscape while a game is
 * on screen (a rotate prompt covers it and pauses the game); menus, the lobby and the guide work in portrait.
 *
 * Routes: `/` main menu, `/play` a local run, `/room/host` and `/room/join` the online flow, `/rooms` the
 * room list, and
 * `/guide/...` the field guide (how to play, game modes, weapons, structures, enemies), and `/terms`
 * and `/privacy` the legal pages.
 */
export function App() {
  const { isTouch, isPortrait } = useDeviceMode();
  const blocked = isTouch && isPortrait;
  return (
    <Routes>
      <Route path="/" element={<MenuRoute />} />
      <Route path="/play" element={<PlayRoute blocked={blocked} />} />
      <Route path="/room/host" element={<OnlineRoute mode="host" blocked={blocked} />} />
      <Route path="/room/join" element={<OnlineRoute mode="join" blocked={blocked} />} />
      <Route path="/rooms" element={<BrowseRoute />} />
      <Route path="/guide" element={<GuideLayout />}>
        <Route index element={<Navigate to="how-to-play" replace />} />
        <Route path="how-to-play" element={<HowToPlayPage />} />
        <Route path="modes" element={<ModesPage />} />
        <Route path="weapons" element={<WeaponsPage />} />
        <Route path="structures" element={<StructuresPage />} />
        <Route path="enemies" element={<EnemiesPage />} />
      </Route>
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      {/* Unknown addresses fall back to the menu instead of a blank page. */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
