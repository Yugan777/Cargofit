import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import ImportPage from './pages/ImportPage';
import CargoInputPage from './pages/CargoInputPage';
import ResultsPage from './pages/ResultsPage';
import VisualizationPage from './pages/VisualizationPage';
import CostsPage from './pages/CostsPage';
import ExportPage from './pages/ExportPage';

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Navbar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/import" element={<ImportPage />} />
          <Route path="/cargo" element={<CargoInputPage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/visualize" element={<VisualizationPage />} />
          <Route path="/costs" element={<CostsPage />} />
          <Route path="/export" element={<ExportPage />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
