import { lazy } from 'react';

// The pages, each loaded the first time it opens. Kept apart from the router so
// the router file exports no components (react-refresh).
export const WelcomePage = lazy(() => import('../pages/Welcome'));
export const ChildrenPage = lazy(() => import('../pages/Children'));
export const AccountPage = lazy(() => import('../pages/Account'));
export const AccountEmailPage = lazy(() => import('../pages/Account/EmailPage'));
export const AccountPasswordPage = lazy(() => import('../pages/Account/PasswordPage'));
export const AccountDeletePage = lazy(() => import('../pages/Account/DeletePage'));
export const TipsPage = lazy(() => import('../pages/Help/TipsPage'));
export const FaqPage = lazy(() => import('../pages/Help/FaqPage'));
export const AccessibilityPage = lazy(() => import('../pages/Help/AccessibilityPage'));
export const ContactPage = lazy(() => import('../pages/Contact'));
export const CreationPage = lazy(() => import('../pages/Creation'));
export const LoginPage = lazy(() => import('../pages/Login'));
export const LegacyLoginPage = lazy(() => import('../pages/LegacyLogin'));
export const ResetPasswordPage = lazy(() => import('../pages/ResetPassword'));
export const RegisterPage = lazy(() => import('../pages/Register'));
export const ReadingPage = lazy(() => import('../pages/Reading'));
export const PreviewPage = lazy(() => import('../pages/Preview'));
export const LibraryPage = lazy(() => import('../pages/Library'));
export const ShelfPage = lazy(() => import('../pages/Shelf'));
export const MetricsPage = lazy(() => import('../pages/Metrics'));
export const TermsPage = lazy(() => import('../pages/Terms'));
