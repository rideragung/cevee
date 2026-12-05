import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconAlertCircle as AlertCircle,
  IconArchive as Archive,
  IconArrowBackUp as UndoIcon,
  IconArrowLeft as ArrowLeft,
  IconArrowsSort as ArrowUpDown,
  IconCalendar as Calendar,
  IconCalendarPlus as CalendarPlus,
  IconCheck as Check,
  IconChevronDown as ChevronDown,
  IconCopy as Copy,
  IconDotsVertical as MoreVertical,
  IconEdit as Edit2,
  IconExternalLink as ExternalLink,
  IconEye as Eye,
  IconFileText as FileText,
  IconFilter as Filter,
  IconLayoutKanban as LayoutKanban,
  IconList as List,
  IconPlus as Plus,
  IconRestore as Restore,
  IconSearch as Search,
  IconTrash as Trash2,
  IconX as X,
} from '@tabler/icons-react';
import {
  ActiveJobStatus,
  BOARD_JOB_STATUSES,
  DEFAULT_JOB_FILTERS,
  EMPLOYMENT_TYPE_LABELS,
  JOB_INDUSTRY_LABELS,
  JOB_PLATFORM_LABELS,
  JOB_PROGRESS_STAGE_LABELS,
  JOB_STATUS_CHOICES,
  applicationStatusLabel,
  JOB_STATUS_LABELS,
  JobApplication,
  JobApplicationInput,
  JobFiltersState,
  JobProgressStage,
  JobStatus,
  WORK_MODE_LABELS,
} from '../../types/job';
import { ResumeDocument } from '../../types/resume';
import { matchJobToResume } from '../../lib/domain/jdMatch';
import { downloadJobCalendar, eventLabel, scheduleDate } from '../../lib/domain/jobCalendar';
import { formatRelativeTime } from '../../utils/relativeTime';
import { ConfirmDialog } from '../ConfirmDialog';
import { JobEmptyState } from './JobEmptyState';
import { JobFilterDialog } from './JobFilterDialog';
import { JobFormDialog } from './JobFormDialog';
import { JobTrackerStats } from './JobTrackerStats';
import {
  JOB_SORT_OPTIONS,
  JobSortKey,
  formatAppliedDate,
  formatInterviewDate,
  formatUtcShortMonth,
  getStatusPillClasses,
  sortJobs,
} from './jobUiMeta';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ToastAction } from '@/components/ui/toast';
import { useToast } from '@/components/ui/use-toast';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

interface JobTrackerViewProps {
  jobs: JobApplication[];
  resumes: ResumeDocument[];
  onSaveJob: (input: JobApplicationInput, existingId?: string) => void;
  onUpdateJobStatus: (
    jobId: string,
    nextStatus: JobStatus,
    nextProgressStage?: JobProgressStage
  ) => void;
  onDeleteJob: (jobId: string) => void;
  onTailorResumeForJob: (
    baseResumeId: string,
    company: string,
    role: string,
    jobId?: string
  ) => string | null;
  onSelectResume: (resumeId: string) => void;
  onPreviewResume: (resumeId: string) => void;
  syncNotice?: React.ReactNode;
  isCloudUser?: boolean;
}

type JobViewMode = 'board' | 'list';
type JobPeriodFilter = { date: string } | { year: number };
const JOB_VIEW_STORAGE_KEY = 'cevee.jobs.view';
const JOB_SORT_STORAGE_KEY = 'cevee.jobs.sort';
const JOB_VIEW_MODES: readonly JobViewMode[] = ['board', 'list'];
const JOB_SORT_KEYS: readonly JobSortKey[] = ['updated', 'applied', 'company'];
const EMPTY_JOBS: JobApplication[] = [];

const getStageDisplayLabel = (status: JobStatus, step?: JobProgressStage): string =>
  step ? JOB_PROGRESS_STAGE_LABELS[step] : JOB_STATUS_LABELS[status];

let emptyDragCanvas: HTMLCanvasElement | null = null;
const getEmptyDragCanvas = (): HTMLCanvasElement | null => {
  if (typeof document === 'undefined') return null;
  if (!emptyDragCanvas) {
    emptyDragCanvas = document.createElement('canvas');
    emptyDragCanvas.width = 1;
    emptyDragCanvas.height = 1;
  }
  return emptyDragCanvas;
};

const APPLIED_STATUS_CHOICES = JOB_STATUS_CHOICES.filter((c) => c.status === 'applied');
const ON_PROGRESS_STATUS_CHOICES = JOB_STATUS_CHOICES.filter((c) => c.status === 'on_progress');
const OUTCOME_STATUS_CHOICES = JOB_STATUS_CHOICES.filter(
  (c) => c.status === 'offering' || c.status === 'rejected'
);

const stageRowClasses = (st: ActiveJobStatus, isSelected: boolean): string => {
  switch (st) {
    case 'applied':
      return isSelected
        ? 'bg-violet-100/80 text-violet-800 focus:bg-violet-100 focus:text-violet-800'
        : 'text-foreground focus:bg-violet-50 focus:text-violet-800';
    case 'on_progress':
      return isSelected
        ? 'bg-accent text-primary focus:bg-accent focus:text-primary'
        : 'text-foreground focus:bg-accent focus:text-primary';
    case 'offering':
      return isSelected
        ? 'bg-emerald-100/80 text-emerald-800 focus:bg-emerald-100 focus:text-emerald-800'
        : 'text-foreground focus:bg-emerald-50 focus:text-emerald-800';
    case 'rejected':
      return isSelected
        ? 'bg-rose-100/80 text-rose-800 focus:bg-rose-100 focus:text-rose-800'
        : 'text-foreground focus:bg-rose-50 focus:text-rose-800';
  }
};

interface StageDropdownProps {
  job: JobApplication;
  board?: boolean;
  onMoveJob: (job: JobApplication, status: ActiveJobStatus, step?: JobProgressStage) => void;
}

const StageDropdown = React.memo<StageDropdownProps>(({ job, board = false, onMoveJob }) => {
  const [open, setOpen] = useState(false);
  const current = applicationStatusLabel(job);

  const renderItem = (choice: (typeof JOB_STATUS_CHOICES)[number]) => {
    const isSelected = choice.label === current;
    return (
      <DropdownMenuItem
        key={choice.value}
        onClick={() => onMoveJob(job, choice.status, choice.step)}
        className={cn(
          'flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs cursor-pointer',
          isSelected ? 'font-bold' : 'font-normal',
          stageRowClasses(choice.status, isSelected)
        )}
      >
        <span aria-current={isSelected || undefined}>{choice.label}</span>
        {isSelected && <Check className="size-3.5 shrink-0" />}
      </DropdownMenuItem>
    );
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={
            board
              ? 'inline-flex min-h-11 items-center gap-2 rounded px-1 text-xs font-semibold text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring'
              : cn(
                  'relative inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors after:absolute after:-inset-1.5 after:content-[""]',
                  getStatusPillClasses(job.status)
                )
          }
          title={`Change status: ${current}`}
          id={`move-${job.id}`}
          aria-label={`Change status for ${job.role} at ${job.company}: ${current}`}
        >
          <span>{current}</span>
          <ChevronDown className="size-3 opacity-70 shrink-0" />
        </button>
      </DropdownMenuTrigger>
      {open && (
        <DropdownMenuContent align="end" className="w-52">
          {APPLIED_STATUS_CHOICES.map(renderItem)}
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
              In progress
            </DropdownMenuLabel>
            {ON_PROGRESS_STATUS_CHOICES.map(renderItem)}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
              Outcome
            </DropdownMenuLabel>
            {OUTCOME_STATUS_CHOICES.map(renderItem)}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      )}
    </DropdownMenu>
  );
});
StageDropdown.displayName = 'StageDropdown';

interface JobActionsMenuProps {
  job: JobApplication;
  hasResumes: boolean;
  onOpenEdit: (job: JobApplication, field?: 'resume' | 'schedule') => void;
  onPreviewResume: (resumeId: string) => void;
  onSelectResume: (resumeId: string) => void;
  onTailorResumeForJob: (
    baseResumeId: string,
    company: string,
    role: string,
    jobId?: string
  ) => string | null;
  onMoveJob: (job: JobApplication, status: ActiveJobStatus, step?: JobProgressStage) => void;
  onArchiveJob: (job: JobApplication) => void;
  onDeleteJobRequest: (job: JobApplication) => void;
}

