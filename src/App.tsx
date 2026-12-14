import { Loader2 } from 'lucide-react';
import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { isSupabaseConfigured } from './data/supabaseClient';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { ToastProvider } from './hooks/useToast';
import { AddExpensePage } from './pages/AddExpensePage';
import { AddIncomePage } from './pages/AddIncomePage';
import { BackupSyncPage } from './pages/BackupSyncPage';
import { CashReconciliationPage } from './pages/CashReconciliationPage';
import { CustomerDetailPage } from './pages/CustomerDetailPage';
import { CustomerFormPage } from './pages/CustomerFormPage';
import { CustomerListPage } from './pages/CustomerListPage';
import { DashboardPage } from './pages/DashboardPage';
import { DeliveryDetailPage } from './pages/DeliveryDetailPage';
import { DeliveryOrdersPage } from './pages/DeliveryOrdersPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { InitialSetupPage } from './pages/InitialSetupPage';
import { InventoryAdjustmentPage } from './pages/InventoryAdjustmentPage';
import { InventoryPage } from './pages/InventoryPage';
import { LoginPage } from './pages/LoginPage';
import { MorePage } from './pages/MorePage';
import { NewTransactionPage } from './pages/NewTransactionPage';
import { PaymentCollectionPage } from './pages/PaymentCollectionPage';
import { ReceivableDetailPage } from './pages/ReceivableDetailPage';
import { ReceivablesPage } from './pages/ReceivablesPage';
import { ReminderCenterPage } from './pages/ReminderCenterPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionDetailPage } from './pages/TransactionDetailPage';
import { TransactionHistoryPage } from './pages/TransactionHistoryPage';
import { WalletDashboardPage } from './pages/WalletDashboardPage';
import { WalletDetailPage } from './pages/WalletDetailPage';
import { WalletTransferPage } from './pages/WalletTransferPage';
import { SyncProvider } from './sync/SyncContext';

const SwNavigationBridge: React.FC = () => {
  const navigate = useNavigate();
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.data?.type === 'NAVIGATE' && typeof event.data.url === 'string') {
        navigate(event.data.url);
      }
    };
    navigator.serviceWorker?.addEventListener('message', handler);
    return () => navigator.serviceWorker?.removeEventListener('message', handler);
  }, [navigate]);
  return null;
};

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { loading, hasAccount, session } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F2F2F7] text-indigo-600 dark:bg-black dark:text-indigo-400">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }
  if (!session) {
    if (isSupabaseConfigured || hasAccount) {
      return <Navigate to="/login" replace />;
    }
    return <Navigate to="/setup" replace />;
  }
  return <>{children}</>;
};

const AppRoutes: React.FC = () => {
  const { loading, hasAccount, session } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F2F2F7] text-indigo-600 dark:bg-black dark:text-indigo-400">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={session ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route
        path="/setup"
        element={
          session ? (
            <Navigate to="/" replace />
          ) : hasAccount ? (
            <Navigate to="/login" replace />
          ) : (
            <InitialSetupPage />
          )
        }
      />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/transactions"
        element={
          <ProtectedRoute>
            <TransactionHistoryPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/transactions/new"
        element={
          <ProtectedRoute>
            <NewTransactionPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/transactions/:id"
        element={
          <ProtectedRoute>
            <TransactionDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customers"
        element={
          <ProtectedRoute>
            <CustomerListPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customers/new"
        element={
          <ProtectedRoute>
            <CustomerFormPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customers/:id/edit"
        element={
          <ProtectedRoute>
            <CustomerFormPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customers/:id"
        element={
          <ProtectedRoute>
            <CustomerDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/receivables"
        element={
          <ProtectedRoute>
            <ReceivablesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/receivables/:id"
        element={
          <ProtectedRoute>
            <ReceivableDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/payments/collect"
        element={
          <ProtectedRoute>
            <PaymentCollectionPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/reminders"
        element={
          <ProtectedRoute>
            <ReminderCenterPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wallets"
        element={
          <ProtectedRoute>
            <WalletDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wallets/income"
        element={
          <ProtectedRoute>
            <AddIncomePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wallets/transfer"
        element={
          <ProtectedRoute>
            <WalletTransferPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wallets/reconcile"
        element={
          <ProtectedRoute>
            <CashReconciliationPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/wallets/:id"
        element={
          <ProtectedRoute>
            <WalletDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/expenses"
        element={
          <ProtectedRoute>
            <ExpensesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/expenses/new"
        element={
          <ProtectedRoute>
            <AddExpensePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/inventory"
        element={
          <ProtectedRoute>
            <InventoryPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/inventory/adjust"
        element={
          <ProtectedRoute>
            <InventoryAdjustmentPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/deliveries"
        element={
          <ProtectedRoute>
            <DeliveryOrdersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/deliveries/:id"
        element={
          <ProtectedRoute>
            <DeliveryDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/reports"
        element={
          <ProtectedRoute>
            <ReportsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/backup-sync"
        element={
          <ProtectedRoute>
            <BackupSyncPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/more"
        element={
          <ProtectedRoute>
            <MorePage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <SyncProvider>
          <AuthProvider>
            <ToastProvider>
              <SwNavigationBridge />
              <AppRoutes />
            </ToastProvider>
          </AuthProvider>
        </SyncProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
