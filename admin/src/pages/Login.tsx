import { Alert, Box, Button, Paper, Typography } from '@mui/material'
import { useLocation } from 'react-router'
import { startGoogleLogin } from '../services/auth.service'

function Login() {
  const location = useLocation()
  const state = location.state as { from?: string; authError?: string } | null
  const returnTo =
    state?.from ??
    (location.pathname === '/login'
      ? '/publications'
      : `${location.pathname}${location.search}`)
  const query = new URLSearchParams(location.search)
  const error = query.get('authError') ?? state?.authError

  return (
    <Box
      sx={{
        display: 'grid',
        minHeight: '100vh',
        placeItems: 'center',
        p: 2,
        bgcolor: 'background.default',
      }}
    >
      <Paper
        elevation={2}
        sx={{ width: 'min(420px, 100%)', p: 4, textAlign: 'center' }}
      >
        <Typography variant="h5" component="h1" gutterBottom>
          Publicator
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Sign in with your authorized Google account.
        </Typography>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error === 'account_not_allowed'
              ? 'This Google account is not authorized.'
              : 'Google sign-in could not be completed. Please try again.'}
          </Alert>
        )}
        <Button
          variant="contained"
          fullWidth
          onClick={() => startGoogleLogin(returnTo)}
        >
          Enter with Google
        </Button>
      </Paper>
    </Box>
  )
}

export default Login
