const DEPLOYMENT_STYLES = {
  Queued: 'bg-slate-100 text-slate-700 ring-slate-200',
  Running: 'bg-blue-50 text-blue-700 ring-blue-200',
  Successful: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Failed: 'bg-rose-50 text-rose-700 ring-rose-200'
};

const DOT_STYLES = {
  Queued: 'bg-slate-400',
  Running: 'bg-blue-500 animate-pulse',
  Successful: 'bg-emerald-500',
  Failed: 'bg-rose-500'
};

const INCIDENT_STATUS_STYLES = {
  Open: 'bg-rose-50 text-rose-700 ring-rose-200',
  Investigating: 'bg-amber-50 text-amber-700 ring-amber-200',
  Resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-200'
};

const SEVERITY_STYLES = {
  Low: 'bg-slate-100 text-slate-700 ring-slate-200',
  Medium: 'bg-amber-50 text-amber-700 ring-amber-200',
  High: 'bg-orange-50 text-orange-700 ring-orange-200',
  Critical: 'bg-rose-50 text-rose-700 ring-rose-200'
};

const LOG_LEVEL_STYLES = {
  info: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  warn: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  error: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  success: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
};

export function StatusBadge({ status }) {
  const cls = DEPLOYMENT_STYLES[status] || 'bg-slate-100 text-slate-700 ring-slate-200';
  const dot = DOT_STYLES[status] || 'bg-slate-400';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status}
    </span>
  );
}

export function IncidentStatusBadge({ status }) {
  const cls = INCIDENT_STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 ring-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}
    >
      {status}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const cls = SEVERITY_STYLES[severity] || 'bg-slate-100 text-slate-700 ring-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}
    >
      {severity}
    </span>
  );
}

export function LogLevelBadge({ level }) {
  const cls = LOG_LEVEL_STYLES[level] || 'bg-slate-500/20 text-slate-300 ring-slate-500/30';
  return (
    <span
      className={`inline-flex w-16 justify-center rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide ring-1 ring-inset ${cls}`}
    >
      {level}
    </span>
  );
}

export function EnvironmentTag({ environment }) {
  const styles = {
    Production: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    Staging: 'bg-amber-50 text-amber-700 ring-amber-200',
    Development: 'bg-slate-100 text-slate-700 ring-slate-200'
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
        styles[environment] || styles.Development
      }`}
    >
      {environment}
    </span>
  );
}
