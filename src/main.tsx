import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { registerAppServiceWorker } from './lib/pushNotifications';
import { requestPersistentStorage } from './lib/storagePersistence';

void registerAppServiceWorker();
void requestPersistentStorage();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
