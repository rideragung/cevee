import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { JobOutbox } from './lib/jobOutbox';
import { Button } from './components/ui/button';
import { initialResumes } from './data/initialData';
import {
  ResumeDocument,
  HeaderData,
  SectionType,
  ResumeLanguage,
  ResumeLayoutId,
  ResumeSectionPresetKey,
  SectionData,
  ResumeSection,
  CustomSectionItem,
} from './types/resume';
import {
  DEFAULT_RESUME_LANGUAGE,
  buildDefaultHeader,
  buildDefaultSections,
  normalizeResumeLanguage,
  switchResumeLanguage,
} from './utils/resumeLocale';
import { Navbar } from './components/Navbar';
import { ResumeHeader } from './components/ResumeHeader';
import { SummarySection } from './components/sections/SummarySection';
import { SkillsSection } from './components/sections/SkillsSection';
import { ExperienceSection } from './components/sections/ExperienceSection';
import { ProjectsSection } from './components/sections/ProjectsSection';
import { EducationSection } from './components/sections/EducationSection';
import { CustomSection } from './components/sections/CustomSection';
import { AddSectionBar } from './components/AddSectionBar';
import { PreviewModal } from './components/PreviewModal';
import { PaginatedResumeView } from './components/PaginatedResumeView';
import { ResumeDashboard, type DashboardWorkspaceTab } from './components/ResumeDashboard';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ConflictDialog } from './components/ConflictDialog';
import { LayoutSelectModal } from './components/LayoutSelectModal';
import { LayoutSidebar } from './components/LayoutSidebar';
import { AuthPage } from './components/AuthPage';
import { getSupabase } from './lib/supabase';
import {
  fetchUserResumes,
  saveUserResume,
  saveUserResumes,
  deleteUserResume,
} from './lib/resumeService';
import {
  fetchUserJobs,
  saveUserJob,
  deleteUserJob,
} from './lib/jobService';
import { createJobApplication } from './lib/domain/jobRow';
import {
  JobApplication,
  JobApplicationInput,
  JobProgressStage,
  JobStatus,
  normalizeEmploymentType,
  normalizeJobIndustry,
  normalizeJobPlatform,
  normalizeJobStatus,
  normalizeProgressStage,
  normalizeWorkMode,
} from './types/job';
import { DEFAULT_LAYOUT_ID, normalizeLayoutId } from './layouts/registry';
import { Dialog, DialogContent } from './components/ui/dialog';
import { Toaster } from './components/ui/toaster';
import { User } from '@supabase/supabase-js';
import { IconAlertTriangle as AlertTriangle, IconLoader2 as Loader2 } from '@tabler/icons-react';

const LOCAL_STORAGE_KEY = 'cevee_resumes_v3';
const ACTIVE_RESUME_KEY = 'cevee_active_resume_id_v3';
const GUEST_DATA_FLAG_KEY = 'cevee_has_guest_data_v3';
const IS_GUEST_KEY = 'cevee_is_guest_v3';
const PENDING_DRAFT_KEY = 'cevee_pending_drafts_v1';
const JOBS_STORAGE_KEY = 'cevee_job_applications_v1';
const DASHBOARD_WORKSPACE_KEY = 'cevee.dashboard.workspace';

const readInitialDashboardWorkspace = (): DashboardWorkspaceTab => {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('workspace')) {
      return url.searchParams.get('workspace') === 'jobs' ? 'jobs' : 'resumes';
    }
    const stored = window.localStorage.getItem(DASHBOARD_WORKSPACE_KEY);
    if (stored === 'jobs' || stored === 'resumes') return stored;
  } catch {
    // Fall through to the default workspace.
  }
  return 'resumes';
};

const clearAuthParams = () => {
  try {
    const url = new URL(window.location.href);
    ['code', 'state', 'error', 'error_description', 'error_code'].forEach((key) => {
      url.searchParams.delete(key);
    });
    url.hash = '';
    window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
  } catch {
    window.history.replaceState({}, document.title, window.location.pathname);
  }
};

interface PendingDraftEntry {
  resume: ResumeDocument;
  savedAt: string;
}

interface PendingDraftFile {
  userId: string;
  drafts: Record<string, PendingDraftEntry>;
}

const readPendingDraftFile = (): PendingDraftFile | null => {
  const raw = localStorage.getItem(PENDING_DRAFT_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PendingDraftFile;
    if (!parsed || typeof parsed !== 'object' || !parsed.drafts) return null;
    return parsed;
  } catch {
    return null;
  }
};

const writePendingDraftFile = (file: PendingDraftFile) => {
  if (Object.keys(file.drafts).length === 0) {
    localStorage.removeItem(PENDING_DRAFT_KEY);
    return;
  }
  localStorage.setItem(PENDING_DRAFT_KEY, JSON.stringify(file));
};

