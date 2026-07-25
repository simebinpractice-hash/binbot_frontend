import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Admin from './pages/Admin'
import AiBot from './pages/AiBot'
import AuthCallback from './pages/AuthCallback'
import ChatBot from './pages/ChatBot'
import Dashboard from './pages/Dashboard'
import History from './pages/History'
import Login from './pages/Login'
import Overlay from './pages/Overlay'
import RouletteTable from './pages/RouletteTable'
import Settings from './pages/Settings'
import './styles.css'

console.info('binbot frontend v2.1.0')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/chat-bot" element={<ChatBot />} />
        <Route path="/ai-bot" element={<AiBot />} />
        <Route path="/history" element={<History />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/overlay/:token" element={<Overlay />} />
        <Route path="/table/:token" element={<RouletteTable />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
)
