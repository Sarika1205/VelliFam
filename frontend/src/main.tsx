import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import "./index.css";
import { ToastProvider } from "./ui";
import { SessionProvider, useSession } from "./session";
import Layout from "./Layout";
import Landing from "./pages/Landing";
import DemoLogin from "./pages/DemoLogin";
import Dashboard from "./pages/Dashboard";
import Vault from "./pages/Vault";
import DocumentDetail from "./pages/DocumentDetail";
import Family from "./pages/Family";
import Graph from "./pages/Graph";
import Consistency from "./pages/Consistency";
import Checklists from "./pages/Checklists";
import LifeEvents from "./pages/LifeEvents";
import Tasks from "./pages/Tasks";
import Assistant from "./pages/Assistant";
import Emergency from "./pages/Emergency";
import Audit from "./pages/Audit";
import SettingsPage from "./pages/Settings";

function Protected() {
  const { user, ready } = useSession();
  if (!ready) return <div className="min-h-screen grid place-items-center"><div className="h-10 w-10 rounded-full border-4 border-brand-200 border-t-brand-700 animate-spin" aria-label="Loading" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Layout />;
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Landing mode="login" />} />
      <Route path="/demo/:as" element={<DemoLogin />} />
      <Route path="/register" element={<Landing mode="register" />} />
      <Route path="/app" element={<Protected />}>
        <Route index element={<Dashboard />} />
        <Route path="vault" element={<Vault />} />
        <Route path="documents/:id" element={<DocumentDetail />} />
        <Route path="family" element={<Family />} />
        <Route path="graph" element={<Graph />} />
        <Route path="consistency" element={<Consistency />} />
        <Route path="checklists" element={<Checklists />} />
        <Route path="life-events" element={<LifeEvents />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="assistant" element={<Assistant />} />
        <Route path="emergency" element={<Emergency />} />
        <Route path="audit" element={<Audit />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <SessionProvider>
          <App />
        </SessionProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
