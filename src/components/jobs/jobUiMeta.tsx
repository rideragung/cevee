import React from 'react';
import {
  IconArchive as Archive,
  IconChecks as Checks,
  IconCircleCheck as CircleCheck,
  IconCircleX as CircleX,
  IconClipboardCheck as ClipboardCheck,
  IconClock as Clock,
  IconCode as Code,
  IconNotebook as Notebook,
  IconSend as Send,
  IconUserCheck as UserCheck,
  IconUsers as Users,
} from '@tabler/icons-react';
import type { JobApplication, JobProgressStage, JobStatus } from '../../types/job';

export type JobSortKey = 'updated' | 'applied' | 'company';

export const JOB_SORT_OPTIONS: { key: JobSortKey; label: string }[] = [
  { key: 'updated', label: 'Last updated' },
  { key: 'applied', label: 'Applied date' },
  { key: 'company', label: 'Company (A–Z)' },
];

export const getStatusIcon = (status: JobStatus, className = 'size-3.5 shrink-0') => {
  switch (status) {
    case 'applied':
      return <Send className={className} />;
    case 'on_progress':
      return <Clock className={className} />;
    case 'offering':
      return <CircleCheck className={className} />;
    case 'rejected':
      return <CircleX className={className} />;
    case 'archived':
      return <Archive className={className} />;
  }
};

export const getStatusPillClasses = (status: JobStatus): string => {
  switch (status) {
    case 'applied':
      return 'border-violet-200 bg-violet-50 text-violet-800';
    case 'on_progress':
      return 'border-primary/25 bg-accent text-primary';
    case 'offering':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'rejected':
      return 'border-rose-200 bg-rose-50 text-rose-800';
    case 'archived':
      return 'border-border bg-muted text-muted-foreground';
  }
};

export const getProgressStageIcon = (
  stage: JobProgressStage,
  className = 'size-3 shrink-0'
) => {
  switch (stage) {
    case 'hr_interview':
      return <UserCheck className={className} />;
    case 'assessment_test':
      return <ClipboardCheck className={className} />;
    case 'technical_test':
      return <Code className={className} />;
    case 'user_interview':
      return <Users className={className} />;
    case 'preparing_interview':
      return <Notebook className={className} />;
    case 'interview_finished':
      return <Checks className={className} />;
  }
};

const US_FULL_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const US_SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
});

const UTC_SHORT_MONTH_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  timeZone: 'UTC',
});

const appliedDateCache = new Map<string, string>();

const parseIsoDate = (isoDate: string): Date => {
  const parts = isoDate.split('-').map(Number);
  return parts.length === 3 && parts.every((n) => Number.isFinite(n))
    ? new Date(parts[0], parts[1] - 1, parts[2])
    : new Date(isoDate);
};

export const formatUtcShortMonth = (date: Date): string =>
  UTC_SHORT_MONTH_FORMATTER.format(date);

export const formatAppliedDate = (isoDate: string): string => {
  const cached = appliedDateCache.get(isoDate);
  if (cached !== undefined) return cached;
  try {
    const date = parseIsoDate(isoDate);
    if (Number.isNaN(date.getTime())) return isoDate;
    const formatted = US_FULL_DATE_FORMATTER.format(date);
    if (appliedDateCache.size > 500) appliedDateCache.clear();
    appliedDateCache.set(isoDate, formatted);
    return formatted;
  } catch {
    return isoDate;
  }
};

export const formatInterviewDate = (isoDate: string, reference?: Date): string => {
  try {
    const date = parseIsoDate(isoDate);
    if (Number.isNaN(date.getTime())) return isoDate;
    const refYear = reference ? reference.getFullYear() : new Date().getFullYear();
    const sameYear = date.getFullYear() === refYear;
    return sameYear
      ? US_SHORT_DATE_FORMATTER.format(date)
      : US_FULL_DATE_FORMATTER.format(date);
  } catch {
    return isoDate;
  }
};

const toTime = (value?: string): number => {
  if (!value) return 0;
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
};

export const sortJobs = (list: JobApplication[], sortBy: JobSortKey): JobApplication[] => {
  if (list.length <= 1) return [...list];

  if (sortBy === 'company') {
    return [...list].sort((a, b) => a.company.localeCompare(b.company));
  }

  const isApplied = sortBy === 'applied';
  const decorated = list.map((job) => ({
    job,
    time: toTime(
      isApplied ? job.appliedDate || job.createdAt || job.updatedAt : job.updatedAt
    ),
  }));
  decorated.sort((a, b) => b.time - a.time);
  return decorated.map((entry) => entry.job);
};
