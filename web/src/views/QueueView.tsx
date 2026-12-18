import { useState } from 'react';
import { api, type Job } from '../api';
import { go, useApp } from '../appState';
import { Icon } from '../components/ui';
import { t } from '../i18n';

const JOB_LABEL: Record<string, string> = { queued: t('queued'), running: t('running'), done: t('finished'), error: t('error'), cancelled: t('cancelled') };

export function QueueView() {
  const { jobs, reloadJobs } = useApp();
  return (
    <div className="main-inner">
      <div className="ph">
        <div>
          <h1>{t('Job queue')}</h1>
          <div className="sub">{t('Everything running on Claude/Codex in the background. The logs show every tool call.')}</div>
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
        <div className="empty">{t('No jobs yet.')}</div>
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
        {job.costUsd != null && <span className="muted mono" title={t('Claude cost (estimated)')}>${job.costUsd.toFixed(3)}</span>}
        {showProject && job.projectId && (
          <button className="btn xs ghost" onClick={() => go(`b/${job.projectId}/pages`)}>
            {t('open')}
          </button>
        )}
        {active && (
          <button className="btn xs danger" onClick={() => api.cancelJob(job.id).then(onChange)}>
            <Icon name="stop" /> {t('stop')}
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
