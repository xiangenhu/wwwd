import { useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider, captureToken } from './auth.jsx';
import Page from './Page.jsx';
import { PillarProvider } from './pillars.jsx';
import { PreferencesProvider, usePageAnimations } from './preferences.jsx';
import { ScenarioProvider } from './scenarios.jsx';

function Portal() {
  const page = useRef(null);
  usePageAnimations(page);

  return (
    <div ref={page}>
      <PillarProvider>
        <ScenarioProvider>
          <Page />
        </ScenarioProvider>
      </PillarProvider>
    </div>
  );
}

const token = captureToken();
createRoot(document.getElementById('root')).render(
  <PreferencesProvider>
    <AuthProvider initialToken={token}>
      <Portal />
    </AuthProvider>
  </PreferencesProvider>,
);
