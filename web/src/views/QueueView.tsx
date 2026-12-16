import { useState } from 'react';
import { api, type Job } from '../api';
import { go, useApp } from '../appState';
import { Icon } from '../components/ui';

const JOB_LABEL: Record<string, string> = { queued: 'na fila', running: 'rodando', done: 'concluída', error: 'erro', cancelled: 'cancelada' };

export function QueueView() {
  const { jobs, reloadJobs } = useApp();
  return (
    <div className="main-inner">
      <div className="ph">
        <div>
          <h1>Fila de tarefas</h1>
          <div className="sub">Tudo que roda no Claude/Codex em segundo plano. Os logs mostram cada ferramenta chamada.</div>
        </div>
      </div>
      <div className="crayon-line" />
      {jobs.length ? (
        <div className="stack">
          {jobs.map((j) => (
            <JobCard key={j.id} job={j} onChange={reloadJobs} showProject />
          ))}
        </div>
      ) : (
        <div className="empty">Nenhuma tarefa ainda.</div>
      )}
    </div>
  );
}

export function JobCard({ job, onChange, showProject, defaultOpen }: { job: Job; onChange: () => void; showProject?: boolean; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen ?? job.status === 'running');
  const active = job.status === 'running' || job.status === 'queued';
  const dur = job.startedAt ? Math.round(((job.finishedAt ? Date.parse(job.finishedAt) : Date.now()) - Date.parse(job.startedAt)) / 1000) : 0;
  return (
    <div className="job">
      <div className="job-top">
        <span className={`chip ${job.status === 'done' ? 'approved' : job.status} ${job.status === 'running' ? 'pulse' : ''}`}>{JOB_LABEL[job.status] ?? job.status}</span>
        <span style={{ flex: 1, cursor: 'pointer' }} onClick={() => setOpen(!open)}>
          {job.label}
        </span>
        <span className="muted mono">{dur ? `${Math.floor(dur / 60)}m${String(dur % 60).padStart(2, '0')}s` : ''}</span>
        {job.costUsd != null && <span className="muted mono" title="custo do Claude (estimado)">${job.costUsd.toFixed(3)}</span>}
        {showProject && job.projectId && (
          <button className="btn xs ghost" onClick={() => go(`b/${job.projectId}/paginas`)}>
            abrir
          </button>
        )}
        {active && (
          <button className="btn xs danger" onClick={() => api.cancelJob(job.id).then(onChange)}>
            <Icon name="stop" /> parar
          </button>
        )}
        <button className="btn xs ghost" onClick={() => setOpen(!open)}>
          <Icon name={open ? 'up' : 'down'} />
        </button>
      </div>
      {job.error && <div className="job-err">{job.error}</div>}
      {open && job.log.length > 0 && <div className="job-log">{job.log.join('\n')}</div>}
    </div>
  );
}
