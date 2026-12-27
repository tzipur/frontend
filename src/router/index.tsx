import { createBrowserRouter, redirect } from 'react-router-dom';
import RootLayout from '../layouts/RootLayout';
import GlobalError from '../components/GlobalError';
import { Suspense } from 'react';
import { deviceStore } from '../lib/deviceStore';
import IndexPage from './IndexPage';
import {
  AccessibilityPage,
  AccountDeletePage,
  AccountEmailPage,
  AccountPage,
  AccountPasswordPage,
  ChildrenPage,
  ContactPage,
  CreationPage,
  FaqPage,
  LegacyLoginPage,
  LibraryPage,
  LoginPage,
  MetricsPage,
  PreviewPage,
  ReadingPage,
  RegisterPage,
  ResetPasswordPage,
  ShelfPage,
  TermsPage,
  TipsPage,
  WelcomePage,
} from './pages';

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
        // The family's children (14, 23, 15).
        path: 'children',
        element: <ChildrenPage />,
      },
      {
        // My account (08) and its screens (11, 12, 13a).
        path: 'account',
        element: <AccountPage />,
      },
      {
        path: 'account/email',
        element: <AccountEmailPage />,
      },
      {
        path: 'account/password',
        element: <AccountPasswordPage />,
      },
      {
        path: 'account/delete',
        element: <AccountDeletePage />,
      },
      {
        // The V1 family profile became My account and My children.
        path: 'profile',
        loader: () => redirect('/account'),
      },
      {
        // Help (25, 13b, 13c), open to everyone (PROF 3.5-3.7).
        path: 'tips',
        element: <TipsPage />,
      },
      {
        path: 'faq',
        element: <FaqPage />,
      },
      {
        path: 'contact',
        element: <ContactPage />,
      },
      {
        path: 'accessibility',
        element: <AccessibilityPage />,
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