const JobActionsMenu = React.memo<JobActionsMenuProps>(
  ({
    job,
    hasResumes,
    onOpenEdit,
    onPreviewResume,
    onSelectResume,
    onTailorResumeForJob,
    onMoveJob,
    onArchiveJob,
    onDeleteJobRequest,
  }) => {
    const [open, setOpen] = useState(false);
    const baseResumeId = job.resumeId;
    const isArchived = job.status === 'archived';

    return (
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative size-7 shrink-0 rounded-lg text-muted-foreground after:absolute after:-inset-2 after:content-[''] hover:text-foreground"
            title="More actions"
            aria-label={`More actions for ${job.role} at ${job.company}`}
          >
            <MoreVertical className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        {open && (
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem
              onClick={() => onOpenEdit(job)}
              className="gap-2 text-xs cursor-pointer"
            >
              <Edit2 className="size-3.5 text-muted-foreground" />
              <span>Edit application</span>
            </DropdownMenuItem>
            {baseResumeId && (
              <>
                <DropdownMenuItem
                  onClick={() => onPreviewResume(baseResumeId)}
                  className="gap-2 text-xs"
                >
                  <Eye className="size-3.5" />
                  Preview resume
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => onSelectResume(baseResumeId)}
                  className="gap-2 text-xs"
                >
                  <FileText className="size-3.5" />
                  Edit resume
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    onTailorResumeForJob(baseResumeId, job.company, job.role, job.id)
                  }
                  className="gap-2 text-xs cursor-pointer"
                >
                  <Copy className="size-3.5 text-muted-foreground" />
                  <span>Duplicate & tailor resume</span>
                </DropdownMenuItem>
              </>
            )}
            {!baseResumeId && hasResumes && (
              <DropdownMenuItem
                onClick={() => onOpenEdit(job, 'resume')}
                className="gap-2 text-xs"
              >
                <FileText className="size-3.5" />
                Link resume
              </DropdownMenuItem>
            )}
            {job.jobUrl && (
              <DropdownMenuItem
                onClick={() => window.open(job.jobUrl, '_blank', 'noopener,noreferrer')}
                className="gap-2 text-xs cursor-pointer"
              >
                <ExternalLink className="size-3.5 text-muted-foreground" />
                <span>Open job posting</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            {isArchived ? (
              <DropdownMenuItem
                onClick={() =>
                  job.archivedFrom
                    ? onMoveJob(job, job.archivedFrom, job.progressStage)
                    : onOpenEdit(job)
                }
                className="gap-2 text-xs cursor-pointer"
              >
                <Restore className="size-3.5 text-muted-foreground" />
                <span>Restore application</span>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                onClick={() => onArchiveJob(job)}
                className="gap-2 text-xs cursor-pointer"
              >
                <Archive className="size-3.5 text-muted-foreground" />
                <span>Archive</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onClick={() => onDeleteJobRequest(job)}
              className="gap-2 text-xs text-destructive focus:text-destructive cursor-pointer"
            >
              <Trash2 className="size-3.5" />
              <span>Delete</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        )}
      </DropdownMenu>
    );
  }
);
JobActionsMenu.displayName = 'JobActionsMenu';

interface KanbanCardProps {
  job: JobApplication;
  todayUtcMs: number;
  hasResumes: boolean;
  onDragStartCard: (e: React.DragEvent<HTMLDivElement>, jobId: string) => void;
  onDragEndCard: () => void;
  onMoveJob: (job: JobApplication, status: ActiveJobStatus, step?: JobProgressStage) => void;
  onOpenEdit: (job: JobApplication, field?: 'resume' | 'schedule') => void;
  onPreviewResume: (resumeId: string) => void;
  onSelectResume: (resumeId: string) => void;
  onTailorResumeForJob: (
    baseResumeId: string,
    company: string,
    role: string,
    jobId?: string
  ) => string | null;
  onArchiveJob: (job: JobApplication) => void;
  onDeleteJobRequest: (job: JobApplication) => void;
}

const KanbanCard = React.memo<KanbanCardProps>(
  ({
    job,
    todayUtcMs,
    hasResumes,
    onDragStartCard,
    onDragEndCard,
    onMoveJob,
    onOpenEdit,
    onPreviewResume,
    onSelectResume,
    onTailorResumeForJob,
    onArchiveJob,
    onDeleteJobRequest,
  }) => {
    const scheduled = scheduleDate(job.interviewDate);
    const past = Boolean(scheduled && +scheduled < todayUtcMs);

    return (
      <Card
        draggable
        data-job-card-id={job.id}
        onDragStart={(e) => onDragStartCard(e, job.id)}
        onDragEnd={onDragEndCard}
        className="job-card group relative flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-3 [@media(hover:hover)]:hover:border-foreground/20 [@media(hover:hover)]:hover:shadow-sm"
      >
        <header className="flex items-center justify-between gap-2 border-b border-border">
          <StageDropdown job={job} board={true} onMoveJob={onMoveJob} />
          <JobActionsMenu
            job={job}
            hasResumes={hasResumes}
            onOpenEdit={onOpenEdit}
            onPreviewResume={onPreviewResume}
            onSelectResume={onSelectResume}
            onTailorResumeForJob={onTailorResumeForJob}
            onMoveJob={onMoveJob}
            onArchiveJob={onArchiveJob}
            onDeleteJobRequest={onDeleteJobRequest}
          />
        </header>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold tracking-tight text-foreground">
              <button
                type="button"
                onClick={() => onOpenEdit(job)}
                className="line-clamp-2 max-w-full break-words text-left hover:underline hover:underline-offset-4"
                title={`Edit ${job.role} at ${job.company}`}
              >
                {job.role}
              </button>
            </h3>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <span className="truncate">{job.company}</span>
              {job.jobUrl && (
                <a
                  href={job.jobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open job posting"
                  aria-label={`Open job posting for ${job.role} at ${job.company}`}
                  className="relative inline-flex text-muted-foreground hover:text-primary after:absolute after:-inset-1.5 after:content-['']"
                >
                  <ExternalLink className="size-3 shrink-0" />
                </a>
              )}
            </div>
          </div>
        </div>

        {job.status === 'on_progress' ? (
          <div className="flex min-w-0 items-center gap-2">
            {scheduled && job.interviewDate ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenEdit(job, 'schedule')}
                  aria-label={`Edit schedule: ${eventLabel(job)}, ${formatAppliedDate(job.interviewDate)}`}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded text-left hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex min-w-10 shrink-0 flex-col items-center rounded-lg px-1.5 py-1 tabular-nums',
                      past
                        ? 'bg-muted text-muted-foreground'
                        : 'bg-accent text-accent-foreground'
                    )}
                  >
                    <span className="text-[10px] uppercase">{formatUtcShortMonth(scheduled)}</span>
                    <strong className="text-base leading-5">{scheduled.getUTCDate()}</strong>
                  </span>
                  <span className="min-w-0 text-xs font-semibold">
                    <span className="block truncate">{past ? 'Past schedule' : 'Scheduled'}</span>
                    <time
                      dateTime={job.interviewDate}
                      className="block font-normal text-muted-foreground tabular-nums"
                    >
                      {scheduled.getUTCFullYear()}
                    </time>
                  </span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0"
                  title="Add to calendar (.ics)"
                  aria-label={`Add ${eventLabel(job)} at ${job.company} to calendar (.ics)`}
                  onClick={() => downloadJobCalendar(job)}
                >
                  <CalendarPlus className="size-4" />
                </Button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onOpenEdit(job, 'schedule')}
                className="inline-flex min-h-11 items-center gap-2 rounded px-1 text-xs font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CalendarPlus className="size-4" />
                Set schedule
              </button>
            )}
          </div>
        ) : (job.status === 'offering' || job.status === 'rejected') &&
          scheduled &&
          job.interviewDate ? (
          <div className="flex min-w-0 items-center gap-2">
            <div
              aria-label={`Schedule history: ${
                job.progressStage ? JOB_PROGRESS_STAGE_LABELS[job.progressStage] : eventLabel(job)
              }, ${formatAppliedDate(job.interviewDate)}`}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-2"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex min-w-10 shrink-0 flex-col items-center rounded-lg px-1.5 py-1 tabular-nums',
                  past
                    ? 'bg-muted text-muted-foreground'
                    : 'bg-accent text-accent-foreground'
                )}
              >
                <span className="text-[10px] uppercase">{formatUtcShortMonth(scheduled)}</span>
                <strong className="text-base leading-5">{scheduled.getUTCDate()}</strong>
              </span>
              <span className="min-w-0 text-xs font-semibold">
                <span className="block truncate">
                  {job.progressStage
                    ? JOB_PROGRESS_STAGE_LABELS[job.progressStage]
                    : past
                      ? 'Past schedule'
                      : 'Scheduled'}
                </span>
                <time
                  dateTime={job.interviewDate}
                  className="block font-normal text-muted-foreground tabular-nums"
                >
                  {scheduled.getUTCFullYear()}
                </time>
              </span>
            </div>
          </div>
        ) : null}
        <footer className="mt-auto border-t border-border pt-2 text-xs text-muted-foreground tabular-nums">
          {job.appliedDate ? (
            <>
              Applied <time dateTime={job.appliedDate}>{formatAppliedDate(job.appliedDate)}</time>
            </>
          ) : (
            'Applied date not set'
          )}
        </footer>
      </Card>
    );
  }
);
KanbanCard.displayName = 'KanbanCard';

