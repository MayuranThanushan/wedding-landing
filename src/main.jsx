import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { LangProvider } from './i18n/index.jsx';
import Invitation from './pages/Invitation.jsx';
import TableFinder from './pages/TableFinder.jsx';

const Poster = lazy(() => import('./pages/Poster.jsx'));
const CardPrint = lazy(() => import('./pages/CardPrint.jsx'));
import './styles/global.css';
import './styles/theme.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/card" element={<LangProvider><Suspense fallback={null}><CardPrint /></Suspense></LangProvider>} />
        <Route path="/poster" element={<Suspense fallback={null}><Poster /></Suspense>} />
        <Route path="/tables" element={<LangProvider><TableFinder /></LangProvider>} />
        <Route path="/i/:code" element={<LangProvider><Invitation /></LangProvider>} />
        <Route path="*" element={<LangProvider><Invitation /></LangProvider>} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
