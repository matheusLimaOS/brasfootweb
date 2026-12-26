import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/AppLayout";
import { ClubDetailPage } from "./pages/ClubDetailPage";
import { CareerPage } from "./pages/CareerPage";
import { ClubsPage } from "./pages/ClubsPage";
import { MatchHistoryPage } from "./pages/MatchHistoryPage";
import { SimulatePage } from "./pages/SimulatePage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<ClubsPage />} />
          <Route path="clubes/:teamId" element={<ClubDetailPage />} />
          <Route path="carreira" element={<CareerPage />} />
          <Route path="simular" element={<SimulatePage />} />
          <Route path="historico" element={<MatchHistoryPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