interface KanbanColumnProps {
  colStatus: ActiveJobStatus;
  colJobs: JobApplication[];
  isDropTarget: boolean;
  todayUtcMs: number;
  hasResumes: boolean;
  onCreateInStage: (stage: ActiveJobStatus) => void;
  onColumnDragOver: (e: React.DragEvent<HTMLDivElement>, colStatus: ActiveJobStatus) => void;
  onColumnDragLeave: (e: React.DragEvent<HTMLDivElement>, colStatus: ActiveJobStatus) => void;
  onColumnDrop: (e: React.DragEvent<HTMLDivElement>, colStatus: ActiveJobStatus) => void;
  onDragStartCard: (e: React.DragEvent<HTMLDivElement>, jobId: string) => void;
  onDragEndCard: () => void;
  onMoveJob: (job: JobApplication, status: ActiveJobStatus, step?: JobProgressStage) => void;
  onOpenEdit: (job: JobApplication, field?: 'resume' | 'schedule') => void;
  onPreviewResume: (resumeId: string) => void;
  onSelectResume: (resumeId: string) => void;
  onTailorResumeForJob: (
    baseResumeId: string,
    company: string,
    role: string,
    jobId?: string
  ) => string | null;
  onArchiveJob: (job: JobApplication) => void;
  onDeleteJobRequest: (job: JobApplication) => void;
}

const KanbanColumn = React.memo<KanbanColumnProps>(
  ({
    colStatus,
    colJobs,
    isDropTarget,
    todayUtcMs,
    hasResumes,
    onCreateInStage,
    onColumnDragOver,
    onColumnDragLeave,
    onColumnDrop,
    onDragStartCard,
    onDragEndCard,
    onMoveJob,
    onOpenEdit,
    onPreviewResume,
    onSelectResume,
    onTailorResumeForJob,
    onArchiveJob,
    onDeleteJobRequest,
  }) => (
    <div
      data-stage={colStatus}
      onDragOver={(e) => onColumnDragOver(e, colStatus)}
      onDragLeave={(e) => onColumnDragLeave(e, colStatus)}
      onDrop={(e) => onColumnDrop(e, colStatus)}
      className={cn(
        'job-lane flex min-w-0 flex-col rounded-xl p-2',
        isDropTarget && 'ring-2 ring-inset ring-primary'
      )}
    >
      {/* Column Header */}
      <div className="mb-2 flex items-center justify-between px-1">
        <h2
          className="job-stage-badge"
          aria-label={`${JOB_STATUS_LABELS[colStatus]}, ${colJobs.length} ${
            colJobs.length === 1 ? 'application' : 'applications'
          }`}
        >
          <span>{JOB_STATUS_LABELS[colStatus]}</span>
          <span className="job-stage-count">{colJobs.length}</span>
        </h2>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onCreateInStage(colStatus)}
          className="relative size-7 text-muted-foreground hover:text-foreground after:absolute after:-inset-2 after:content-['']"
          title={`Add application to ${JOB_STATUS_LABELS[colStatus]}`}
          aria-label={`Add application to ${JOB_STATUS_LABELS[colStatus]}`}
        >
          <Plus className="size-3.5" />
        </Button>
      </div>

      {/* Column Cards */}
      <div className="flex flex-col gap-2">
        {colJobs.length === 0 ? (
          <div className="px-1 pb-4 pt-2">
            <p className="text-xs text-muted-foreground">
              No applications in {JOB_STATUS_LABELS[colStatus].toLowerCase()}
            </p>
          </div>
        ) : (
          colJobs.map((job) => (
            <KanbanCard
              key={job.id}
              job={job}
              todayUtcMs={todayUtcMs}
              hasResumes={hasResumes}
              onDragStartCard={onDragStartCard}
              onDragEndCard={onDragEndCard}
              onMoveJob={onMoveJob}
              onOpenEdit={onOpenEdit}
              onPreviewResume={onPreviewResume}
              onSelectResume={onSelectResume}
              onTailorResumeForJob={onTailorResumeForJob}
              onArchiveJob={onArchiveJob}
              onDeleteJobRequest={onDeleteJobRequest}
            />
          ))
        )}
      </div>
    </div>
  )
);
KanbanColumn.displayName = 'KanbanColumn';

const readStoredValue = <T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T
): T => {
  try {
    const value = window.localStorage.getItem(key);
    return allowed.includes(value as T) ? (value as T) : fallback;
  } catch {
    return fallback;
  }
};

const writeStoredValue = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    return;
  }
};

