import { lazy } from 'react';
import { useAuth } from '../contexts/AuthContext';

const HomePage = lazy(() => import('../pages/HomePage'));
const MainPage = lazy(() => import('../pages/Main'));

/**
 * "/": the main page (18) for a signed-in parent, Landing (01) for a guest or
 * no session (SIGN-LCK6, LIB 3.1 access).
 */
export default function IndexPage() {
  const { isLoggedIn } = useAuth();
  return isLoggedIn ? <MainPage /> : <HomePage />;
}
