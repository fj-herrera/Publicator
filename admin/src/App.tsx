import { useState } from 'react'
import { Alert, Box, Button, CircularProgress, useMediaQuery } from '@mui/material'
import { Route, Routes, Navigate } from 'react-router'

import Header from './components/layout/Header'
import Menu from './components/layout/Menu'

import Publications from './pages/Publications'
import Gallery from './pages/Gallery'
import Clients from './pages/Clients'
import Skills from './pages/Skills'
import Settings from './pages/Settings'
import Login from './pages/Login'
import { useAuth } from './state/use-auth'

import './app.css'

function App() {
  const auth = useAuth()
  const mobile = useMediaQuery('(max-width:600px)')
  const [open, setOpen] = useState(false)

  if (auth.status === 'loading') {
    return <Box sx={{ display: 'grid', minHeight: '100vh', placeItems: 'center' }}><CircularProgress /></Box>
  }

  if (auth.status === 'error') {
    return (
      <Box sx={{ display: 'grid', minHeight: '100vh', placeItems: 'center' }}>
        <Alert severity="error" action={<Button color="inherit" onClick={auth.retry}>Retry</Button>}>
          {auth.error}
        </Alert>
      </Box>
    )
  }

  if (auth.status === 'unauthenticated') return <Login />

  return (
    <>
      <Header
        showMenuButton={mobile}
        onMenuClick={() => setOpen(true)}
      />

      <Box className="app-body">
        <Menu
          mobile={mobile}
          open={open}
          onClose={() => setOpen(false)}
        />

        <Box component="main" className="main-content">
          <div className="main-content-inner">
            <Routes>
              <Route path="/" element={<Navigate to="/publications" replace />} />
              <Route path="/login" element={<Navigate to="/publications" replace />} />
              <Route path="/publications" element={<Publications />} />
              <Route path="/publications/new" element={<Publications />} />
              <Route path="/publications/:id/edit" element={<Publications />} />
              <Route path="/gallery" element={<Gallery />} />
              <Route path="/clients" element={<Clients />} />
              <Route path="/skills" element={<Skills />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </div>
        </Box>
      </Box>
    </>
  )
}

export default App