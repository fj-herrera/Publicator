// components/layout/Header.tsx

import {
  Alert,
  AppBar,
  Button,
  IconButton,
  Snackbar,
  Toolbar,
  Typography,
} from '@mui/material'
import MenuIcon from '@mui/icons-material/Menu'
import LogoutIcon from '@mui/icons-material/Logout'
import { useState } from 'react'
import { useAuth } from '../../state/use-auth'
import { getErrorMessage } from '../../services/api-error'
import './header.css'

function Header({
  onMenuClick,
  showMenuButton,
}: {
  onMenuClick: () => void
  showMenuButton: boolean
}) {
  const auth = useAuth()
  const [logoutError, setLogoutError] = useState('')
  const handleLogout = async () => {
    setLogoutError('')
    try {
      await auth.logout()
    } catch (error) {
      setLogoutError(getErrorMessage(error, 'Could not log out.'))
    }
  }

  return (
    <>
      <AppBar position="fixed" className="header">
        <Toolbar className="header-toolbar">
          {showMenuButton && (
            <IconButton
              color="inherit"
              edge="start"
              onClick={onMenuClick}
              className="header-menu-button"
            >
              <MenuIcon />
            </IconButton>
          )}

          <Typography variant="h6" component="div">
            Publicator
          </Typography>
          {auth.status === 'authenticated' && (
            <Button
              color="inherit"
              startIcon={<LogoutIcon />}
              onClick={() => void handleLogout()}
              sx={{ ml: 'auto' }}
            >
              Log out
            </Button>
          )}
        </Toolbar>
      </AppBar>
      <Snackbar
        open={logoutError !== ''}
        autoHideDuration={6000}
        onClose={() => setLogoutError('')}
      >
        <Alert severity="error" onClose={() => setLogoutError('')}>
          {logoutError}
        </Alert>
      </Snackbar>
    </>
  )
}

export default Header