import { forwardRef, useDeferredValue, useMemo, useRef, useState } from 'react';
import type { ComponentPropsWithoutRef, FormEvent, ReactNode } from 'react';
import {
  IconCalendar as Calendar,
  IconChevronDown as ChevronDown,
  IconCopy as Copy,
  IconExternalLink as ExternalLink,
} from '@tabler/icons-react';
import {
  BOARD_JOB_STATUSES,
  EMPLOYMENT_TYPE_LABELS,
  EMPLOYMENT_TYPES,
  JOB_INDUSTRIES,
  JOB_INDUSTRY_LABELS,
  JOB_PLATFORM_LABELS,
  JOB_PLATFORMS,
  JOB_PROGRESS_STAGE_LABELS,
  JOB_PROGRESS_STAGES,
  JOB_STATUS_LABELS,
  WORK_MODE_LABELS,
  WORK_MODES,
} from '../../types/job';
import type { ActiveJobStatus, JobApplication, JobApplicationInput, JobPlatform } from '../../types/job';
import type { ResumeDocument } from '../../types/resume';
import { matchJobToResume } from '../../lib/domain/jdMatch';
import { detectJobPlatform } from '../../lib/domain/jobPlatform';
import {
  getProvinceName,
  getRegencyName,
  INDONESIA_PROVINCES,
  INDONESIA_REGENCY_BY_PROVINCE,
} from '../../data/indonesiaRegions';
import { describeWageSource, formatRupiah, formatWageEffectiveDate, resolveMinimumWage } from '../../lib/wagesService';
import { useMinimumWageDataset } from '../../hooks/useMinimumWageDataset';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input, type InputProps } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const MANUAL_LOCATION_VALUE = 'manual';
const fieldGrid = 'grid min-w-0 gap-4 sm:grid-cols-2';
const fieldControl = 'w-full min-w-0 rounded-[var(--radius)] border border-[color:var(--job-form-input-border)] bg-background px-3 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[invalid=true]:border-destructive sm:text-sm';
const inputClass = cn(fieldControl, 'h-11 py-2 [@media(hover:hover)]:hover:border-muted-foreground');
const trailingIcon = 'pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground';
const textareaClass = cn(fieldControl, 'block resize-y py-2 placeholder:text-muted-foreground');
const reducedMotion = 'motion-reduce:data-[state=open]:animate-none motion-reduce:data-[state=closed]:animate-none';
const footerLayout = 'flex-row flex-wrap justify-end gap-2 sm:space-x-0';
const staticButton = 'motion-reduce:transition-none motion-reduce:enabled:transform-none motion-reduce:enabled:hover:transform-none';

interface JobFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onRestoreFocus: () => void;
  initialJob?: JobApplication | null;
  defaultStatus?: ActiveJobStatus;
  focusField?: 'resume' | 'schedule';
  resumes: ResumeDocument[];
  onSave: (input: JobApplicationInput, existingId?: string) => void;
  onTailorResume?: (baseResumeId: string, company: string, role: string) => string | null;
  onOpenResumeEditor?: (resumeId: string) => void;
}

function getInitialValues(defaultStatus: ActiveJobStatus, job?: JobApplication | null) {
  const province = getProvinceName(job?.provinceCode) ? job?.provinceCode ?? '' : '';
  return {
    company: job?.company ?? '',
    role: job?.role ?? '',
    status: job?.status ?? defaultStatus,
    progressStage: job?.progressStage ?? '',
    appliedDate: job ? job.appliedDate ?? '' : new Date().toISOString().slice(0, 10),
    interviewDate: job?.interviewDate ?? '',
    employmentType: job?.employmentType || 'full_time',
    workMode: job?.workMode ?? 'onsite',
    industry: job?.industry ?? '',
    provinceCode: province || (job?.location ? MANUAL_LOCATION_VALUE : ''),
    regencyCode: province ? job?.regencyCode ?? '' : '',
    manualLocation: province ? '' : job?.location ?? '',
    salaryRange: job?.salaryRange ?? '',
    jobUrl: job?.jobUrl ?? '',
    jobPlatform: job?.jobPlatform ?? detectJobPlatform(job?.jobUrl ?? '') ?? '',
    resumeId: job?.resumeId ?? '',
    jobDescription: job?.jobDescription ?? '',
    notes: job?.notes ?? '',
  } satisfies Omit<JobApplicationInput, 'location' | 'progressStage' | 'industry' | 'jobPlatform'> & {
    progressStage: NonNullable<JobApplicationInput['progressStage']> | '';
    industry: NonNullable<JobApplicationInput['industry']> | '';
    jobPlatform: JobPlatform | '';
    manualLocation: string;
  };
}

