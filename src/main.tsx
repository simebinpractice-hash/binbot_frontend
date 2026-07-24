import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import AiBot from './pages/AiBot'
import AuthCallback from './pages/AuthCallback'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Overlay from './pages/Overlay'
import './styles.css'

console.info('binbot frontend v2.0.2')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/ai-bot" element={<AiBot />} />
        <Route path="/overlay/:token" element={<Overlay />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
)
