import { useNavigate } from 'react-router-dom';
import { useStartAsGuest } from '../../../hooks/useStartAsGuest';

export function useHomePage() {
  const navigate = useNavigate();
  const startAsGuest = useStartAsGuest();

  // Create (28), or the dialog 16 first on a known device (SIGN 3.2).
  const handleGuestLogin = () => startAsGuest();

  const handleLogin = () => {
    navigate('/login');
  };

  const handleRegister = () => {
    navigate('/register');
  };

  return { handleGuestLogin, handleLogin, handleRegister };
}
