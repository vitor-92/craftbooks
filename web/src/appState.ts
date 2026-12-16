import { createContext, useContext, useEffect, useState } from 'react';
import type { Job, Meta, ProjectSummaryItem } from './api';

// ------------------------------------------------------------------ roteamento por hash
export function useRoute() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const f = () => setHash(location.hash);
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
}
export const go = (path: string) => (location.hash = '/' + path);

// ------------------------------------------------------------------ estado global
export interface AppState {
  meta: Meta | null;
  reloadMeta: () => void;
  projects: ProjectSummaryItem[];
  reloadProjects: () => void;
  jobs: Job[];
  reloadJobs: () => void;
}
export const AppCtx = createContext<AppState>(null as any);
export const useApp = () => useContext(AppCtx);

