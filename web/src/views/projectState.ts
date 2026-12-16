import { createContext, useContext } from 'react';
import type { Job, Project, Summary } from '../api';

// ------------------------------------------------------------------ contexto do projeto
export interface ProjectCtx {
  p: Project;
  set: (p: Project) => void;
  patch: (b: any) => Promise<void>;
  summary: Summary | null;
  jobs: Job[];
  startJob: (kind: string, extra?: Record<string, unknown>, ok?: string) => Promise<void>;
  reload: () => void;
}
export const ProjectContext = createContext<ProjectCtx>(null as any);
export const useProject = () => useContext(ProjectContext);