const isResumeModified = (resume: ResumeDocument): boolean => {
  if (resume.id !== 'resume-sample-1') return true;
  if (resume.title !== 'Standard ATS Resume') return true;
  if (resume.content?.language && resume.content.language !== 'en') return true;
  const header = resume.content?.header;
  if (header) {
    if (header.fullName && header.fullName !== 'Your Name') return true;
    if (header.headline && header.headline.trim() !== '') return true;
    if (header.email && header.email !== 'email@address.com') return true;
    if (header.phone && header.phone !== '+65 1234 5678') return true;
    if (header.roles && header.roles.length > 0) return true;
  }
  const sections = resume.content?.sections || [];
  for (const s of sections) {
    if (s.type === 'summary' && (s.data as { html?: string })?.html?.trim()) return true;
    if (s.type === 'experience' && (s.data as { items?: unknown[] })?.items?.length) return true;
    if (s.type === 'education' && (s.data as { items?: unknown[] })?.items?.length) return true;
    if (s.type === 'projects' && (s.data as { items?: unknown[] })?.items?.length) return true;
    if (s.type === 'skills' && (s.data as { categories?: unknown[] })?.categories?.length)
      return true;
    if (s.type === 'custom_text' && (s.data as { html?: string })?.html?.trim()) return true;
    if (s.type === 'custom_list' && (s.data as { items?: unknown[] })?.items?.length) return true;
  }
  return false;
};

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [isGuest, setIsGuest] = useState(() => {
    return localStorage.getItem(IS_GUEST_KEY) === 'true';
  });
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const fetchedUserIdRef = useRef<string | null>(null);
  const pendingPrintIdRef = useRef<string | null>(null);
  const draftRecoveredForUserRef = useRef<string | null>(null);

  const [resumes, setResumes] = useState<ResumeDocument[]>(() => {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as ResumeDocument[];
        return parsed.map((r) => ({ ...r, layoutId: normalizeLayoutId(r.layoutId) }));
      } catch (e) {
        console.error('Failed to parse saved resumes', e);
      }
    }
    return initialResumes;
  });

  const resumesRef = useRef(resumes);
  resumesRef.current = resumes;

  const [activeResumeId, setActiveResumeId] = useState<string>(() => {
    const savedId = localStorage.getItem(ACTIVE_RESUME_KEY);
    if (savedId && resumes.some((r) => r.id === savedId)) {
      return savedId;
    }
    return resumes[0]?.id || '';
  });

  // Default view is 'dashboard' so user always lands on the resume list first!
  const [currentView, setCurrentView] = useState<'dashboard' | 'editor'>('dashboard');
  const [dashboardTab, setDashboardTab] = useState<DashboardWorkspaceTab>(readInitialDashboardWorkspace);
  const [jobs, setJobs] = useState<JobApplication[]>(() => {
    if (!isGuest && !localStorage.getItem('cevee.jobs.guest-import')) return [];
    const saved = localStorage.getItem(JOBS_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as JobApplication[];
        return Array.isArray(parsed)
          ? parsed.map((j) => {
              const status = normalizeJobStatus(j.status);
              return {
                ...j,
                status,
                progressStage: normalizeProgressStage(j.progressStage),
                employmentType: normalizeEmploymentType(j.employmentType),
                workMode: normalizeWorkMode(j.workMode),
                jobPlatform: normalizeJobPlatform(j.jobPlatform),
                industry: normalizeJobIndustry(j.industry),
              };
            })
          : [];
      } catch (e) {
        console.error('Failed to parse saved job applications', e);
      }
    }
    return [];
  });
  const jobsRef = useRef(jobs);
  jobsRef.current = jobs;
  const [, refreshOutbox] = useState(0);
  const jobOwner = user?.id;
  const outbox = useMemo(() => jobOwner ? new JobOutbox(jobOwner, localStorage, saveUserJob,
    () => refreshOutbox(n => n + 1), saved => setJobs(prev => prev.map(j => j.id === saved.id ? saved : j))) : null, [jobOwner]);
  useEffect(() => {
    if (!outbox) return;
    outbox.active = true;
    const retry = () => outbox.retry();
    window.addEventListener('online', retry);
    return () => { outbox.active = false; window.removeEventListener('online', retry); };
  }, [outbox]);
  const [deleteJobError, setDeleteJobError] = useState('');
  const [jobsLoadError, setJobsLoadError] = useState(false);

  const handleDashboardTabChange = (tab: DashboardWorkspaceTab) => {
    if (tab === dashboardTab) return;
    setDashboardTab(tab);
    try {
      const url = new URL(window.location.href);
      if (tab === 'jobs') url.searchParams.set('workspace', 'jobs');
      else url.searchParams.delete('workspace');
      window.history.pushState(
        { workspace: tab },
        '',
        `${url.pathname}${url.search}${url.hash}`,
      );
    } catch {
      // History can be unavailable in restricted contexts; the tab state still updates.
    }
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(DASHBOARD_WORKSPACE_KEY, dashboardTab);
    } catch {
      // Storage can be unavailable; the URL remains the source of truth.
    }
  }, [dashboardTab]);

  useEffect(() => {
    if (currentView !== 'dashboard') return;
    try {
      const url = new URL(window.location.href);
      const target = dashboardTab === 'jobs' ? 'jobs' : null;
      const current = url.searchParams.get('workspace');
      if (current === target) return;
      if (target) url.searchParams.set('workspace', target);
      else url.searchParams.delete('workspace');
      window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Addressability is best-effort; the state remains usable without URL access.
    }
  }, [currentView, dashboardTab]);

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      setDashboardTab(params.get('workspace') === 'jobs' ? 'jobs' : 'resumes');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [layoutModal, setLayoutModal] = useState<{ isOpen: boolean; mode: 'create' | 'switch' }>({
    isOpen: false,
    mode: 'create',
  });
  const [deletingSectionId, setDeletingSectionId] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [resumesLoadedForUser, setResumesLoadedForUser] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{
    local: ResumeDocument;
    latest: ResumeDocument;
  } | null>(null);
  const lastSavedAtRef = useRef<Record<string, string>>({});

  const markResumesSaved = (list: ResumeDocument[]) => {
    for (const resume of list) {
      lastSavedAtRef.current[resume.id] = resume.updatedAt;
    }
  };

  const persistPendingDraft = (userId: string, resume: ResumeDocument) => {
    const existing = readPendingDraftFile();
    const file: PendingDraftFile =
      existing && existing.userId === userId ? existing : { userId, drafts: {} };
    file.drafts[resume.id] = { resume, savedAt: new Date().toISOString() };
    try {
      writePendingDraftFile(file);
    } catch {
      // Storage can be full; the Supabase write remains the source of truth.
    }
  };

  const clearPendingDraft = (resumeId: string) => {
    const file = readPendingDraftFile();
    if (!file) return;
    if (!file.drafts[resumeId]) return;
    delete file.drafts[resumeId];
    try {
      writePendingDraftFile(file);
    } catch {
      // Ignore storage failures; the next successful save retries the cleanup.
    }
  };

  // Supabase Auth listener
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setIsAuthChecking(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser((prev) => {
        const next = session?.user ?? null;
        if (prev?.id === next?.id) return prev;
        return next;
      });
      setIsAuthChecking(false);
      if (
        session &&
        (window.location.search.includes('code=') || window.location.hash.includes('access_token'))
      ) {
        clearAuthParams();
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setUser((prev) => {
        const next = session?.user ?? null;
        if (prev?.id === next?.id) return prev;
        return next;
      });
      setIsAuthChecking(false);
      if (event === 'SIGNED_IN' && session) {
        if (
          window.location.search.includes('code=') ||
          window.location.hash.includes('access_token')
        ) {
          clearAuthParams();
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    // Best-effort flush before clearing the local session. The pending draft
    // file is always removed so a signed-out browser does not keep PII.
    const currentResume =
      resumesRef.current.find((resume) => resume.id === activeResumeId) ?? resumesRef.current[0];
    if (user && currentResume && lastSavedAtRef.current[currentResume.id] !== currentResume.updatedAt) {
      await saveUserResume(currentResume, currentResume.version ?? 1);
    }

    const supabase = getSupabase();
    if (supabase) {
      await supabase.auth.signOut();
    }
    fetchedUserIdRef.current = null;
    setResumesLoadedForUser(null);
    setUser(null);
    setIsGuest(false);
    setResumes([]);
    setJobs([]);
    setJobsLoadError(false);
    setDeleteJobError('');
    setActiveResumeId('');
    setCurrentView('dashboard');
    setDashboardTab('resumes');
    lastSavedAtRef.current = {};
    setConflict(null);
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    localStorage.removeItem(ACTIVE_RESUME_KEY);
    localStorage.removeItem(GUEST_DATA_FLAG_KEY);
    localStorage.removeItem(IS_GUEST_KEY);
    localStorage.removeItem(PENDING_DRAFT_KEY);
    localStorage.removeItem(JOBS_STORAGE_KEY);
    localStorage.removeItem('cevee.jobs.guest-import');
    localStorage.removeItem(DASHBOARD_WORKSPACE_KEY);
  };

  const handleContinueAsGuest = () => {
    setIsGuest(true);
    localStorage.setItem(IS_GUEST_KEY, 'true');
  };

  // Fetch user resumes from Supabase on login (only once per authenticated user)
  // Seamlessly migrates and merges any resumes created in guest mode
  useEffect(() => {
    const userId = user?.id;
    if (!userId) {
      fetchedUserIdRef.current = null;
      setResumesLoadedForUser(null);
      return;
    }

    if (fetchedUserIdRef.current === userId) {
      return;
    }
    fetchedUserIdRef.current = userId;

    let isMounted = true;
    setResumesLoadedForUser(null);
    setSyncStatus('saving');
    Promise.all([fetchUserResumes(), fetchUserJobs()])
      .then(async ([dbResumes, dbJobs]) => {
        if (!isMounted) return;

        const hasGuestFlag = localStorage.getItem(GUEST_DATA_FLAG_KEY) === 'true';

        // Sync & merge any Guest Job Applications
        const localJobs = jobsRef.current;
        if (dbJobs === null) {
          setJobsLoadError(true);
          setJobs(outbox?.merge(localJobs) ?? localJobs);
        } else {
          setJobsLoadError(false);
          if ((isGuest || localStorage.getItem('cevee.jobs.guest-import') === 'guest') && localJobs.length > 0) {
            const cloudJobIds = new Set(dbJobs.map((j) => j.id));
            const newJobsToUpload = localJobs.filter((j) => !cloudJobIds.has(j.id));
            newJobsToUpload.forEach(job => outbox?.enqueue(job));
          }
          setJobs(outbox?.merge(dbJobs) ?? dbJobs);
          localStorage.removeItem('cevee.jobs.guest-import');
          localStorage.removeItem(JOBS_STORAGE_KEY);
        }
        outbox?.retry();

        let localResumes: ResumeDocument[] = resumesRef.current;
        if (!localResumes || localResumes.length === 0) {
          const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
          if (raw) {
            try {
              localResumes = JSON.parse(raw);
            } catch {
              localResumes = [];
            }
          }
        }

        const guestResumesToSave =
          hasGuestFlag || isGuest
            ? localResumes.filter((r) => isResumeModified(r) || localResumes.length > 1)
            : [];

        if (guestResumesToSave.length > 0) {
          // Prepare guest resumes with unique IDs to prevent database collisions
          const preparedGuestResumes = guestResumesToSave.map((resume) => {
            if (resume.id === 'resume-sample-1') {
              return {
                ...resume,
                id: `resume-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                updatedAt: new Date().toISOString(),
              };
            }
            return {
              ...resume,
              updatedAt: resume.updatedAt || new Date().toISOString(),
            };
          });

          const cloudResumes = dbResumes || [];
          const cloudIds = new Set(cloudResumes.map((r) => r.id));

          // Filter out any resumes already present in cloud
          const newToUpload = preparedGuestResumes.filter((r) => !cloudIds.has(r.id));

          if (newToUpload.length > 0) {
            await saveUserResumes(newToUpload);
          }

          // Directly merge: new guest resumes + cloud resumes
          const merged = [...newToUpload, ...cloudResumes];
          setResumes(merged);
          markResumesSaved(merged);
          setActiveResumeId((prevActiveId) => {
            if (prevActiveId && merged.some((r) => r.id === prevActiveId)) {
              return prevActiveId;
            }
            return merged[0]?.id || '';
          });
          setSyncStatus('saved');

          // Clean up guest flags
          localStorage.removeItem(GUEST_DATA_FLAG_KEY);
          localStorage.removeItem(IS_GUEST_KEY);
          setIsGuest(false);
        } else if (dbResumes && dbResumes.length > 0) {
          setResumes(dbResumes);
          markResumesSaved(dbResumes);
          setActiveResumeId((prevActiveId) => {
            return prevActiveId && dbResumes.some((r) => r.id === prevActiveId)
              ? prevActiveId
              : dbResumes[0].id;
          });
          setSyncStatus('saved');
          localStorage.removeItem(GUEST_DATA_FLAG_KEY);
          localStorage.removeItem(IS_GUEST_KEY);
          setIsGuest(false);
        } else if (dbResumes && dbResumes.length === 0) {
          // First-time login without guest data: show clean empty dashboard
          setResumes([]);
          setActiveResumeId('');
          setCurrentView('dashboard');
          setSyncStatus('saved');
          localStorage.removeItem(GUEST_DATA_FLAG_KEY);
          localStorage.removeItem(IS_GUEST_KEY);
          setIsGuest(false);
        } else {
          if (!localStorage.getItem(LOCAL_STORAGE_KEY)) {
            setResumes([]);
            setActiveResumeId('');
          }
          setSyncStatus('error');
        }
      })
      .finally(() => {
        if (isMounted) setResumesLoadedForUser(userId);
      });

    return () => {
      isMounted = false;
    };
  }, [user?.id, isGuest, outbox]);

  const activeResume =
    resumes.find((r) => r.id === activeResumeId) || (resumes.length > 0 ? resumes[0] : undefined);

  // Auto-sync active resume to Supabase if logged in (debounced, version-guarded)
  useEffect(() => {
    if (!user || !activeResume || !activeResumeId || resumes.length === 0) return;
    if (resumesLoadedForUser !== user.id) return;
    if (lastSavedAtRef.current[activeResume.id] === activeResume.updatedAt) return;

    setSyncStatus('saving');
    const timeout = setTimeout(async () => {
      const result = await saveUserResume(activeResume, activeResume.version ?? 1);

      if (result.ok) {
        lastSavedAtRef.current[activeResume.id] = activeResume.updatedAt;
        clearPendingDraft(activeResume.id);
        if (result.version > 0 && result.version !== activeResume.version) {
          setResumes((prev) =>
            prev.map((resume) =>
              resume.id === activeResume.id ? { ...resume, version: result.version } : resume
            )
          );
        }
        setSyncStatus('saved');
        return;
      }

      if (result.reason === 'conflict') {
        if (result.latest) {
          setConflict({ local: activeResume, latest: result.latest });
        } else {
          // The row is not in the cloud yet (for example a guest resume that
          // was never uploaded). Create it instead of losing the edit.
          const inserted = await saveUserResume(activeResume);
          if (inserted.ok) {
            lastSavedAtRef.current[activeResume.id] = activeResume.updatedAt;
            clearPendingDraft(activeResume.id);
            setResumes((prev) =>
              prev.map((resume) =>
                resume.id === activeResume.id ? { ...resume, version: inserted.version } : resume
              )
            );
            setSyncStatus('saved');
            return;
          }
        }
      }

      setSyncStatus('error');
    }, 800);

    return () => clearTimeout(timeout);
  }, [activeResume, activeResumeId, user, resumes.length, resumesLoadedForUser]);

  // Guest mode keeps the full library in localStorage. Signed-in users keep
  // only unsaved drafts (cleared after each successful save).
  useEffect(() => {
    if (!user) {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(resumes));
      localStorage.setItem(GUEST_DATA_FLAG_KEY, 'true');
      return;
    }
    localStorage.removeItem(LOCAL_STORAGE_KEY);
  }, [resumes, user]);

  // Keep tracked job applications in localStorage for Guest mode and offline fallback
  useEffect(() => {
    if (isAuthChecking) return;
    if (user) return;
    if (isGuest) { localStorage.setItem(JOBS_STORAGE_KEY, JSON.stringify(jobs)); localStorage.setItem('cevee.jobs.guest-import', 'guest'); }
    if (!user && jobs.length > 0) {
      localStorage.setItem(GUEST_DATA_FLAG_KEY, 'true');
    }
  }, [jobs, user, isGuest, isAuthChecking]);

  // Persist only the active unsaved draft for signed-in users.
  useEffect(() => {
    if (!user || !activeResume) return;
    if (lastSavedAtRef.current[activeResume.id] === activeResume.updatedAt) return;
    persistPendingDraft(user.id, activeResume);
  }, [activeResume, user]);

  // Recover unsaved drafts after the cloud list has loaded.
  useEffect(() => {
    if (!user || resumesLoadedForUser !== user.id) return;
    if (draftRecoveredForUserRef.current === user.id) return;
    draftRecoveredForUserRef.current = user.id;

    const file = readPendingDraftFile();
    if (!file) return;

    if (file.userId !== user.id) {
      localStorage.removeItem(PENDING_DRAFT_KEY);
      return;
    }

    const merged = new Map<string, ResumeDocument>();
    let firstConflict: { local: ResumeDocument; latest: ResumeDocument } | null = null;

    for (const [id, entry] of Object.entries(file.drafts)) {
      const latest = resumes.find((resume) => resume.id === id);
      if (!latest) {
        delete file.drafts[id];
        continue;
      }

      const draftTime = new Date(entry.resume.updatedAt).getTime();
      const latestTime = new Date(latest.updatedAt).getTime();
      if (!Number.isFinite(draftTime) || draftTime <= latestTime) {
        delete file.drafts[id];
        continue;
      }

      if ((entry.resume.version ?? 0) === (latest.version ?? 0)) {
        merged.set(latest.id, { ...entry.resume, version: latest.version });
      } else if (!firstConflict) {
        firstConflict = { local: entry.resume, latest };
      }
    }

    try {
      writePendingDraftFile(file);
    } catch {
      // Ignore cleanup failures; the drafts remain recoverable.
    }

    if (merged.size > 0) {
      setResumes((prev) => prev.map((resume) => merged.get(resume.id) ?? resume));
    }
    if (firstConflict) {
      setConflict(firstConflict);
    }
  }, [user, resumesLoadedForUser, resumes]);

  useEffect(() => {
    if (activeResumeId) {
      localStorage.setItem(ACTIVE_RESUME_KEY, activeResumeId);
    }
  }, [activeResumeId]);

  // Helper to update active resume content
  const updateActiveResume = (updater: (prev: ResumeDocument) => ResumeDocument) => {
    setResumes((prev) =>
      prev.map((res) => {
        if (res.id === activeResumeId) {
          const updated = updater(res);
          return {
            ...updated,
            createdAt: updated.createdAt || res.updatedAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        }
        return res;
      }),
    );
  };

  // Header update
  const handleHeaderChange = (newHeader: HeaderData) => {
    updateActiveResume((res) => ({
      ...res,
      content: {
        ...res.content,
        header: newHeader,
      },
    }));
  };

  // Per-resume language switch (headings, labels, dates, placeholders)
  const handleChangeResumeLanguage = (nextLang: ResumeLanguage) => {
    updateActiveResume((res) => switchResumeLanguage(res, nextLang));
  };

  // Section title rename
  const handleRenameSection = (sectionId: string, newTitle: string) => {
    updateActiveResume((res) => ({
      ...res,
      content: {
        ...res.content,
        sections: res.content.sections.map((sec) =>
          sec.id === sectionId ? { ...sec, title: newTitle } : sec,
        ),
      },
    }));
  };

  // Section data update
  const handleUpdateSectionData = (
    sectionId: string,
    newData: SectionData,
    isPlaceholder?: boolean,
  ) => {
    updateActiveResume((res) => ({
      ...res,
      content: {
        ...res.content,
        sections: res.content.sections.map((sec) =>
          sec.id === sectionId
            ? ({
                ...sec,
                data: newData,
                isPlaceholder: isPlaceholder !== undefined ? isPlaceholder : sec.isPlaceholder,
              } as ResumeSection)
            : sec,
        ),
      },
    }));
  };

  // Section reorder (move up)
  const handleMoveSectionUp = (index: number) => {
    if (index <= 0) return;
    updateActiveResume((res) => {
      const newSections = [...res.content.sections];
      const temp = newSections[index - 1];
      newSections[index - 1] = newSections[index];
      newSections[index] = temp;
      return {
        ...res,
        content: {
          ...res.content,
          sections: newSections,
        },
      };
    });
  };

  // Section reorder (move down)
  const handleMoveSectionDown = (index: number) => {
    updateActiveResume((res) => {
      if (index >= res.content.sections.length - 1) return res;
      const newSections = [...res.content.sections];
      const temp = newSections[index + 1];
      newSections[index + 1] = newSections[index];
      newSections[index] = temp;
      return {
        ...res,
        content: {
          ...res.content,
          sections: newSections,
        },
      };
    });
  };

  // Section delete trigger (opens confirmation modal)
  const handleDeleteSection = (sectionId: string) => {
    setDeletingSectionId(sectionId);
  };

  const executeDeleteSection = (sectionId: string) => {
    updateActiveResume((res) => ({
      ...res,
      content: {
        ...res.content,
        sections: res.content.sections.filter((s) => s.id !== sectionId),
      },
    }));
  };

  // Add section
  const handleAddSection = (
    title: string,
    type: SectionType,
    presetKey?: ResumeSectionPresetKey,
  ) => {
    const newSectionId = `sec-${Date.now()}`;
    let defaultData: SectionData;

    if (type === 'summary') {
      defaultData = { html: '' };
    } else if (type === 'skills') {
      defaultData = {
        categories: [
          {
            id: `sk-${Date.now()}`,
            category: '',
            items: '',
          },
        ],
      };
    } else if (type === 'experience') {
      defaultData = {
        items: [
          {
            id: `exp-${Date.now()}`,
            role: '',
            company: '',
            location: '',
            period: '',
            startDate: '',
            endDate: '',
            current: false,
            bullets: '',
          },
        ],
      };
    } else if (type === 'education') {
      defaultData = {
        items: [
          {
            id: `edu-${Date.now()}`,
            degree: '',
            institution: '',
            period: '',
            startDate: '',
            endDate: '',
            current: false,
            gpa: '',
            url: '',
            urlLabel: '',
            relatedCoursework: '',
            thesisTitle: '',
            thesisUrl: '',
            description: '',
          },
        ],
      };
    } else if (type === 'projects') {
      defaultData = {
        items: [
          {
            id: `proj-${Date.now()}`,
            name: '',
            url: '',
            period: '',
            startDate: '',
            endDate: '',
            bullets: '',
          },
        ],
      };
    } else {
      defaultData = {
        items: [
          {
            id: `item-${Date.now()}`,
            title: '',
            subtitle: '',
            period: '',
            description: '',
          },
        ],
      };
    }

    updateActiveResume((res) => ({
      ...res,
      content: {
        ...res.content,
        sections: [
          ...res.content.sections,
          {
            id: newSectionId,
            type,
            presetKey,
            title,
            isPlaceholder: true,
            data: defaultData,
          } as ResumeSection,
        ],
      },
    }));
  };

  // Multi-CV actions: Open layout selector before creating resume
  const handleCreateResume = () => {
    setLayoutModal({
      isOpen: true,
      mode: 'create',
    });
  };

  const handleSelectLayout = (layoutId: ResumeLayoutId) => {
    updateActiveResume((res) => ({
      ...res,
      layoutId,
    }));
  };

  const handleConfirmLayout = (
    layoutId: ResumeLayoutId,
    importedResume?: ResumeDocument,
    customTitle?: string,
    resumeLanguage: ResumeLanguage = DEFAULT_RESUME_LANGUAGE,
  ) => {
    if (layoutModal.mode === 'create') {
      if (importedResume) {
        handleImportSuccess(importedResume);
      } else {
        executeCreateResume(layoutId, customTitle, undefined, resumeLanguage);
      }
    } else {
      handleSelectLayout(layoutId);
    }
    setLayoutModal((prev) => ({ ...prev, isOpen: false }));
  };

  const executeCreateResume = (
    layoutId: ResumeLayoutId = DEFAULT_LAYOUT_ID,
    customTitle?: string,
    targetRole?: string,
    resumeLanguage: ResumeLanguage = DEFAULT_RESUME_LANGUAGE,
  ) => {
    const newId = `resume-${Date.now()}`;
    const lang = normalizeResumeLanguage(resumeLanguage);
    const roles = targetRole?.trim() ? [targetRole.trim()] : [];
    const newResume: ResumeDocument = {
      id: newId,
      title: customTitle?.trim() || 'Untitled Resume',
      layoutId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      content: {
        language: lang,
        header: buildDefaultHeader(lang, `l-${Date.now()}`, roles, targetRole?.trim() || ''),
        sections: buildDefaultSections(lang, `sec-${Date.now()}`),
      },
    };
    setResumes((prev) => [newResume, ...prev]);
    setActiveResumeId(newId);
    if (user) {
      void saveUserResume(newResume).then((result) => {
        if (result.ok) {
          lastSavedAtRef.current[newResume.id] = newResume.updatedAt;
        }
      });
    }
    setCurrentView('editor');
  };

  const handleImportSuccess = (newResume: ResumeDocument) => {
    setResumes((prev) => [newResume, ...prev]);
    setActiveResumeId(newResume.id);
    if (user) {
      void saveUserResume(newResume).then((result) => {
        if (result.ok) {
          lastSavedAtRef.current[newResume.id] = newResume.updatedAt;
        }
      });
    }
    setCurrentView('editor');
  };

  const handleDuplicateResume = (id: string) => {
    const target = resumes.find((r) => r.id === id);
    if (!target) return;
    const newId = `resume-${Date.now()}`;
    const duplicated: ResumeDocument = {
      ...JSON.parse(JSON.stringify(target)),
      id: newId,
      title: `${target.title} (Copy)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
    };
    setResumes((prev) => [duplicated, ...prev]);
    setActiveResumeId(newId);
    if (user) {
      void saveUserResume(duplicated).then((result) => {
        if (result.ok) {
          lastSavedAtRef.current[duplicated.id] = duplicated.updatedAt;
        }
      });
    }
  };

  const handleDeleteResume = async (id: string) => {
    const target = resumes.find((resume) => resume.id === id);
    if (!target) return;

    const filtered = resumes.filter((resume) => resume.id !== id);
    setResumes(filtered);
    delete lastSavedAtRef.current[id];
    clearPendingDraft(id);
    if (conflict?.local.id === id) {
      setConflict(null);
    }

    if (user) {
      const deleted = await deleteUserResume(id);
      if (!deleted) {
        // Restore the row so the UI matches the database instead of showing a
        // phantom deletion.
        setResumes((prev) => [target, ...prev.filter((resume) => resume.id !== id)]);
        setSyncStatus('error');
        return;
      }
    }

    const remaining = resumesRef.current.filter((resume) => resume.id !== id);
    if (remaining.length > 0) {
      setActiveResumeId((prev) =>
        remaining.some((resume) => resume.id === prev) ? prev : remaining[0].id
      );
    } else {
      setActiveResumeId('');
      setCurrentView('dashboard');
    }

    // Unlink any job applications referencing the deleted resume
    for (const job of jobsRef.current.filter(j => j.resumeId === id)) {
      const updated = { ...job, resumeId: undefined, updatedAt: new Date().toISOString() };
      setJobs(prev => prev.map(j => j.id === job.id ? updated : j));
      outbox?.enqueue(updated, job.version ?? 1);
    }
  };

  const handleRetryLoadJobs = useCallback(async () => {
    const dbJobs = await fetchUserJobs();
    if (dbJobs === null) {
      setJobsLoadError(true);
      return;
    }
    setJobsLoadError(false);
    setJobs(outbox?.merge(dbJobs) ?? dbJobs);
    outbox?.retry();
  }, [outbox]);

  // Job Tracker CRUD & Resume Tailoring Handlers
  const handleSaveJob = useCallback((input: JobApplicationInput, existingId?: string) => {
    const now = new Date().toISOString();
    if (existingId) {
      const existing = jobsRef.current.find((j) => j.id === existingId);
      if (!existing) return;
      const nextStatus = normalizeJobStatus(input.status);
      const updatedJob: JobApplication = {
        ...existing,
        company: input.company.trim(),
        role: input.role.trim(),
        status: nextStatus,
        archivedFrom: nextStatus === 'archived' ? existing.archivedFrom : undefined,
        progressStage: nextStatus === 'on_progress' ? normalizeProgressStage(input.progressStage) : existing.progressStage,
        employmentType: normalizeEmploymentType(input.employmentType),
        workMode: normalizeWorkMode(input.workMode),
        location: (input.location ?? '').trim(),
        provinceCode: (input.provinceCode ?? '').trim() || undefined,
        regencyCode: (input.regencyCode ?? '').trim() || undefined,
        jobPlatform: normalizeJobPlatform(input.jobPlatform),
        industry: normalizeJobIndustry(input.industry),
        salaryRange: (input.salaryRange ?? '').trim(),
        jobUrl: (input.jobUrl ?? '').trim(),
        appliedDate: input.appliedDate?.trim() || undefined,
        interviewDate: nextStatus === 'on_progress' ? input.interviewDate?.trim() || undefined : existing.interviewDate,
        resumeId: input.resumeId?.trim() || undefined,
        jobDescription: input.jobDescription ?? '',
        notes: input.notes ?? '',
        updatedAt: now,
      };
      setJobs((prev) => prev.map((j) => (j.id === existingId ? updatedJob : j)));
      outbox?.enqueue(updatedJob, existing.version ?? 1);
      return;
    }

    const newJob = createJobApplication(input);
    setJobs((prev) => [newJob, ...prev]);
    outbox?.enqueue(newJob);
  }, [outbox]);

  const handleUpdateJobStatus = useCallback((
    jobId: string,
    nextStatus: JobStatus,
    nextProgressStage?: JobProgressStage
  ) => {
    const existing = jobsRef.current.find((j) => j.id === jobId);
    if (!existing) return;

    const resolvedProgressStage =
      nextStatus === 'on_progress' && existing.status === 'on_progress' ? nextProgressStage : nextProgressStage ?? existing.progressStage;

    if (
      existing.status === nextStatus &&
      existing.progressStage === resolvedProgressStage
    ) {
      return;
    }

    const now = new Date().toISOString();
    const shouldStampAppliedDate =
      !existing.appliedDate && existing.status !== 'archived' && nextStatus !== 'archived';

    const updatedJob: JobApplication = {
      ...existing,
      status: nextStatus,
      archivedFrom: nextStatus === 'archived' ? (existing.status === 'archived' ? existing.archivedFrom : existing.status) : undefined,
      progressStage: resolvedProgressStage,
      appliedDate: shouldStampAppliedDate ? now.slice(0, 10) : existing.appliedDate,
      updatedAt: now,
    };

    setJobs((prev) => prev.map((j) => (j.id === jobId ? updatedJob : j)));
    outbox?.enqueue(updatedJob, existing.version ?? 1);
  }, [outbox]);

  const handleDeleteJob = useCallback(async (jobId: string) => {
    const target = jobsRef.current.find((j) => j.id === jobId);
    if (!target) return;

    setDeleteJobError('');
    if (outbox && !await outbox.settle(jobId)) {
      setDeleteJobError('Sync your pending changes before deleting this application.'); return;
    }
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
    if (user) {
      const deleted = await deleteUserJob(jobId);
      if (!deleted) {
        setJobs((prev) => [target, ...prev.filter((j) => j.id !== jobId)]);
        setDeleteJobError('Could not delete the application. It is still in your tracker.');
      }
    }
  }, [outbox, user]);

  const handleTailorResumeForJob = useCallback((
    baseResumeId: string,
    company: string,
    role: string,
    jobId?: string
  ): string | null => {
    const target = resumesRef.current.find((r) => r.id === baseResumeId);
    if (!target) return null;

    const newId = `resume-${Date.now()}`;
    const cleanCompany = company.trim();
    const cleanRole = role.trim();
    const customTitle =
      cleanRole && cleanCompany
        ? `${cleanRole} — ${cleanCompany}`
        : cleanCompany
        ? `${target.title} (${cleanCompany})`
        : cleanRole
        ? `${target.title} (${cleanRole})`
        : `${target.title} (Tailored)`;

    const duplicated: ResumeDocument = {
      ...JSON.parse(JSON.stringify(target)),
      id: newId,
      title: customTitle,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
    };

    // If role was provided, prepend or set it in the header roles if not already present
    if (cleanRole) {
      const existingRoles = duplicated.content.header.roles || [];
      if (
        !existingRoles.some((r) => r.toLowerCase() === cleanRole.toLowerCase()) &&
        existingRoles.length < 4
      ) {
        duplicated.content.header.roles = [cleanRole, ...existingRoles].slice(0, 4);
      }
    }

    setResumes((prev) => [duplicated, ...prev]);
    setActiveResumeId(newId);

    if (user) {
      void saveUserResume(duplicated).then((result) => {
        if (result.ok) {
          lastSavedAtRef.current[duplicated.id] = duplicated.updatedAt;
        }
      });
    }

    if (jobId) {
      const existingJob = jobsRef.current.find((j) => j.id === jobId);
      if (existingJob) {
        const updatedJob: JobApplication = {
          ...existingJob,
          resumeId: newId,
          updatedAt: new Date().toISOString(),
        };
        setJobs((prev) => prev.map((j) => (j.id === jobId ? updatedJob : j)));
        outbox?.enqueue(updatedJob, existingJob.version ?? 1);
      }
    }

    return newId;
  }, [outbox, user]);

  const handleRenameResume = (id: string, newTitle: string) => {
    const target = resumes.find((r) => r.id === id);
    const now = new Date().toISOString();
    setResumes((prev) =>
      prev.map((r) => (r.id === id ? { ...r, title: newTitle, updatedAt: now } : r))
    );

    // The active resume is saved by the debounced auto-save effect. Other
    // resumes need an explicit write because they are not in the active slot.
    if (user && target && id !== activeResumeId) {
      const renamed = { ...target, title: newTitle, updatedAt: now };
      void saveUserResume(renamed, target.version ?? 1).then((result) => {
        if (result.ok) {
          lastSavedAtRef.current[id] = now;
          clearPendingDraft(id);
          if (result.version > 0 && result.version !== target.version) {
            setResumes((prev) =>
              prev.map((r) => (r.id === id ? { ...r, version: result.version } : r))
            );
          }
        } else if (result.reason === 'conflict' && result.latest) {
          setConflict({ local: renamed, latest: result.latest });
        } else {
          setSyncStatus('error');
        }
      });
    }
  };

  const handleConflictReload = () => {
    if (!conflict) return;
    const latest = conflict.latest;
    clearPendingDraft(latest.id);
    setResumes((prev) => prev.map((resume) => (resume.id === latest.id ? latest : resume)));
    lastSavedAtRef.current[latest.id] = latest.updatedAt;
    setConflict(null);
    setSyncStatus('saved');
  };

  const handleConflictKeepMine = async () => {
    if (!conflict) return;
    const { local, latest } = conflict;
    const result = await saveUserResume(local, latest.version ?? 0);

    if (result.ok) {
      lastSavedAtRef.current[local.id] = local.updatedAt;
      clearPendingDraft(local.id);
      setResumes((prev) =>
        prev.map((resume) =>
          resume.id === local.id ? { ...resume, version: result.version } : resume
        )
      );
      setConflict(null);
      setSyncStatus('saved');
      return;
    }

    if (result.reason === 'conflict' && result.latest) {
      setConflict({ local, latest: result.latest });
      return;
    }

    setSyncStatus('error');
  };

  // Open editor for a chosen resume
  const handleOpenEditor = useCallback((id: string) => {
    setActiveResumeId(id);
    setCurrentView('editor');
  }, []);

  // Quick preview from dashboard
  const handlePreviewResume = useCallback((id: string) => {
    setActiveResumeId(id);
    setIsPreviewOpen(true);
  }, []);

  // Core print routine for a specific resume
  const printResume = async (resume: ResumeDocument) => {
    const originalTitle = document.title;
    const cleanFullName = (resume.content.header.fullName || 'Candidate')
      .replace(/[/\\:*?"<>|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const cleanTitle = (resume.title || 'Resume')
      .replace(/[/\\:*?"<>|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    document.title = `CV_${cleanFullName}_${cleanTitle}`;
    setIsPreviewOpen(false);

    // Preload & await all required fonts so Chromium embeds native CID TrueType instead of Type 3 faux-bold
    try {
      if (typeof document !== 'undefined' && 'fonts' in document) {
        await Promise.all([
          document.fonts.load('400 12px Inter'),
          document.fonts.load('500 12px Inter'),
          document.fonts.load('600 12px Inter'),
          document.fonts.load('700 12px Inter'),
          document.fonts.load('400 12px Arimo'),
          document.fonts.load('700 12px Arimo'),
          document.fonts.load('400 12px "Liberation Sans"'),
          document.fonts.load('700 12px "Liberation Sans"'),
        ]);
        await document.fonts.ready;
      }
    } catch {
      // Proceed even if font API rejects
    }

    // Two animation frames to guarantee layout & paint pass with decoded fonts
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTimeout(resolve, 150);
        });
      });
    });

    // Isolate print view: temporarily hide any foreign elements outside #root and any fixed widgets
    const hiddenElements: { el: HTMLElement; prevDisplay: string; prevVisibility: string }[] = [];

    Array.from(document.body.children).forEach((child) => {
      if (child.id !== 'root' && child instanceof HTMLElement) {
        hiddenElements.push({
          el: child,
          prevDisplay: child.style.display,
          prevVisibility: child.style.visibility,
        });
        child.style.setProperty('display', 'none', 'important');
        child.style.setProperty('visibility', 'hidden', 'important');
      }
    });

    document.querySelectorAll('body *').forEach((node) => {
      if (node instanceof HTMLElement && !node.closest('.print-only-area')) {
        const comp = window.getComputedStyle(node);
        if (comp.position === 'fixed') {
          hiddenElements.push({
            el: node,
            prevDisplay: node.style.display,
            prevVisibility: node.style.visibility,
          });
          node.style.setProperty('display', 'none', 'important');
          node.style.setProperty('visibility', 'hidden', 'important');
        }
      }
    });

    window.print();

    // Restore elements after print
    setTimeout(() => {
      hiddenElements.forEach(({ el, prevDisplay, prevVisibility }) => {
        el.style.display = prevDisplay;
        el.style.visibility = prevVisibility;
      });
      document.title = originalTitle;
    }, 500);
  };

  // Print the resume that was just activated, but only once it is actually
  // rendered inside the print-only area (avoids printing a stale document).
  useEffect(() => {
    const pendingId = pendingPrintIdRef.current;
    if (!pendingId || !activeResume || activeResume.id !== pendingId) return;
    pendingPrintIdRef.current = null;
    printResume(activeResume);
  }, [activeResume]);

  // Download PDF handler (editor / active resume)
  const handleDownloadPdf = () => {
    if (!activeResume) return;
    printResume(activeResume);
  };

  // Download a specific resume directly from the dashboard card
  const handleDownloadResumeById = (id: string) => {
    const target = resumes.find((r) => r.id === id);
    if (!target) return;
    if (activeResumeId === id && activeResume) {
      printResume(activeResume);
      return;
    }
    pendingPrintIdRef.current = id;
    setActiveResumeId(id);
  };

  if (isAuthChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted">
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 text-sm text-muted-foreground"
        >
          <Loader2 className="size-4 animate-spin text-primary" />
          <span>Checking your session</span>
        </div>
      </div>
    );
  }

  if (!user && !isGuest) {
    return (
      <AuthPage
        onAuthSuccess={() => {
          setIsGuest(false);
          localStorage.removeItem(IS_GUEST_KEY);
        }}
        onContinueAsGuest={handleContinueAsGuest}
      />
    );
  }

  return (
    <>
      {currentView === 'dashboard' || !activeResume ? (
        <div className="no-print">
          <ResumeDashboard
            resumes={resumes}
            onSelectResume={handleOpenEditor}
            onCreateResume={handleCreateResume}
            onDuplicateResume={handleDuplicateResume}
            onDeleteResume={handleDeleteResume}
            onRenameResume={handleRenameResume}
            onPreviewResume={handlePreviewResume}
            onDownloadResume={handleDownloadResumeById}
            jobs={jobs}
            activeTab={dashboardTab}
            onTabChange={handleDashboardTabChange}
            onSaveJob={handleSaveJob}
            jobSyncNotice={(() => {
              const outboxErrors = outbox ? Array.from(outbox.errors.entries()) : [];
              const hasSchemaError = outboxErrors.some(
                ([, err]) => err.reason === 'schema_outdated' || err.reason === 'missing_table'
              );
              const hasAuthError = outboxErrors.some(([, err]) => err.reason === 'unauthenticated');
              const notFoundErrors = outboxErrors.filter(([, err]) => err.reason === 'not_found');
              const hasOtherError = outboxErrors.some(
                ([, err]) =>
                  err.reason !== 'schema_outdated' &&
                  err.reason !== 'missing_table' &&
                  err.reason !== 'unauthenticated' &&
                  err.reason !== 'not_found'
              );
              const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
              const isErrorState = Boolean(
                outbox && !outbox.saving && !outbox.conflicts.size && outboxErrors.length > 0
              );

              return (
                <>
                  {deleteJobError && (
                    <p role="alert" className="mb-3 text-sm text-destructive">
                      {deleteJobError}{' '}
                      <button
                        type="button"
                        className="underline underline-offset-2"
                        onClick={() => setDeleteJobError('')}
                      >
                        Dismiss
                      </button>
                    </p>
                  )}
                  {jobsLoadError && (
                    <div
                      role="alert"
                      className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
                    >
                      <AlertTriangle className="size-4 shrink-0" />
                      <span>Could not load your applications from the cloud.</span>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="after:absolute after:-inset-y-1 after:content-['']"
                        onClick={() => void handleRetryLoadJobs()}
                      >
                        Retry
                      </Button>
                    </div>
                  )}
                  {!!outbox?.count && (
                    <div
                      className={
                        isErrorState
                          ? 'mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900'
                          : 'mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3 text-sm'
                      }
                    >
                      {isErrorState && <AlertTriangle className="size-4 shrink-0" />}
                      {outbox.saving ? (
                        <span role="status">Syncing applications…</span>
                      ) : outbox.conflicts.size > 0 ? null : hasSchemaError ? (
                        <span role="alert">
                          Saved on this device. Cloud sync needs a database update.
                        </span>
                      ) : hasAuthError ? (
                        <span role="alert">
                          Saved on this device. Sign in again to sync applications.
                        </span>
                      ) : notFoundErrors.length > 0 && !hasOtherError ? (
                        <span role="alert">
                          Saved on this device. This application is no longer in the cloud.
                        </span>
                      ) : hasOtherError ? (
                        <span role="alert">
                          {isOffline
                            ? 'You are offline. Changes are saved on this device.'
                            : 'Cloud sync failed. Changes are saved on this device.'}
                        </span>
                      ) : outbox.durable ? (
                        <span role="status">Saved on this device. Cloud sync pending.</span>
                      ) : (
                        <span role="status">
                          Changes are only in this tab. Retry before closing it.
                        </span>
                      )}

                      {!outbox.saving && !outbox.conflicts.size && hasAuthError && (
                        <Button
                          variant="secondary"
                          size="sm"
                          className="after:absolute after:-inset-y-1 after:content-['']"
                          onClick={() => setIsAuthModalOpen(true)}
                        >
                          Sign in
                        </Button>
                      )}
                      {!outbox.saving &&
                        !outbox.conflicts.size &&
                        !(notFoundErrors.length > 0 && !hasOtherError) && (
                          <Button
                            variant="secondary"
                            size="sm"
                            className="after:absolute after:-inset-y-1 after:content-['']"
                            onClick={() => outbox.retry()}
                          >
                            Retry sync
                          </Button>
                        )}

                      {!outbox.saving &&
                        notFoundErrors.map(([id]) => {
                          const pending = outbox.pendingJob(id);
                          return (
                            <div key={id} className="flex w-full flex-wrap items-center gap-2">
                              {pending && (
                                <span>
                                  {pending.role} at {pending.company}
                                </span>
                              )}
                              <Button
                                variant="secondary"
                                size="sm"
                                className="after:absolute after:-inset-y-1 after:content-['']"
                                onClick={() => outbox.reupload(id)}
                              >
                                Upload as new
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="after:absolute after:-inset-y-1 after:content-['']"
                                onClick={() => {
                                  outbox.discard(id);
                                  setJobs((prev) => prev.filter((j) => j.id !== id));
                                }}
                              >
                                Discard
                              </Button>
                            </div>
                          );
                        })}

                      {Array.from(outbox.conflicts, ([id, latest]) => (
                        <div key={id} className="flex w-full flex-wrap items-center gap-2">
                          <span>
                            {latest.role} at {latest.company} changed elsewhere.
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="after:absolute after:-inset-y-1 after:content-['']"
                            onClick={() => outbox.resolve(id, false)}
                          >
                            Use cloud version
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="after:absolute after:-inset-y-1 after:content-['']"
                            onClick={() => outbox.resolve(id, true)}
                          >
                            Keep my changes
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
            onUpdateJobStatus={handleUpdateJobStatus}
            onDeleteJob={handleDeleteJob}
            onTailorResumeForJob={handleTailorResumeForJob}
            userEmail={user?.email}
            userName={
              (user?.user_metadata?.full_name as string) ||
              (user?.user_metadata?.name as string) ||
              (user?.user_metadata?.display_name as string) ||
              user?.email
            }
            userAvatarUrl={
              (user?.user_metadata?.avatar_url as string) ||
              (user?.user_metadata?.picture as string)
            }
            onSignOut={handleSignOut}
            onSignIn={() => setIsAuthModalOpen(true)}
            isLoading={Boolean(user) && resumesLoadedForUser !== user?.id}
            syncStatus={syncStatus}
          />
        </div>
      ) : (
        <div className="flex min-h-screen flex-row bg-muted no-print">
          {/* Left Sidebar Container with Layout Selector inside */}
          <LayoutSidebar
            activeLayoutId={normalizeLayoutId(activeResume.layoutId)}
            onSelectLayout={handleSelectLayout}
          />

          {/* Editor Workspace: Top Navbar (aligned to Canvas) + Canvas Area */}
          <div className="flex-1 flex flex-col min-w-0">
            <Navbar
              resumes={resumes}
              currentResumeId={activeResumeId}
              onSelectResume={setActiveResumeId}
              onCreateResume={handleCreateResume}
              onDuplicateResume={handleDuplicateResume}
              onDeleteResume={handleDeleteResume}
              onRenameResume={handleRenameResume}
              onOpenPreview={() => setIsPreviewOpen(true)}
              onDownloadPdf={handleDownloadPdf}
              onBackToDashboard={() => setCurrentView('dashboard')}
              resumeLanguage={normalizeResumeLanguage(activeResume.content.language)}
              onChangeResumeLanguage={handleChangeResumeLanguage}
              syncStatus={syncStatus}
              isCloudUser={Boolean(user)}
            />

            {/* Editor Canvas Area */}
            <main className="no-print-area flex-1 pt-4 pb-24 px-2.5 sm:py-8 sm:px-6 flex justify-center items-start overflow-x-hidden min-w-0">
              {/* A4 Canvas Page */}
              <div
                className="resume-a4-page w-full rounded-[20px]"
                data-layout={normalizeLayoutId(activeResume.layoutId)}
              >
                {/* Header */}
                <ResumeHeader
                  data={activeResume.content.header}
                  onChange={handleHeaderChange}
                  layoutId={activeResume.layoutId}
                  resumeLanguage={normalizeResumeLanguage(activeResume.content.language)}
                />

                {/* Dynamic Sections */}
                {activeResume.content.sections.map((section, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === activeResume.content.sections.length - 1;
                  const activeLanguage = normalizeResumeLanguage(activeResume.content.language);

                  if (section.type === 'summary') {
                    return (
                      <SummarySection
                        key={section.id}
                        title={section.title}
                        showTitle={section.showTitle}
                        isPlaceholder={section.isPlaceholder}
                        data={section.data}
                        layoutId={activeResume.layoutId}
                        resumeLanguage={activeLanguage}
                        onRename={(newTitle) => handleRenameSection(section.id, newTitle)}
                        onUpdateData={(newData, isPlaceholder) =>
                          handleUpdateSectionData(section.id, newData, isPlaceholder)
                        }
                        onMoveUp={() => handleMoveSectionUp(idx)}
                        onMoveDown={() => handleMoveSectionDown(idx)}
                        onDelete={() => handleDeleteSection(section.id)}
                        isFirst={isFirst}
                        isLast={isLast}
                      />
                    );
                  }

                  if (section.type === 'skills') {
                    return (
                      <SkillsSection
                        key={section.id}
                        title={section.title}
                        isPlaceholder={section.isPlaceholder}
                        data={section.data}
                        resumeLanguage={activeLanguage}
                        onRename={(newTitle) => handleRenameSection(section.id, newTitle)}
                        onUpdateData={(newData, isPlaceholder) =>
                          handleUpdateSectionData(section.id, newData, isPlaceholder)
                        }
                        onMoveUp={() => handleMoveSectionUp(idx)}
                        onMoveDown={() => handleMoveSectionDown(idx)}
                        onDelete={() => handleDeleteSection(section.id)}
                        isFirst={isFirst}
                        isLast={isLast}
                      />
                    );
                  }

                  if (section.type === 'experience') {
                    return (
                      <ExperienceSection
                        key={section.id}
                        title={section.title}
                        presetKey={section.presetKey}
                        isPlaceholder={section.isPlaceholder}
                        data={section.data}
                        resumeLanguage={activeLanguage}
                        onRename={(newTitle) => handleRenameSection(section.id, newTitle)}
                        onUpdateData={(newData, isPlaceholder) =>
                          handleUpdateSectionData(section.id, newData, isPlaceholder)
                        }
                        onMoveUp={() => handleMoveSectionUp(idx)}
                        onMoveDown={() => handleMoveSectionDown(idx)}
                        onDelete={() => handleDeleteSection(section.id)}
                        isFirst={isFirst}
                        isLast={isLast}
                      />
                    );
                  }

                  if (section.type === 'projects') {
                    return (
                      <ProjectsSection
                        key={section.id}
                        title={section.title}
                        isPlaceholder={section.isPlaceholder}
                        data={section.data}
                        resumeLanguage={activeLanguage}
                        onRename={(newTitle) => handleRenameSection(section.id, newTitle)}
                        onUpdateData={(newData, isPlaceholder) =>
                          handleUpdateSectionData(section.id, newData, isPlaceholder)
                        }
                        onMoveUp={() => handleMoveSectionUp(idx)}
                        onMoveDown={() => handleMoveSectionDown(idx)}
                        onDelete={() => handleDeleteSection(section.id)}
                        isFirst={isFirst}
                        isLast={isLast}
                      />
                    );
                  }

                  if (section.type === 'education') {
                    return (
                      <EducationSection
                        key={section.id}
                        title={section.title}
                        isPlaceholder={section.isPlaceholder}
                        data={section.data}
                        resumeLanguage={activeLanguage}
                        onRename={(newTitle) => handleRenameSection(section.id, newTitle)}
                        onUpdateData={(newData, isPlaceholder) =>
                          handleUpdateSectionData(section.id, newData, isPlaceholder)
                        }
                        onMoveUp={() => handleMoveSectionUp(idx)}
                        onMoveDown={() => handleMoveSectionDown(idx)}
                        onDelete={() => handleDeleteSection(section.id)}
                        isFirst={isFirst}
                        isLast={isLast}
                      />
                    );
                  }

                  // Custom or Fallback Section
                  return (
                    <CustomSection
                      key={section.id}
                      title={section.title}
                      presetKey={section.presetKey}
                      isPlaceholder={section.isPlaceholder}
                      data={section.data as { items: CustomSectionItem[] }}
                      resumeLanguage={activeLanguage}
                      onRename={(newTitle) => handleRenameSection(section.id, newTitle)}
                      onUpdateData={(newData, isPlaceholder) =>
                        handleUpdateSectionData(section.id, newData, isPlaceholder)
                      }
                      onMoveUp={() => handleMoveSectionUp(idx)}
                      onMoveDown={() => handleMoveSectionDown(idx)}
                      onDelete={() => handleDeleteSection(section.id)}
                      isFirst={isFirst}
                      isLast={isLast}
                    />
                  );
                })}

                {/* Bottom Bar: Add Sections */}
                <AddSectionBar
                  onAddSection={handleAddSection}
                  existingSections={activeResume.content.sections}
                  resumeLanguage={normalizeResumeLanguage(activeResume.content.language)}
                />
              </div>
            </main>
          </div>
        </div>
      )}

      {/* Print-Only Paginated Sheets (used when downloading PDF).
          Skipped while the preview modal is open or while working in the Job Tracker
          tab to avoid mounting and reconciling the hidden A4 measurement DOM. */}
      {activeResume && !isPreviewOpen && (currentView === 'editor' || dashboardTab === 'resumes') && (
        <div className="print-only-area">
          <PaginatedResumeView resume={activeResume} scale={1} showPageNumbers={false} />
        </div>
      )}

      {/* 1:1 Clean PDF Preview Modal */}
      {activeResume && (
        <PreviewModal
          resume={activeResume}
          isOpen={isPreviewOpen}
          onClose={() => setIsPreviewOpen(false)}
          onDownload={handleDownloadPdf}
        />
      )}

      {/* Conflict dialog: the resume changed in another session or via MCP */}
      <ConflictDialog
        isOpen={Boolean(conflict)}
        resumeTitle={conflict?.local.title || 'Resume'}
        onReload={handleConflictReload}
        onKeepMine={handleConflictKeepMine}
      />

      {/* Confirmation Modal for Section Deletion */}
      <ConfirmDialog
        isOpen={Boolean(deletingSectionId)}
        title={`Delete "${activeResume?.content.sections.find((s) => s.id === deletingSectionId)?.title || 'Section'}"?`}
        description="This action cannot be undone. All entries, roles, and formatted descriptions in this section will be permanently deleted from this resume."
        confirmLabel="Delete section"
        cancelLabel="Keep section"
        isDestructive={true}
        onConfirm={() => {
          if (deletingSectionId) {
            executeDeleteSection(deletingSectionId);
            setDeletingSectionId(null);
          }
        }}
        onCancel={() => setDeletingSectionId(null)}
      />

      {/* Layout Selection & Switching Modal */}
      <LayoutSelectModal
        isOpen={layoutModal.isOpen}
        mode={layoutModal.mode}
        currentLayoutId={activeResume?.layoutId}
        onConfirm={handleConfirmLayout}
        onClose={() => setLayoutModal((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Save to Cloud / Sign in Modal for Guests */}
      <Dialog open={isAuthModalOpen} onOpenChange={setIsAuthModalOpen}>
        <DialogContent className="sm:max-w-[440px] p-0 border-0 bg-transparent shadow-none overflow-visible [&>button]:hidden">
          <AuthPage
            isModal={true}
            onClose={() => setIsAuthModalOpen(false)}
            onAuthSuccess={() => {
              setIsAuthModalOpen(false);
              setIsGuest(false);
            }}
            guestResumeCount={resumes.length}
          />
        </DialogContent>
      </Dialog>

      <Toaster />
    </>
  );
}
export default App;
