/**
 * Root provider: hydrates persisted state (or seeds the first-run demo data),
 * tracks connectivity, and exposes the store through context + the module
 * bridge used by the API layer.
 */

import NetInfo from '@react-native-community/netinfo';
import * as SplashScreen from 'expo-splash-screen';
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, type Dispatch, type ReactNode } from 'react';

import {
  seedAppPermissions,
  seedBots,
  seedConversations,
  seedDevices,
  seedLibrary,
  seedMessages,
  seedRules,
  seedRoutines,
  seedSettings,
  seedUsage,
} from '@/api/mock/seed';

import { loadPersisted, scheduleSave } from './persistence';
import { registerStore, unregisterStore } from './bridge';
import { initialState, PERSIST_VERSION, reducer, type Action, type AppState } from './state';

interface StoreValue {
  state: AppState;
  dispatch: Dispatch<Action>;
}

const StoreContext = createContext<StoreValue | null>(null);

function buildSeedPayload() {
  const bots = seedBots();
  return {
    version: PERSIST_VERSION,
    session: { signedIn: false, onboarded: false, user: null },
    bots,
    conversations: seedConversations(bots),
    messages: seedMessages(),
    routines: seedRoutines(),
    library: seedLibrary(),
    devices: seedDevices(),
    appPermissions: seedAppPermissions(),
    usage: seedUsage(),
    rules: seedRules(),
    settings: seedSettings(),
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Register the module bridge so the API layer can read/write the store.
  useEffect(() => {
    registerStore({
      getState: () => stateRef.current,
      dispatch,
    });
    return () => unregisterStore();
  }, []);

  // Hydrate from disk (or seed demo data on first run), then hide the splash.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const persisted = await loadPersisted();
      if (cancelled) return;
      dispatch({ type: 'HYDRATE', payload: persisted ?? buildSeedPayload() });
      await SplashScreen.hideAsync().catch(() => undefined);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist (debounced) once hydrated.
  useEffect(() => {
    if (!state.hydrated) return;
    scheduleSave(state);
  }, [state]);

  // Connectivity → online flag (drives offline banners + queued sends).
  useEffect(() => {
    const unsub = NetInfo.addEventListener((info) => {
      const online = Boolean(info.isConnected) && info.isInternetReachable !== false;
      dispatch({ type: 'SET_ONLINE', online });
    });
    return () => {
      unsub();
    };
  }, []);

  const value = useMemo<StoreValue>(() => ({ state, dispatch }), [state]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>');
  return ctx;
}

export function useDispatch(): Dispatch<Action> {
  return useStore().dispatch;
}