type FormValues = ReturnType<typeof getInitialValues>;
type RequiredField = 'company' | 'role';
type RequiredErrors = Partial<Record<RequiredField, string>>;

const JobSelect = forwardRef<HTMLSelectElement, ComponentPropsWithoutRef<'select'>>(function JobSelect({ className, ...props }, ref) {
  return (
    <div className="relative min-w-0">
      <select
        {...props}
        ref={ref}
        className={cn(inputClass, 'peer cursor-pointer appearance-none pe-11 disabled:cursor-not-allowed disabled:opacity-60 forced-colors:appearance-auto forced-colors:pe-3', className)}
      />
      <ChevronDown className={cn(trailingIcon, 'peer-disabled:opacity-60 forced-colors:hidden')} aria-hidden="true" />
    </div>
  );
});

const JobDateInput = forwardRef<HTMLInputElement, Omit<InputProps, 'type'>>(function JobDateInput({ className, ...props }, ref) {
  return (
    <div className="relative min-w-0">
      <Input {...props} ref={ref} type="date" className={cn(inputClass, 'job-form-date-input', className)} />
      <Calendar className={cn(trailingIcon, 'job-form-date-icon')} aria-hidden="true" />
    </div>
  );
});

function Field({ id, label, hint, error, children }: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 content-start gap-2">
      <label htmlFor={id} className="text-sm font-semibold text-foreground">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="break-words text-xs leading-relaxed text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}

export function JobFormDialog({ isOpen, ...props }: JobFormDialogProps) {
  return isOpen ? <JobForm {...props} /> : null;
}

function JobForm({
  onClose,
  onRestoreFocus,
  initialJob,
  defaultStatus = 'applied',
  focusField,
  resumes,
  onSave,
  onTailorResume,
  onOpenResumeEditor,
}: Omit<JobFormDialogProps, 'isOpen'>) {
  const [initialValues] = useState(() => getInitialValues(defaultStatus, initialJob));
  const [values, setValues] = useState<FormValues>(initialValues);
  const [detailsOpen, setDetailsOpen] = useState(Boolean(initialJob) || focusField === 'resume');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [platformTouched, setPlatformTouched] = useState(Boolean(initialJob?.jobPlatform));
  const [tailorNotice, setTailorNotice] = useState('');
  const [errors, setErrors] = useState<RequiredErrors>({});
  const companyRef = useRef<HTMLInputElement>(null);
  const roleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const resumeRef = useRef<HTMLSelectElement>(null);
  const lastFormFocus = useRef<HTMLElement | null>(null);
  const discardConfirmed = useRef(false);
  const openingResume = useRef(false);

  const isDirty = (Object.keys(initialValues) as (keyof FormValues)[])
    .some((field) => initialValues[field] !== values[field]);
  const inProgress = values.status === 'on_progress';
  const linkedResume = resumes.find((resume) => resume.id === values.resumeId);
  const deferredDescription = useDeferredValue(values.jobDescription);
  const deferredRole = useDeferredValue(values.role);
  const jdMatch = useMemo(() => {
    if (!detailsOpen || !linkedResume || !deferredDescription.trim()) return null;
    return matchJobToResume(deferredDescription, deferredRole, linkedResume);
  }, [detailsOpen, linkedResume, deferredDescription, deferredRole]);

  const manualLocation = values.provinceCode === MANUAL_LOCATION_VALUE;
  const structuredLocation = Boolean(values.provinceCode) && !manualLocation;
  const regencies = structuredLocation ? INDONESIA_REGENCY_BY_PROVINCE[values.provinceCode] ?? [] : [];
  const location = structuredLocation
    ? [getRegencyName(values.regencyCode), getProvinceName(values.provinceCode)].filter(Boolean).join(', ')
    : values.manualLocation.trim();
  const wageDataset = useMinimumWageDataset(detailsOpen && structuredLocation);
  const minimumWage = structuredLocation
    ? resolveMinimumWage(wageDataset, values.provinceCode, values.regencyCode)
    : null;

  function updateField<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  function updateRequired(field: RequiredField, value: string) {
    updateField(field, value);
    if (errors[field]) setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  function requestClose() {
    if (!isDirty) {
      onClose();
      return;
    }
    setConfirmDiscard(true);
  }

  function saveApplication() {
    const nextErrors: RequiredErrors = {};
    if (!values.company.trim()) nextErrors.company = 'Enter the company name.';
    if (!values.role.trim()) nextErrors.role = 'Enter the role title.';
    setErrors(nextErrors);
    if (nextErrors.company || nextErrors.role) {
      const firstInvalid = nextErrors.company ? companyRef : roleRef;
      requestAnimationFrame(() => firstInvalid.current?.focus());
      return false;
    }

    onSave({
      company: values.company.trim(),
      role: values.role.trim(),
      status: values.status,
      progressStage: inProgress ? values.progressStage || undefined : undefined,
      appliedDate: values.appliedDate || undefined,
      interviewDate: values.interviewDate || undefined,
      employmentType: values.employmentType,
      workMode: values.workMode,
      industry: values.industry || undefined,
      location,
      provinceCode: structuredLocation ? values.provinceCode : undefined,
      regencyCode: structuredLocation ? values.regencyCode || undefined : undefined,
      salaryRange: values.salaryRange.trim(),
      jobUrl: values.jobUrl.trim(),
      jobPlatform: values.jobPlatform || undefined,
      resumeId: values.resumeId || undefined,
      jobDescription: values.jobDescription,
      notes: values.notes,
    }, initialJob?.id);
    return true;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveApplication()) onClose();
  }

  function duplicateResume() {
    if (!linkedResume) return;
    const newId = onTailorResume?.(linkedResume.id, values.company.trim(), values.role.trim());
    if (newId) {
      updateField('resumeId', newId);
      setTailorNotice('Resume copy created. Save the application to link it.');
    } else {
      setTailorNotice('Unable to copy this resume. Try again.');
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) requestClose(); }}>
      <DialogContent
        onFocusCapture={(event) => {
          if (event.target instanceof HTMLElement && event.currentTarget.contains(event.target)) {
            lastFormFocus.current = event.target;
          }
        }}
        onPointerDownOutside={(event) => {
          if (!isDirty) return;
          event.preventDefault();
          event.detail.originalEvent.preventDefault();
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const target = focusField === 'resume' ? resumeRef.current : focusField === 'schedule' ? dateRef.current : null;
          (target ?? companyRef.current)?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!openingResume.current) onRestoreFocus();
        }}
        className={cn(
          'flex max-h-[calc(100dvh-2rem)] w-[calc(100%-1rem)] max-w-2xl flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:rounded-2xl',
          '[--job-form-input-border:color-mix(in_srgb,var(--muted-foreground)_80%,var(--background))]',
          '[&>button:last-child]:right-2 [&>button:last-child]:top-2 [&>button:last-child]:grid [&>button:last-child]:size-11 [&>button:last-child]:place-items-center [&>button:last-child]:rounded-[var(--radius)] [&>button:last-child]:before:inset-0 motion-reduce:[&>button:last-child]:transition-none',
          reducedMotion,
        )}
      >
        <DialogHeader className="shrink-0 gap-2 space-y-0 px-4 pb-4 pt-5 pe-14 text-start sm:px-6 sm:pe-16">
          <DialogTitle className="text-xl font-bold leading-tight">
            {initialJob ? 'Edit application' : 'Add job application'}
          </DialogTitle>
          <DialogDescription className="leading-relaxed">Only company and role title are required.</DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit} className="flex min-h-0 min-w-0 flex-col">
          <div className="min-h-0 space-y-6 overflow-y-auto overscroll-contain px-4 pb-5 pt-1 sm:px-6">
            <div className={fieldGrid}>
              <Field id="job-company" label="Company" error={errors.company}>
                <Input
                  ref={companyRef}
                  id="job-company"
                  name="company"
                  required
                  value={values.company}
                  onChange={(event) => updateRequired('company', event.target.value)}
                  aria-invalid={Boolean(errors.company)}
                  aria-describedby={errors.company ? 'job-company-error' : undefined}
                  placeholder="e.g. Tokopedia"
                  className={inputClass}
                />
              </Field>
              <Field id="job-role" label="Role title" error={errors.role}>
                <Input
                  ref={roleRef}
                  id="job-role"
                  name="role"
                  required
                  value={values.role}
                  onChange={(event) => updateRequired('role', event.target.value)}
                  aria-invalid={Boolean(errors.role)}
                  aria-describedby={errors.role ? 'job-role-error' : undefined}
                  placeholder="e.g. Frontend engineer"
                  className={inputClass}
                />
              </Field>
              <Field id="job-status" label="Status">
                <JobSelect
                  id="job-status"
                  name="status"
                  value={values.status}
                  onChange={(event) => updateField('status', event.target.value as FormValues['status'])}
                >
                  {BOARD_JOB_STATUSES.map((status) => <option key={status} value={status}>{JOB_STATUS_LABELS[status]}</option>)}
                  {initialJob?.status === 'archived' && <option value="archived">Archived</option>}
                </JobSelect>
              </Field>
              <Field id="job-applied-date" label="Applied date">
                <JobDateInput
                  id="job-applied-date"
                  name="appliedDate"
                  value={values.appliedDate}
                  onChange={(event) => updateField('appliedDate', event.target.value)}
                />
              </Field>
              {inProgress && (
                <>
                  <Field id="job-selection-step" label="Selection step (optional)">
                    <JobSelect
                      id="job-selection-step"
                      name="progressStage"
                      value={values.progressStage}
                      onChange={(event) => updateField('progressStage', event.target.value as FormValues['progressStage'])}
                    >
                      <option value="">No step selected</option>
                      {JOB_PROGRESS_STAGES.map((step) => <option key={step} value={step}>{JOB_PROGRESS_STAGE_LABELS[step]}</option>)}
                    </JobSelect>
                  </Field>
                  <Field id="job-interview-date" label="Interview or test date (optional)">
                    <JobDateInput
                      ref={dateRef}
                      id="job-interview-date"
                      name="interviewDate"
                      value={values.interviewDate}
                      onChange={(event) => updateField('interviewDate', event.target.value)}
                    />
                  </Field>
                </>
              )}
              {!inProgress && values.status !== 'applied' && initialJob?.interviewDate && (
                <div className="space-y-2 sm:col-span-2">
                  <p className="text-sm font-semibold">Schedule history</p>
                  <p className="text-sm text-muted-foreground">
                    {initialJob.progressStage ? JOB_PROGRESS_STAGE_LABELS[initialJob.progressStage] : 'Interview or test'} ·{' '}
                    <time dateTime={initialJob.interviewDate}>{initialJob.interviewDate}</time>
                  </p>
                </div>
              )}
            </div>

            <div>
              <Button
                variant="outline"
                aria-controls="job-details"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((open) => !open)}
                className={cn('w-full justify-start ps-3 pe-11', staticButton)}
              >
                Optional details
                <ChevronDown className={cn(trailingIcon, 'end-[calc(0.875rem-1px)]', detailsOpen && 'rotate-180')} aria-hidden="true" />
              </Button>

              <div id="job-details" hidden={!detailsOpen} className="space-y-6 pt-6">
                <fieldset className="min-w-0">
                  <legend className="mb-4 text-base font-semibold">Job details</legend>
                  <div className={fieldGrid}>
                    <Field id="job-url" label="Job posting link">
                      <Input
                        id="job-url"
                        name="jobUrl"
                        type="url"
                        value={values.jobUrl}
                        onChange={(event) => {
                          const url = event.target.value;
                          setValues((previous) => ({
                            ...previous,
                            jobUrl: url,
                            jobPlatform: platformTouched ? previous.jobPlatform : detectJobPlatform(url) ?? '',
                          }));
                        }}
                        placeholder="https://…"
                        className={inputClass}
                      />
                    </Field>
                    <Field id="job-platform" label="Job posting platform">
                      <JobSelect
                        id="job-platform"
                        name="jobPlatform"
                        value={values.jobPlatform}
                        aria-describedby={!platformTouched && values.jobPlatform ? 'job-platform-detected' : undefined}
                        onChange={(event) => {
                          const platform = event.target.value as FormValues['jobPlatform'];
                          setPlatformTouched(Boolean(platform));
                          updateField('jobPlatform', platform);
                        }}
                      >
                        <option value="">Not set</option>
                        {JOB_PLATFORMS.map((platform) => <option key={platform} value={platform}>{JOB_PLATFORM_LABELS[platform]}</option>)}
                      </JobSelect>
                      <p id="job-platform-detected" role="status" className={cn('text-xs text-muted-foreground', (platformTouched || !values.jobPlatform) && 'sr-only')}>
                        {!platformTouched && values.jobPlatform ? 'Detected from the link' : ''}
                      </p>
                    </Field>
                    <Field id="job-employment-type" label="Employment type">
                      <JobSelect
                        id="job-employment-type"
                        name="employmentType"
                        value={values.employmentType}
                        onChange={(event) => updateField('employmentType', event.target.value as FormValues['employmentType'])}
                      >
                        {EMPLOYMENT_TYPES.map((type) => <option key={type} value={type}>{EMPLOYMENT_TYPE_LABELS[type]}</option>)}
                      </JobSelect>
                    </Field>
                    <Field id="job-work-mode" label="Work mode">
                      <JobSelect
                        id="job-work-mode"
                        name="workMode"
                        value={values.workMode}
                        onChange={(event) => updateField('workMode', event.target.value as FormValues['workMode'])}
                      >
                        {WORK_MODES.map((mode) => <option key={mode} value={mode}>{WORK_MODE_LABELS[mode]}</option>)}
                      </JobSelect>
                    </Field>
                    <Field id="job-industry" label="Industry">
                      <JobSelect
                        id="job-industry"
                        name="industry"
                        value={values.industry}
                        onChange={(event) => updateField('industry', event.target.value as FormValues['industry'])}
                      >
                        <option value="">Select industry</option>
                        {JOB_INDUSTRIES.map((industry) => <option key={industry} value={industry}>{JOB_INDUSTRY_LABELS[industry]}</option>)}
                      </JobSelect>
                    </Field>
                    <Field id="job-salary" label="Salary range">
                      <Input
                        id="job-salary"
                        name="salaryRange"
                        value={values.salaryRange}
                        onChange={(event) => updateField('salaryRange', event.target.value)}
                        placeholder="e.g. IDR 15M–22M / month"
                        className={inputClass}
                      />
                    </Field>
                    <Field id="job-province" label="Province">
                      <JobSelect
                        id="job-province"
                        name="provinceCode"
                        value={values.provinceCode}
                        onChange={(event) => {
                          const provinceCode = event.target.value;
                          setValues((previous) => ({
                            ...previous,
                            provinceCode,
                            regencyCode: '',
                            manualLocation: provinceCode === MANUAL_LOCATION_VALUE ? location : previous.manualLocation,
                          }));
                        }}
                      >
                        <option value="">Select province</option>
                        {INDONESIA_PROVINCES.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
                        <option value={MANUAL_LOCATION_VALUE}>Outside Indonesia / other</option>
                      </JobSelect>
                    </Field>
                    {manualLocation ? (
                      <Field id="job-location" label="Location detail">
                        <Input
                          id="job-location"
                          name="location"
                          value={values.manualLocation}
                          onChange={(event) => updateField('manualLocation', event.target.value)}
                          placeholder="e.g. Singapore or Remote (APAC)"
                          className={inputClass}
                        />
                      </Field>
                    ) : (
                      <Field id="job-regency" label="City / Regency">
                        <JobSelect
                          id="job-regency"
                          name="regencyCode"
                          value={values.regencyCode}
                          onChange={(event) => updateField('regencyCode', event.target.value)}
                          disabled={!structuredLocation}
                        >
                          <option value="">{structuredLocation ? 'All cities & regencies' : 'Select a province first'}</option>
                          {regencies.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
                        </JobSelect>
                      </Field>
                    )}
                    <div role="status" className={cn('sm:col-span-2', !minimumWage && 'sr-only')}>
                      {minimumWage && (
                        <div className="space-y-2 rounded-[var(--radius)] bg-muted/50 p-3 text-sm">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
                            <p className="min-w-0 break-words font-medium">{minimumWage.kind} {minimumWage.year} · {minimumWage.scopeLabel}</p>
                            <p className="font-semibold tabular-nums">{formatRupiah(minimumWage.amountIdr)} <span className="text-xs font-normal text-muted-foreground">/ month</span></p>
                          </div>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            {describeWageSource(minimumWage.source)}
                            {minimumWage.source?.effectiveDate && ` · effective ${formatWageEffectiveDate(minimumWage.source.effectiveDate)}`}
                          </p>
                          {minimumWage.note && <p className="text-xs leading-relaxed text-muted-foreground">{minimumWage.note}</p>}
                          {minimumWage.source?.url && (
                            <a href={minimumWage.source.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 rounded text-xs font-semibold text-primary underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                              View wage source <ExternalLink className="size-3.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </fieldset>

                <fieldset className="min-w-0">
                  <legend className="mb-4 text-base font-semibold">Resume and job description</legend>
                  <div className="space-y-4">
                    <Field id="job-resume" label="Linked resume version" hint={resumes.length === 0 ? 'Create a resume in the Resumes workspace to link it here.' : undefined}>
                      <JobSelect
                        ref={resumeRef}
                        id="job-resume"
                        name="resumeId"
                        value={values.resumeId}
                        aria-describedby={resumes.length === 0 ? 'job-resume-hint' : undefined}
                        onChange={(event) => {
                          updateField('resumeId', event.target.value);
                          setTailorNotice('');
                        }}
                      >
                        <option value="">No resume linked</option>
                        {values.resumeId && !linkedResume && <option value={values.resumeId}>Linked resume unavailable</option>}
                        {resumes.map((resume) => <option key={resume.id} value={resume.id}>{resume.title} ({resume.content.header.fullName || 'Unnamed'})</option>)}
                      </JobSelect>
                    </Field>
                    {linkedResume && (onTailorResume || onOpenResumeEditor) && (
                      <div className="flex flex-wrap gap-2">
                        {onTailorResume && (
                          <Button variant="outline" onClick={duplicateResume} className={staticButton}>
                            <Copy className="size-4" aria-hidden="true" /> Duplicate & tailor copy
                          </Button>
                        )}
                        {onOpenResumeEditor && (
                          <Button
                            variant="ghost"
                            onClick={() => {
                              if (!saveApplication()) return;
                              openingResume.current = true;
                              onOpenResumeEditor(linkedResume.id);
                            }}
                            className={staticButton}
                          >
                            Save & edit resume <ExternalLink className="size-4" aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    )}
                    <p role="status" className={cn('text-sm text-muted-foreground', !tailorNotice && 'sr-only')}>{tailorNotice}</p>
                    <Field id="job-description" label="Job description" hint="Compare keywords with the linked resume.">
                      <textarea
                        id="job-description"
                        name="jobDescription"
                        rows={4}
                        value={values.jobDescription}
                        aria-describedby="job-description-hint"
                        onChange={(event) => updateField('jobDescription', event.target.value)}
                        placeholder="Paste the responsibilities and qualifications…"
                        className={textareaClass}
                      />
                    </Field>
                    {jdMatch && (
                      <div className="space-y-3 rounded-[var(--radius)] bg-muted/50 p-3 text-sm">
                        <p className="break-words font-semibold tabular-nums">{jdMatch.score}% keyword match</p>
                        <p className="break-words text-xs text-muted-foreground">{jdMatch.matchedCount} of {jdMatch.totalKeywords} key terms in {linkedResume?.title}</p>
                        {([['Missing from linked resume', jdMatch.missingKeywords], ['Matched in linked resume', jdMatch.matchedKeywords]] as const).map(([label, keywords]) => keywords.length > 0 && (
                          <div key={label} className="space-y-2">
                            <p className="text-xs font-medium">{label}</p>
                            <div className="flex flex-wrap gap-2">
                              {keywords.map((keyword) => <Badge key={keyword} variant="outline" className="max-w-full break-all text-xs">{keyword}</Badge>)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </fieldset>

                <Field id="job-notes" label="Notes & interview log">
                  <textarea
                    id="job-notes"
                    name="notes"
                    rows={3}
                    value={values.notes}
                    onChange={(event) => updateField('notes', event.target.value)}
                    placeholder="e.g. Recruiter name, interview notes or next steps"
                    className={textareaClass}
                  />
                </Field>
              </div>
            </div>
          </div>

          <DialogFooter className={cn('shrink-0 border-t border-border px-4 py-3 sm:px-6', footerLayout)}>
            <Button variant="secondary" onClick={requestClose} className={cn('max-w-full whitespace-normal px-4', staticButton)}>Cancel</Button>
            <Button type="submit" className={cn('max-w-full whitespace-normal bg-primary bg-none px-4 [@media(hover:hover)]:hover:bg-[color:color-mix(in_srgb,var(--primary)_92%,black)]', staticButton)}>
              {initialJob ? 'Save changes' : 'Add application'}
            </Button>
          </DialogFooter>
        </form>

        <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
          <AlertDialogContent
            className={cn('w-[calc(100%-2rem)] rounded-2xl p-4 sm:rounded-2xl sm:p-6', reducedMotion)}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (!discardConfirmed.current) (lastFormFocus.current ?? companyRef.current)?.focus();
            }}
          >
            <AlertDialogHeader className="text-start">
              <AlertDialogTitle>{initialJob ? 'Discard changes?' : 'Discard this application?'}</AlertDialogTitle>
              <AlertDialogDescription>The details you entered will be lost.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className={footerLayout}>
              <AlertDialogCancel className={cn('mt-0 px-4', staticButton)}>Keep editing</AlertDialogCancel>
              <AlertDialogAction
                className={cn(buttonVariants({ variant: 'destructive' }), 'whitespace-normal bg-destructive bg-none px-4 [@media(hover:hover)]:hover:bg-[color:color-mix(in_srgb,var(--destructive)_92%,black)]', staticButton)}
                onClick={() => {
                  discardConfirmed.current = true;
                  onClose();
                }}
              >
                {initialJob ? 'Discard changes' : 'Discard application'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
