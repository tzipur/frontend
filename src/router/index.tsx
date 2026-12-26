import { createBrowserRouter, redirect } from 'react-router-dom';
import RootLayout from '../layouts/RootLayout';
import GlobalError from '../components/GlobalError';
import { lazy, Suspense } from 'react';
import { deviceStore } from '../lib/deviceStore';
import IndexPage from './IndexPage';

const WelcomePage = lazy(() => import('../pages/Welcome'));
const ProfileSetupPage = lazy(() => import('../pages/ProfileSetup'));
const CreationPage = lazy(() => import('../pages/Creation'));
const LoginPage = lazy(() => import('../pages/Login'));
const LegacyLoginPage = lazy(() => import('../pages/LegacyLogin'));
const ResetPasswordPage = lazy(() => import('../pages/ResetPassword'));
const RegisterPage = lazy(() => import('../pages/Register'));
const ReadingPage = lazy(() => import('../pages/Reading'));
const PreviewPage = lazy(() => import('../pages/Preview'));
const LibraryPage = lazy(() => import('../pages/Library'));
const ShelfPage = lazy(() => import('../pages/Shelf'));
const MetricsPage = lazy(() => import('../pages/Metrics'));
const TermsPage = lazy(() => import('../pages/Terms'));

const getHasSeenOnboarding = () => {
  return deviceStore.local.get('has_seen_onboarding') === 'true';
};

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <GlobalError />,
    children: [
      {
        index: true,
        element: <IndexPage />,
        loader: () => {
          if (!getHasSeenOnboarding()) {
            return redirect('/welcome');
          }
          return null;
        },
      },
      {
        path: 'welcome',
        element: <WelcomePage />,
      },
      {
        path: 'login',
        element: <LoginPage />,
      },
      {
        // Nickname and PIN, for parents from before email accounts; they then add an email.
        path: 'login/pin',
        element: <LegacyLoginPage />,
      },
      {
        path: 'reset-password',
        element: <ResetPasswordPage />,
      },
      {
        path: 'register',
        element: <RegisterPage />,
      },
      {
        path: 'profile',
        element: <ProfileSetupPage />,
      },
      {
        path: 'create',
        element: <CreationPage />,
      },
      {
        path: 'preview/:storyId',
        element: <PreviewPage />,
      },
      {
        path: 'read/:storyId',
        element: <ReadingPage />,
      },
      {
        path: 'library',
        element: <LibraryPage />,
      },
      {
        // One shelf (06): a child's id, or "general".
        path: 'library/shelf/:shelfId',
        element: <ShelfPage />,
      },
      {
        // Terms and privacy (PROF 3.8): one page, opened at the section the address names.
        path: 'terms',
        element: <TermsPage />,
      },
      {
        path: 'privacy',
        element: <TermsPage />,
      },
    ],
  },
  {
    // Internal operator metrics dashboard (F-D). Standalone, outside the RTL app
    // shell: LTR, no TopBar/Footer/onboarding, gated by the X-Metrics-Secret.
    path: '/metrics',
    element: (
      <Suspense fallback={<div className="min-h-[100dvh] bg-slate-50" />}>
        <MetricsPage />
      </Suspense>
    ),
    errorElement: <GlobalError />,
  },
]);
