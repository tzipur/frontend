import { lazy, Suspense } from 'react';
import { redirect, type RouteObject } from 'react-router-dom';
import GlobalError from '../components/GlobalError';
import NotFoundPage from '../components/NotFoundPage';

/**
 * The admin pages (37-41, ADM): desktop, outside the phone shell. The router
 * calls this only where VITE_ADMIN_ENABLED is "true". Vite fixes the flag at
 * build time, so a build without it never calls this and drops the pages' code
 * (ADM-LCK1, risk A10).
 */
export function adminRoutes(): RouteObject[] {
  const AdminLayout = lazy(() => import('../pages/Admin/AdminLayout'));
  const MfaPage = lazy(() => import('../pages/Admin/MfaPage'));
  const UsersPage = lazy(() => import('../pages/Admin/UsersPage'));
  const UserPage = lazy(() => import('../pages/Admin/UserPage'));
  const FaultsPage = lazy(() => import('../pages/Admin/FaultsPage'));
  const MetricsPage = lazy(() => import('../pages/Metrics'));
  return [
    {
      path: '/admin',
      element: (
        <Suspense fallback={<div className="min-h-[100dvh] bg-tzipur-cream" />}>
          <AdminLayout />
        </Suspense>
      ),
      errorElement: <GlobalError />,
      children: [
        { index: true, loader: () => redirect('/admin/users') },
        { path: 'mfa', element: <MfaPage /> },
        { path: 'users', element: <UsersPage /> },
        { path: 'users/:userId', element: <UserPage /> },
        { path: 'faults', element: <FaultsPage /> },
        // The metrics report (F-D, 41), behind the admin check since ADM.
        { path: 'metrics', element: <MetricsPage /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
    {
      // The old address of the metrics report.
      path: '/metrics',
      loader: () => redirect('/admin/metrics'),
    },
  ];
}