export const JobTrackerView: React.FC<JobTrackerViewProps> = ({
  jobs,
  resumes,
  onSaveJob,
  onUpdateJobStatus,
  onDeleteJob,
  onTailorResumeForJob,
  onSelectResume,
  onPreviewResume,
  syncNotice,
  isCloudUser = false,
}) => {
  const [viewMode, setViewMode] = useState<JobViewMode>(() =>
    readStoredValue(JOB_VIEW_STORAGE_KEY, JOB_VIEW_MODES, 'board')
  );
  const [sortBy, setSortBy] = useState<JobSortKey>(() =>
    readStoredValue(JOB_SORT_STORAGE_KEY, JOB_SORT_KEYS, 'updated')
  );
  const [filters, setFilters] = useState<JobFiltersState>(DEFAULT_JOB_FILTERS);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [periodFilter, setPeriodFilter] = useState<JobPeriodFilter | null>(null);
  const dateFilter = periodFilter && 'date' in periodFilter ? periodFilter.date : null;
  const yearFilter = periodFilter && 'year' in periodFilter ? periodFilter.year : null;
  const statusFilter = filters.status;
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const [showArchivedView, setShowArchivedView] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobApplication | null>(null);
  const [defaultFormStatus, setDefaultFormStatus] = useState<ActiveJobStatus>('applied');
  const [deletingJob, setDeletingJob] = useState<JobApplication | null>(null);
  const draggedJobIdRef = useRef<string | null>(null);
  const dragOverStatusRef = useRef<ActiveJobStatus | null>(null);
  const draggedCardElRef = useRef<HTMLElement | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const [isDraggingWithFilter, setIsDraggingWithFilter] = useState(false);
  const [dragOverStatus, setDragOverStatus] = useState<ActiveJobStatus | null>(null);
  const { toast, dismiss } = useToast();
  const activeToastRef = useRef<{ id: string; jobId: string } | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const jobsRef = useRef(jobs);
  jobsRef.current = jobs;
  const statusFilterRef = useRef(statusFilter);
  statusFilterRef.current = statusFilter;
  const progressFilterRef = useRef(filters.progressStage);
  progressFilterRef.current = filters.progressStage;
  const showArchivedViewRef = useRef(showArchivedView);
  showArchivedViewRef.current = showArchivedView;

  const headingRef = useRef<HTMLHeadingElement>(null);
  const formTriggerRef = useRef<HTMLElement | null>(null);
  const [focusField, setFocusField] = useState<'resume' | 'schedule'>();

  const openEditModal = useCallback(
    (job: JobApplication, field?: 'resume' | 'schedule') => {
      formTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setFocusField(field);
      setEditingJob(job);
      setDefaultFormStatus(job.status === 'archived' ? 'applied' : job.status);
      setIsFormOpen(true);
    },
    []
  );

  useEffect(() => {
    const active = activeToastRef.current;
    if (active && !jobs.some((j) => j.id === active.jobId)) {
      dismiss(active.id);
      activeToastRef.current = null;
    }
  }, [jobs, dismiss]);

  const showUndoToast = useCallback(
    ({
      job,
      description,
      undoAnnouncement,
      showViewCard = false,
    }: {
      job: JobApplication;
      description: React.ReactNode;
      undoAnnouncement: string;
      showViewCard?: boolean;
    }) => {
      const { id: jobId, status: prevStatus, progressStage: prevProgressStage } = job;
      let undone = false;
      setLiveAnnouncement('');

      const handleUndo = () => {
        if (undone) return;
        undone = true;
        onUpdateJobStatus(jobId, prevStatus, prevProgressStage);
        setLiveAnnouncement(undoAnnouncement);
        activeToastRef.current = null;
        requestAnimationFrame(() =>
          (document.getElementById(`move-${jobId}`) ?? headingRef.current)?.focus()
        );
      };

      const instance = toast({
        duration: 6000,
        description,
        action: (
          <>
            {showViewCard && (
              <Button
                id="view-moved-job"
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  instance.dismiss();
                  activeToastRef.current = null;
                  const moved = jobsRef.current.find((j) => j.id === jobId);
                  if (moved) openEditModal(moved);
                }}
                className="relative h-8 px-2.5 text-xs font-semibold text-primary after:absolute after:-inset-y-1.5 after:-inset-x-0.5 after:content-['']"
              >
                View card
              </Button>
            )}
            <ToastAction altText={undoAnnouncement} onClick={handleUndo}>
              <UndoIcon className="size-3.5" aria-hidden="true" />
              <span>Undo</span>
            </ToastAction>
          </>
        ),
      });

      activeToastRef.current = { id: instance.id, jobId };
    },
    [onUpdateJobStatus, openEditModal, toast]
  );

  const moveJob = useCallback(
    (job: JobApplication, status: ActiveJobStatus, step?: JobProgressStage) => {
      if (job.status === status && job.progressStage === step) return;
      const targetLabel = getStageDisplayLabel(status, step);
      const prevLabel = getStageDisplayLabel(job.status, job.progressStage);
      const isRestore = job.status === 'archived';
      const isSameColumnStepUpdate = !isRestore && job.status === status;
      const verb = isRestore ? 'Restored' : isSameColumnStepUpdate ? 'Updated' : 'Moved';
      const undoAnnouncement = isRestore
        ? `Returned ${job.role} at ${job.company} to Archived.`
        : isSameColumnStepUpdate
          ? `Reverted ${job.role} at ${job.company} to ${prevLabel}.`
          : `Moved ${job.role} at ${job.company} back to ${prevLabel}.`;

      const hiddenByStageFilter =
        !isRestore &&
        !showArchivedViewRef.current &&
        ((statusFilterRef.current !== 'all' && statusFilterRef.current !== status) ||
          (status === 'on_progress' &&
            progressFilterRef.current !== 'all' &&
            progressFilterRef.current !== step));

      onUpdateJobStatus(job.id, status, step);
      showUndoToast({
        job,
        description: (
          <>
            {verb}{' '}
            <span className="font-semibold">
              {job.role} at {job.company}
            </span>{' '}
            to {targetLabel}
          </>
        ),
        undoAnnouncement,
        showViewCard: hiddenByStageFilter,
      });
      requestAnimationFrame(() =>
        (document.getElementById(`move-${job.id}`) ?? headingRef.current)?.focus()
      );
    },
    [onUpdateJobStatus, showUndoToast]
  );

  useEffect(() => {
    writeStoredValue(JOB_VIEW_STORAGE_KEY, viewMode);
  }, [viewMode]);

  useEffect(() => {
    writeStoredValue(JOB_SORT_STORAGE_KEY, sortBy);
  }, [sortBy]);

  const switchArchivedView = useCallback((nextArchived: boolean) => {
    setShowArchivedView(nextArchived);
    setSearchQuery('');
    requestAnimationFrame(() => {
      headingRef.current?.focus();
    });
  }, []);

  const resumeMap = useMemo(() => {
    const map = new Map<string, ResumeDocument>();
    for (const resume of resumes) {
      map.set(resume.id, resume);
    }
    return map;
  }, [resumes]);

  const activeJobs = useMemo(
    () => jobs.filter((job) => job.status !== 'archived'),
    [jobs]
  );

  const archivedJobs = useMemo(
    () => jobs.filter((job) => job.status === 'archived'),
    [jobs]
  );

  const stats = useMemo(() => {
    let applied = 0;
    let onProgress = 0;
    let rejected = 0;
    let offering = 0;
    for (const job of activeJobs) {
      if (job.status === 'applied') applied += 1;
      if (job.status === 'on_progress') onProgress += 1;
      if (job.status === 'rejected') rejected += 1;
      if (job.status === 'offering') offering += 1;
    }
    return { total: activeJobs.length, applied, onProgress, rejected, offering };
  }, [activeJobs]);

  const { todayIso, todayUtcMs } = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    return {
      todayIso: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      todayUtcMs: Date.UTC(y, m, d),
    };
  }, []);

  const jobSearchIndex = useMemo(() => {
    const index = new Map<string, string>();
    for (const job of jobs) {
      const linkedTitle = job.resumeId ? resumeMap.get(job.resumeId)?.title || '' : '';
      const stageText = job.progressStage ? JOB_PROGRESS_STAGE_LABELS[job.progressStage] : '';
      const typeText = EMPLOYMENT_TYPE_LABELS[job.employmentType] || '';
      const workModeText = WORK_MODE_LABELS[job.workMode] || '';
      const platformText = job.jobPlatform ? JOB_PLATFORM_LABELS[job.jobPlatform] : '';
      const industryText = job.industry ? JOB_INDUSTRY_LABELS[job.industry] : '';
      index.set(
        job.id,
        `${job.company} ${job.role} ${job.location} ${job.notes} ${linkedTitle} ${stageText} ${typeText} ${workModeText} ${platformText} ${industryText}`.toLowerCase()
      );
    }
    return index;
  }, [jobs, resumeMap]);

  const deferredSearchQuery = useDeferredValue(searchQuery);
  const normalizedQuery = deferredSearchQuery.trim().toLowerCase();

  const visibleActiveJobs = useMemo(() => {
    const filtered = activeJobs.filter((job) => {
      if (filters.status !== 'all' && job.status !== filters.status) return false;
      if (
        filters.progressStage !== 'all' &&
        (job.status !== 'on_progress' || job.progressStage !== filters.progressStage)
      ) {
        return false;
      }
      if (filters.employmentType !== 'all' && job.employmentType !== filters.employmentType) return false;
      if (filters.workMode !== 'all' && job.workMode !== filters.workMode) return false;
      if (filters.jobPlatform !== 'all' && job.jobPlatform !== filters.jobPlatform) return false;
      if (filters.industry !== 'all' && job.industry !== filters.industry) return false;
      if (filters.upcomingInterviewOnly) {
        const interview = job.interviewDate?.slice(0, 10);
        if (!interview || interview < todayIso || job.status === 'rejected') return false;
      }
      if (filters.unlinkedResumeOnly && job.resumeId) return false;
      if (dateFilter) {
        const jobDate = (job.appliedDate || job.createdAt || '').slice(0, 10);
        if (jobDate !== dateFilter) return false;
      }
      if (yearFilter !== null) {
        const jobYear = Number((job.appliedDate || job.createdAt || '').slice(0, 4));
        if (jobYear !== yearFilter) return false;
      }
      if (!normalizedQuery) return true;
      return (jobSearchIndex.get(job.id) ?? '').includes(normalizedQuery);
    });
    return sortJobs(filtered, sortBy);
  }, [activeJobs, filters, dateFilter, yearFilter, normalizedQuery, sortBy, todayIso, jobSearchIndex]);

  const visibleArchivedJobs = useMemo(() => {
    if (!showArchivedView) return EMPTY_JOBS;
    const filtered = archivedJobs.filter((job) => {
      if (!normalizedQuery) return true;
      return (jobSearchIndex.get(job.id) ?? '').includes(normalizedQuery);
    });
    return sortJobs(filtered, sortBy);
  }, [showArchivedView, archivedJobs, normalizedQuery, sortBy, jobSearchIndex]);

  const prevJobsByStatusRef = useRef<Record<ActiveJobStatus, JobApplication[]>>({
    applied: [],
    on_progress: [],
    offering: [],
    rejected: [],
  });

  const jobsByStatus = useMemo(() => {
    const next: Record<ActiveJobStatus, JobApplication[]> = {
      applied: [],
      on_progress: [],
      offering: [],
      rejected: [],
    };
    for (const job of visibleActiveJobs) {
      if (job.status !== 'archived') {
        next[job.status].push(job);
      }
    }
    const prev = prevJobsByStatusRef.current;
    for (const status of BOARD_JOB_STATUSES) {
      const prevArr = prev[status];
      const nextArr = next[status];
      if (
        prevArr.length === nextArr.length &&
        prevArr.every((item, idx) => item === nextArr[idx])
      ) {
        next[status] = prevArr;
      }
    }
    prevJobsByStatusRef.current = next;
    return next;
  }, [visibleActiveJobs]);

  const boardColumns: readonly ActiveJobStatus[] = useMemo(
    () => (statusFilter !== 'all' && !isDraggingWithFilter ? [statusFilter] : BOARD_JOB_STATUSES),
    [statusFilter, isDraggingWithFilter]
  );

  const openCreateModal = useCallback((initialStage: ActiveJobStatus = 'applied') => {
    formTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setFocusField(undefined);
    setEditingJob(null);
    setDefaultFormStatus(initialStage);
    setIsFormOpen(true);
  }, []);

  const hasMobileActionBar = !showArchivedView && activeJobs.length > 0;
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (hasMobileActionBar) {
      document.documentElement.style.setProperty('--toast-bottom', '5rem');
    } else {
      document.documentElement.style.removeProperty('--toast-bottom');
    }
    return () => {
      document.documentElement.style.removeProperty('--toast-bottom');
    };
  }, [hasMobileActionBar]);

  const handleArchiveJob = useCallback(
    (job: JobApplication) => {
      if (job.status === 'archived') return;
      const prevLabel = getStageDisplayLabel(job.status, job.progressStage);
      onUpdateJobStatus(job.id, 'archived');
      showUndoToast({
        job,
        description: (
          <>
            Archived{' '}
            <span className="font-semibold">
              {job.role} at {job.company}
            </span>
          </>
        ),
        undoAnnouncement: `Restored ${job.role} at ${job.company} to ${prevLabel}.`,
      });
      requestAnimationFrame(() => headingRef.current?.focus());
    },
    [onUpdateJobStatus, showUndoToast]
  );

  const cleanupDragVisuals = useCallback(() => {
    if (dragCleanupRef.current) {
      dragCleanupRef.current();
      dragCleanupRef.current = null;
    }
    if (draggedCardElRef.current) {
      delete draggedCardElRef.current.dataset.dragging;
      draggedCardElRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupDragVisuals();
    };
  }, [cleanupDragVisuals]);

  const handleDragStartCard = useCallback(
    (e: React.DragEvent<HTMLDivElement>, jobId: string) => {
      cleanupDragVisuals();
      draggedJobIdRef.current = jobId;
      const cardEl = e.currentTarget;
      draggedCardElRef.current = cardEl;
      cardEl.dataset.dragging = 'true';

      if (e.dataTransfer) {
        try {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', jobId);
          const blankCanvas = getEmptyDragCanvas();
          if (blankCanvas && typeof e.dataTransfer.setDragImage === 'function') {
            e.dataTransfer.setDragImage(blankCanvas, 0, 0);
          }
        } catch {
          // Synthetic drag events in tests may not implement full DataTransfer.
        }
      }

      if (typeof document !== 'undefined') {
        const rect = cardEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const grabOffsetX =
            e.clientX > 0 ? Math.min(Math.max(e.clientX - rect.left, 16), rect.width - 16) : rect.width / 2;
          const grabOffsetY =
            e.clientY > 0 ? Math.min(Math.max(e.clientY - rect.top, 16), rect.height - 16) : 24;

          const proxyEl = document.createElement('div');
          proxyEl.className = 'job-drag-proxy no-print';
          proxyEl.setAttribute('aria-hidden', 'true');
          proxyEl.style.transform = `translate3d(${Math.round(rect.left)}px, ${Math.round(rect.top)}px, 0)`;

          const clone = cardEl.cloneNode(true) as HTMLElement;
          clone.removeAttribute('id');
          clone.removeAttribute('draggable');
          clone.removeAttribute('data-dragging');
          clone.removeAttribute('data-job-card-id');
          clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
          clone.classList.add('job-card-floating');
          clone.style.width = `${rect.width}px`;
          clone.style.height = `${rect.height}px`;
          clone.style.setProperty('--drag-tilt', '1.8deg');

          proxyEl.appendChild(clone);
          document.body.appendChild(proxyEl);

          let lastX = e.clientX || rect.left + grabOffsetX;
          let targetX = rect.left;
          let targetY = rect.top;
          let currentTilt = 1.8;
          let rafId: number | null = null;

          const flushPosition = () => {
            rafId = null;
            proxyEl.style.transform = `translate3d(${Math.round(targetX)}px, ${Math.round(targetY)}px, 0)`;
            clone.style.setProperty('--drag-tilt', `${currentTilt.toFixed(2)}deg`);
          };

          const handleWindowDragOver = (ev: DragEvent) => {
            if (ev.clientX === 0 && ev.clientY === 0) return;
            const dx = ev.clientX - lastX;
            lastX = ev.clientX;
            targetX = ev.clientX - grabOffsetX;
            targetY = ev.clientY - grabOffsetY;
            const velocityTilt = Math.max(-3.2, Math.min(3.2, 1.4 + dx * 0.14));
            currentTilt = currentTilt * 0.65 + velocityTilt * 0.35;
            if (rafId === null) {
              rafId = window.requestAnimationFrame(flushPosition);
            }
          };

          window.addEventListener('dragover', handleWindowDragOver, {
            capture: true,
            passive: true,
          });

          dragCleanupRef.current = () => {
            window.removeEventListener('dragover', handleWindowDragOver, { capture: true });
            if (rafId !== null) {
              window.cancelAnimationFrame(rafId);
              rafId = null;
            }
            proxyEl.remove();
          };
        }
      }

      if (statusFilterRef.current !== 'all') {
        requestAnimationFrame(() => setIsDraggingWithFilter(true));
      }
    },
    [cleanupDragVisuals]
  );

  const handleDragEndCard = useCallback(() => {
    cleanupDragVisuals();
    draggedJobIdRef.current = null;
    dragOverStatusRef.current = null;
    setDragOverStatus(null);
    setIsDraggingWithFilter(false);
  }, [cleanupDragVisuals]);

  const handleColumnDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>, colStatus: ActiveJobStatus) => {
      if (!draggedJobIdRef.current) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'move';
      }
      if (dragOverStatusRef.current !== colStatus) {
        dragOverStatusRef.current = colStatus;
        setDragOverStatus(colStatus);
      }
    },
    []
  );

  const handleColumnDragLeave = useCallback(
    (e: React.DragEvent<HTMLDivElement>, colStatus: ActiveJobStatus) => {
      if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) {
        return;
      }
      if (e.relatedTarget === null) {
        const rect = e.currentTarget.getBoundingClientRect();
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          return;
        }
      }
      if (dragOverStatusRef.current === colStatus) {
        dragOverStatusRef.current = null;
        setDragOverStatus(null);
      }
    },
    []
  );

  const handleColumnDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>, colStatus: ActiveJobStatus) => {
      e.preventDefault();
      cleanupDragVisuals();
      dragOverStatusRef.current = null;
      setDragOverStatus(null);
      setIsDraggingWithFilter(false);
      const draggedId = draggedJobIdRef.current;
      draggedJobIdRef.current = null;
      if (draggedId) {
        const job = jobsRef.current.find((j) => j.id === draggedId);
        if (job && job.status !== colStatus) {
          moveJob(job, colStatus);
          requestAnimationFrame(() => {
            const landedCard = document.querySelector<HTMLElement>(
              `[data-job-card-id="${job.id}"]`
            );
            if (landedCard) {
              landedCard.dataset.justMoved = 'true';
              window.setTimeout(() => {
                delete landedCard.dataset.justMoved;
              }, 240);
            }
            if (colStatus === 'on_progress' && !job.progressStage) {
              document
                .getElementById(`move-${job.id}`)
                ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
            }
          });
        }
      }
    },
    [cleanupDragVisuals, moveJob]
  );

  const handleCloseFilter = useCallback(() => setIsFilterOpen(false), []);
  const handleCloseForm = useCallback(() => setIsFormOpen(false), []);
  const restoreFormFocus = useCallback(() => {
    const trigger = formTriggerRef.current;
    trigger?.focus();
    if (!trigger || document.activeElement !== trigger) headingRef.current?.focus();
  }, []);
  const handleClearPeriod = useCallback(() => setPeriodFilter(null), []);
  const handleResetFiltersOnly = useCallback(() => {
    setFilters(DEFAULT_JOB_FILTERS);
    setPeriodFilter(null);
  }, []);
  const handleStatsFilterChange = useCallback((nextStatus: ActiveJobStatus | 'all') => {
    setFilters((prev) => ({
      ...prev,
      status: nextStatus,
      progressStage:
        nextStatus === 'all' || nextStatus === 'on_progress' ? prev.progressStage : 'all',
    }));
  }, []);
  const handleDateFilterChange = useCallback(
    (date: string | null) => setPeriodFilter(date ? { date } : null),
    []
  );
  const handleYearFilterChange = useCallback(
    (year: number | null) => setPeriodFilter(year === null ? null : { year }),
    []
  );
  const handleTailorFromModal = useCallback(
    (baseResumeId: string, company: string, role: string) =>
      onTailorResumeForJob(baseResumeId, company, role),
    [onTailorResumeForJob]
  );
  const handleOpenResumeFromModal = useCallback(
    (resumeId: string) => {
      setIsFormOpen(false);
      onSelectResume(resumeId);
    },
    [onSelectResume]
  );

  const currentSortLabel =
    JOB_SORT_OPTIONS.find((opt) => opt.key === sortBy)?.label ?? 'Last updated';
  const activeFilterCount =
    (filters.status !== 'all' ? 1 : 0) +
    (filters.progressStage !== 'all' ? 1 : 0) +
    (filters.employmentType !== 'all' ? 1 : 0) +
    (filters.workMode !== 'all' ? 1 : 0) +
    (filters.jobPlatform !== 'all' ? 1 : 0) +
    (filters.industry !== 'all' ? 1 : 0) +
    (filters.upcomingInterviewOnly ? 1 : 0) +
    (filters.unlinkedResumeOnly ? 1 : 0) +
    (periodFilter !== null ? 1 : 0);
  const periodLabel = dateFilter
    ? formatAppliedDate(dateFilter)
    : yearFilter !== null
      ? String(yearFilter)
      : null;
  const hasActiveFilters = Boolean(normalizedQuery) || activeFilterCount > 0;
  const hasResumes = resumes.length > 0;
  const clearAllFilters = useCallback((includeSearch = false) => {
    setFilters(DEFAULT_JOB_FILTERS);
    setPeriodFilter(null);
    if (includeSearch) setSearchQuery('');
  }, []);

  return (
    <>
      {/* Title Row */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          {showArchivedView ? (
            <>
              <div className="mb-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => switchArchivedView(false)}
                  className="-ml-2 h-8 gap-1.5 px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="size-3.5" />
                  <span>Back to job tracker</span>
                </Button>
              </div>
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="text-2xl font-bold tracking-tight text-foreground focus:outline-none"
              >
                Archived applications
                <span className="ml-2 text-lg font-normal text-muted-foreground tabular-nums" aria-live="polite">
                  {normalizedQuery
                    ? `(${visibleArchivedJobs.length} of ${archivedJobs.length})`
                    : `(${archivedJobs.length})`}
                </span>
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Archived applications stay out of the active board. Restore one anytime.
              </p>
            </>
          ) : (
            <>
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="text-2xl font-bold tracking-tight text-foreground focus:outline-none"
              >
                Job tracker
              </h1>
              <p className="mt-1 text-sm text-muted-foreground tabular-nums" aria-live="polite">
                {hasActiveFilters && activeJobs.length > 0
                  ? `${visibleActiveJobs.length} of ${activeJobs.length}`
                  : activeJobs.length}{' '}
                active {activeJobs.length === 1 ? 'application' : 'applications'}
              </p>
            </>
          )}
        </div>

        {!showArchivedView && (
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              onClick={() => switchArchivedView(true)}
              className="relative gap-2 px-4 font-medium after:absolute after:-inset-2 after:content-['']"
              title="View archived applications"
            >
              <Archive className="size-4 text-muted-foreground" />
              <span>Archived</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                ({archivedJobs.length})
              </span>
            </Button>

            {activeJobs.length > 0 && (
              <Button
                variant="default"
                onClick={() => openCreateModal('applied')}
                className="relative inline-flex gap-2 px-5 font-semibold shrink-0 after:absolute after:-inset-2 after:content-['']"
              >
                <Plus className="size-4" />
                <span>Add application</span>
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {syncNotice}

      {!showArchivedView && jobs.length > 0 && (
        <JobTrackerStats
          stats={stats}
          historyJobs={jobs}
          activeFilter={activeJobs.length > 0 ? statusFilter : 'all'}
          onFilterChange={handleStatsFilterChange}
          selectedDate={dateFilter}
          onDateFilterChange={handleDateFilterChange}
          selectedYearFilter={yearFilter}
          onYearFilterChange={handleYearFilterChange}
          onOpenArchived={() => switchArchivedView(true)}
        />
      )}

      {showArchivedView ? (
        archivedJobs.length === 0 ? (
          <Card className="mx-auto my-6 max-w-xl rounded-2xl border border-border bg-card px-6 py-14 text-center">
            <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <Archive className="size-5" />
            </div>
            <h2 className="text-base font-bold tracking-tight text-foreground">
              No archived applications
            </h2>
            <p className="mx-auto mt-1 max-w-sm text-xs sm:text-sm text-muted-foreground">
              When you archive an application from the board or list, it stays here out of your active pipeline.
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => switchArchivedView(false)}
              className="mt-5 gap-1.5"
            >
              <ArrowLeft className="size-3.5" />
              <span>Back to job tracker</span>
            </Button>
          </Card>
        ) : (
          <>
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3">
              <div className="relative w-full sm:flex-1 sm:min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground size-4" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search archived applications"
                  aria-label="Search archived applications"
                  autoComplete="off"
                  spellCheck={false}
                  className="pl-9 pr-9 h-11 text-sm w-full"
                />
                {searchQuery && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    title="Clear search"
                    className="absolute right-1 top-1/2 -translate-y-1/2 size-7 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </Button>
                )}
              </div>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="relative h-9 gap-2 text-xs font-medium text-foreground after:absolute after:-inset-2 after:content-['']"
                    title="Sort archived applications"
                    aria-label={`Sort archived applications, currently ${currentSortLabel.toLowerCase()}`}
                  >
                    <ArrowUpDown className="size-3.5 text-muted-foreground" />
                    <span>{currentSortLabel}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  {JOB_SORT_OPTIONS.map((option) => (
                    <DropdownMenuItem
                      key={option.key}
                      onClick={() => setSortBy(option.key)}
                      className="flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span>{option.label}</span>
                      {sortBy === option.key && <Check className="size-3.5 text-primary" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {visibleArchivedJobs.length === 0 ? (
              <Card className="px-6 py-16 text-center">
                <p className="text-sm font-semibold text-foreground">
                  No archived applications match “{searchQuery.trim()}”
                </p>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => setSearchQuery('')}
                  className="mt-2 text-xs"
                >
                  Clear search
                </Button>
              </Card>
            ) : (
              <Card className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3 border-b border-border text-xs font-medium text-muted-foreground">
                  <div className="col-span-5">Role & company</div>
                  <div className="col-span-3">Linked resume</div>
                  <div className="col-span-2">Dates</div>
                  <div className="col-span-2 text-right">Actions</div>
                </div>
                <div className="divide-y divide-border">
                  {visibleArchivedJobs.map((job) => {
                    const linkedResume = job.resumeId
                      ? resumeMap.get(job.resumeId) ?? null
                      : null;

                    return (
                      <div
                        key={job.id}
                        className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 px-5 py-3.5 items-center transition-colors [@media(hover:hover)]:hover:bg-muted/40"
                      >
                        <div className="col-span-1 md:col-span-5 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <h2 className="min-w-0 text-sm font-bold tracking-tight text-foreground truncate">
                              <button
                                type="button"
                                onClick={() => openEditModal(job)}
                                className="truncate text-left hover:underline hover:underline-offset-4"
                              >
                                {job.role}
                              </button>
                            </h2>
                            {job.jobPlatform && (
                              <Badge
                                variant="outline"
                                className="shrink-0 px-1.5 py-0 text-[11px] font-medium text-muted-foreground"
                              >
                                {JOB_PLATFORM_LABELS[job.jobPlatform]}
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {job.company}, {EMPLOYMENT_TYPE_LABELS[job.employmentType]}
                            {job.industry ? `, ${JOB_INDUSTRY_LABELS[job.industry]}` : ''}
                            , {WORK_MODE_LABELS[job.workMode]}
                            {job.location ? `, ${job.location}` : ''}
                          </p>
                        </div>

                        <div className="col-span-1 md:col-span-3 min-w-0">
                          {linkedResume ? (
                            <button
                              type="button"
                              onClick={() => onSelectResume(linkedResume.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/70 px-2.5 py-1 text-xs font-medium text-foreground hover:text-primary max-w-full truncate"
                            >
                              <FileText className="size-3.5 text-primary shrink-0" />
                              <span className="truncate">{linkedResume.title}</span>
                            </button>
                          ) : (
                            <span className="text-xs text-muted-foreground">No resume linked</span>
                          )}
                        </div>

                        <div className="col-span-1 md:col-span-2 text-xs text-muted-foreground tabular-nums">
                          <span className="block">
                            {job.appliedDate
                              ? formatAppliedDate(job.appliedDate)
                              : formatRelativeTime(job.updatedAt)}
                          </span>
                          {job.interviewDate && (
                            <span
                              className={cn(
                                'mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium',
                                job.interviewDate.slice(0, 10) >= todayIso
                                  ? 'text-primary'
                                  : 'text-muted-foreground'
                              )}
                              title={`Interview on ${formatAppliedDate(job.interviewDate)}`}
                            >
                              <Calendar className="size-3 shrink-0" />
                              <span>{eventLabel(job)} · {formatInterviewDate(job.interviewDate)}</span>
                            </span>
                          )}
                        </div>

                        <div className="col-span-1 md:col-span-2 flex items-center justify-end gap-1.5">
                          {job.archivedFrom ? <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => moveJob(job, job.archivedFrom!, job.progressStage)}
                            className="h-8 gap-1.5 text-xs font-medium"
                            title={`Restore to ${JOB_STATUS_LABELS[job.archivedFrom]}`}
                          >
                            <Restore className="size-3.5" />
                            <span>Restore</span>
                          </Button> : <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button size="sm" variant="secondary">Restore to…</Button></DropdownMenuTrigger>
                            <DropdownMenuContent><DropdownMenuLabel>Choose a stage</DropdownMenuLabel>
                              {JOB_STATUS_CHOICES.map(choice => <DropdownMenuItem key={choice.value} onClick={() => moveJob(job, choice.status, choice.step)}>{choice.label}</DropdownMenuItem>)}
                            </DropdownMenuContent>
                          </DropdownMenu>}
                          <Button
                            type="button"
                            variant="secondary"
                            size="icon"
                            onClick={() => setDeletingJob(job)}
                            className="relative size-8 shrink-0 text-destructive after:absolute after:-inset-1.5 after:content-[''] hover:text-destructive"
                            title="Delete archived application"
                            aria-label={`Delete ${job.role} at ${job.company}`}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </>
        )
      ) : activeJobs.length === 0 ? (
        archivedJobs.length === 0 ? (
          <JobEmptyState onCreateJob={() => openCreateModal('applied')} />
        ) : (
          <Card className="px-6 py-8 text-center">
            <h2 className="text-sm font-semibold text-foreground">All applications are archived</h2>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button type="button" variant="secondary" className="min-h-11" onClick={() => switchArchivedView(true)}>
                View archive
              </Button>
              <Button type="button" className="min-h-11" onClick={() => openCreateModal('applied')}>
                Add application
              </Button>
            </div>
          </Card>
        )
      ) : (
        <>
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3">
            <div className="relative w-full sm:flex-1 sm:min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground size-4" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by company, role, platform, or resume"
                aria-label="Search job applications"
                autoComplete="off"
                spellCheck={false}
                className="pl-9 pr-9 h-11 text-sm w-full"
              />
              {searchQuery && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  title="Clear search"
                  className="absolute right-1 top-1/2 -translate-y-1/2 size-7 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => switchArchivedView(true)}
                className="relative h-9 gap-1.5 text-xs font-medium text-foreground sm:hidden after:absolute after:-inset-2 after:content-['']"
                title="View archived applications"
              >
                <Archive className="size-3.5 text-muted-foreground" />
                <span>Archived ({archivedJobs.length})</span>
              </Button>

              {/* Unified Filters Trigger */}
              <div className="relative inline-flex shrink-0">
                <Button
                  ref={filterTriggerRef}
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsFilterOpen(true)}
                  aria-haspopup="dialog"
                  aria-expanded={isFilterOpen}
                  aria-label={
                    activeFilterCount > 0
                      ? `Filters, ${activeFilterCount} active`
                      : 'Filter applications'
                  }
                  title="Filter applications"
                  className={cn(
                    'relative h-9 text-xs transition-colors',
                    activeFilterCount > 0
                      ? 'gap-1.5 border border-primary/30 bg-accent pr-8 font-semibold text-primary hover:bg-accent/90 after:absolute after:-inset-y-2 after:left-0 after:right-7 after:content-[""]'
                      : 'gap-2 font-medium text-foreground after:absolute after:-inset-2 after:content-[""]'
                  )}
                >
                  <Filter
                    className={cn(
                      'size-3.5 shrink-0',
                      activeFilterCount > 0 ? 'text-primary' : 'text-muted-foreground'
                    )}
                    aria-hidden="true"
                  />
                  <span>Filters</span>
                  {activeFilterCount > 0 && (
                    <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground tabular-nums">
                      {activeFilterCount}
                    </span>
                  )}
                </Button>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearAllFilters(false);
                      filterTriggerRef.current?.focus();
                    }}
                    aria-label="Clear all filters"
                    title="Clear all filters"
                    className="absolute right-1.5 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-md text-primary/80 transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring after:absolute after:-inset-y-2 after:-inset-x-1 after:content-['']"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Sort Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="relative h-9 gap-2 text-xs font-medium text-foreground after:absolute after:-inset-2 after:content-['']"
                    title="Sort applications"
                    aria-label={`Sort applications, currently ${currentSortLabel.toLowerCase()}`}
                  >
                    <ArrowUpDown className="size-3.5 text-muted-foreground" />
                    <span>{currentSortLabel}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  {JOB_SORT_OPTIONS.map((option) => (
                    <DropdownMenuItem
                      key={option.key}
                      onClick={() => setSortBy(option.key)}
                      className="flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span>{option.label}</span>
                      {sortBy === option.key && <Check className="size-3.5 text-primary" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* View Toggle (Board / List) */}
              <div
                role="group"
                aria-label="Job tracker view mode"
                className="inline-flex h-9 items-center rounded-lg border border-border bg-card p-0.5 shadow-2xs"
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setViewMode('board')}
                  aria-pressed={viewMode === 'board'}
                  aria-label="Board view"
                  title="Board view"
                  className={cn(
                    'relative size-8 rounded-[12px] transition-colors after:absolute after:-inset-y-2 after:-inset-x-0.5 after:content-[""]',
                    viewMode === 'board'
                      ? 'bg-secondary text-foreground shadow-2xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <LayoutKanban className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setViewMode('list')}
                  aria-pressed={viewMode === 'list'}
                  aria-label="List view"
                  title="List view"
                  className={cn(
                    'relative size-8 rounded-[12px] transition-colors after:absolute after:-inset-y-2 after:-inset-x-0.5 after:content-[""]',
                    viewMode === 'list'
                      ? 'bg-secondary text-foreground shadow-2xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <List className="size-4" />
                </Button>
              </div>
            </div>
          </div>

          {visibleActiveJobs.length === 0 ? (
            <Card className="px-6 py-16 text-center">
              <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <Search className="size-4" />
              </div>
              <p className="text-sm font-semibold text-foreground break-words">
                No active applications match your filters
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Clear your search or reset filters to see more applications.
              </p>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => clearAllFilters(true)}
                className="mt-3 text-xs"
              >
                Reset filters
              </Button>
            </Card>
          ) : viewMode === 'board' ? (
            <div className="job-board" role="region" aria-label="Application board" tabIndex={0}>
              {boardColumns.map((colStatus) => (
                <KanbanColumn
                  key={colStatus}
                  colStatus={colStatus}
                  colJobs={jobsByStatus[colStatus]}
                  isDropTarget={dragOverStatus === colStatus}
                  todayUtcMs={todayUtcMs}
                  hasResumes={hasResumes}
                  onCreateInStage={openCreateModal}
                  onColumnDragOver={handleColumnDragOver}
                  onColumnDragLeave={handleColumnDragLeave}
                  onColumnDrop={handleColumnDrop}
                  onDragStartCard={handleDragStartCard}
                  onDragEndCard={handleDragEndCard}
                  onMoveJob={moveJob}
                  onOpenEdit={openEditModal}
                  onPreviewResume={onPreviewResume}
                  onSelectResume={onSelectResume}
                  onTailorResumeForJob={onTailorResumeForJob}
                  onArchiveJob={handleArchiveJob}
                  onDeleteJobRequest={setDeletingJob}
                />
              ))}
            </div>
          ) : (
            /* List / Table View */
            <Card className="overflow-hidden rounded-2xl border border-border bg-card">
              <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3 border-b border-border text-xs font-medium text-muted-foreground">
                <div className="col-span-4">Role & company</div>
                <div className="col-span-3">Status</div>
                <div className="col-span-3">Linked resume & match</div>
                <div className="col-span-1">Applied</div>
                <div className="col-span-1 text-right">Actions</div>
              </div>

              <div className="divide-y divide-border">
                {visibleActiveJobs.map((job) => {
                  const linkedResume = job.resumeId
                    ? resumeMap.get(job.resumeId) ?? null
                    : null;
                  const matchResult =
                    linkedResume && job.jobDescription.trim()
                      ? matchJobToResume(job.jobDescription, job.role, linkedResume)
                      : null;

                  return (
                    <div
                      key={job.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 px-5 py-3.5 items-center transition-colors [@media(hover:hover)]:hover:bg-muted/40"
                    >
                      {/* Role & Company */}
                      <div className="col-span-1 md:col-span-4 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <h2 className="min-w-0 text-sm font-bold tracking-tight text-foreground truncate">
                            <button
                              type="button"
                              onClick={() => openEditModal(job)}
                              className="truncate text-left hover:underline hover:underline-offset-4"
                            >
                              {job.role}
                            </button>
                          </h2>
                          {job.jobPlatform && (
                            <Badge
                              variant="outline"
                              className="shrink-0 px-1.5 py-0 text-[11px] font-medium text-muted-foreground"
                            >
                              {JOB_PLATFORM_LABELS[job.jobPlatform]}
                            </Badge>
                          )}
                          {job.jobUrl && (
                            <a
                              href={job.jobUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open job posting"
                              aria-label={`Open job posting for ${job.role} at ${job.company}`}
                              className="relative text-muted-foreground hover:text-primary shrink-0 after:absolute after:-inset-2 after:content-['']"
                            >
                              <ExternalLink className="size-3.5" />
                            </a>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {job.company}, {EMPLOYMENT_TYPE_LABELS[job.employmentType]}
                          {job.industry ? `, ${JOB_INDUSTRY_LABELS[job.industry]}` : ''}
                          , {WORK_MODE_LABELS[job.workMode]}
                          {job.location ? `, ${job.location}` : ''}
                        </p>
                      </div>

                      {/* Stage & Sub-stage */}
                      <div className="col-span-1 md:col-span-3 flex flex-wrap items-center gap-1.5">
                        <StageDropdown job={job} board={false} onMoveJob={moveJob} />
                        {job.interviewDate && (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums',
                              job.interviewDate.slice(0, 10) >= todayIso
                                ? 'border-primary/25 bg-accent text-primary'
                                : 'border-border bg-card text-muted-foreground'
                            )}
                            title={`Interview on ${formatAppliedDate(job.interviewDate)}`}
                          >
                            <Calendar className="size-3 shrink-0" />
                            <span>{eventLabel(job)} · {formatInterviewDate(job.interviewDate)}</span>
                          </span>
                        )}
                      </div>

                      {/* Linked Resume & Match */}
                      <div className="col-span-1 md:col-span-3 flex flex-wrap items-center gap-2 min-w-0">
                        {linkedResume ? (
                          <button
                            type="button"
                            onClick={() => onSelectResume(linkedResume.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/70 px-2.5 py-1 text-xs font-medium text-foreground hover:text-primary max-w-full truncate"
                            title={`Open ${linkedResume.title} in editor`}
                          >
                            <FileText className="size-3.5 text-primary shrink-0" />
                            <span className="truncate">{linkedResume.title}</span>
                          </button>
                        ) : hasResumes ? (
                          <button
                            type="button"
                            onClick={() => openEditModal(job, 'resume')}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                          >
                            <FileText className="size-3.5" />
                            <span>Link resume</span>
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground">No resume linked</span>
                        )}

                        {matchResult && (
                          <Badge
                            variant="outline"
                            className="gap-1 text-[11px] font-semibold tabular-nums"
                          >
                            {matchResult.score >= 70 ? (
                              <Check className="size-3 text-emerald-600" />
                            ) : (
                              <AlertCircle className="size-3 text-amber-600" />
                            )}
                            <span>Keyword match {matchResult.score}%</span>
                          </Badge>
                        )}
                      </div>

                      {/* Applied Date */}
                      <div className="col-span-1 md:col-span-1 text-xs text-muted-foreground tabular-nums">
                        {job.appliedDate
                          ? formatAppliedDate(job.appliedDate)
                          : formatRelativeTime(job.updatedAt)}
                      </div>

                      {/* Actions */}
                      <div className="col-span-1 md:col-span-1 flex items-center justify-end gap-1.5">
                        {linkedResume && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="icon"
                            onClick={() => onPreviewResume(linkedResume.id)}
                            className="relative size-8 shrink-0 text-muted-foreground after:absolute after:-inset-1.5 after:content-[''] hover:text-foreground"
                            title={`Quick preview ${linkedResume.title}`}
                            aria-label={`Quick preview ${linkedResume.title}`}
                          >
                            <Eye className="size-4" />
                          </Button>
                        )}
                        <JobActionsMenu
                          job={job}
                          hasResumes={hasResumes}
                          onOpenEdit={openEditModal}
                          onPreviewResume={onPreviewResume}
                          onSelectResume={onSelectResume}
                          onTailorResumeForJob={onTailorResumeForJob}
                          onMoveJob={moveJob}
                          onArchiveJob={handleArchiveJob}
                          onDeleteJobRequest={setDeletingJob}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </>
      )}

      {/* Mobile Primary Action */}
      {!showArchivedView && activeJobs.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 p-3 backdrop-blur-md sm:hidden">
          <Button
            variant="default"
            onClick={() => openCreateModal('applied')}
            className="w-full gap-2 font-semibold"
          >
            <Plus className="size-4" />
            <span>Add application</span>
          </Button>
        </div>
      )}

      {/* Unified Filters Modal */}
      <JobFilterDialog
        isOpen={isFilterOpen}
        onClose={handleCloseFilter}
        filters={filters}
        onChange={setFilters}
        periodLabel={periodLabel}
        onClearPeriod={handleClearPeriod}
        onResetAll={handleResetFiltersOnly}
        activeCount={activeFilterCount}
        resultCount={visibleActiveJobs.length}
      />

      {/* Add / Edit Modal */}
      <JobFormDialog
        isOpen={isFormOpen}
        onClose={handleCloseForm}
        onRestoreFocus={restoreFormFocus}
        initialJob={editingJob}
        defaultStatus={defaultFormStatus}
        focusField={focusField}
        resumes={resumes}
        onSave={onSaveJob}
        onTailorResume={handleTailorFromModal}
        onOpenResumeEditor={handleOpenResumeFromModal}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        isOpen={Boolean(deletingJob)}
        title={`Delete “${deletingJob?.role} at ${deletingJob?.company}”?`}
        description={
          isCloudUser
            ? 'This permanently removes this job application from your account. Your linked resume will not be deleted.'
            : 'This permanently removes this job application from this device. Your linked resume will not be deleted.'
        }
        confirmLabel="Delete application"
        cancelLabel="Keep application"
        isDestructive={true}
        onConfirm={() => {
          if (deletingJob) {
            onDeleteJob(deletingJob.id);
          }
          setDeletingJob(null);
        }}
        onCancel={() => setDeletingJob(null)}
      />
    </>
  );
};
