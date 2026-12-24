import { useState, useEffect, useCallback, useRef } from 'react';
import {
  ActivityStatus,
  CaptureActivity,
  GovConDatabase,
  GovMilestone,
  LifecycleStage,
  Opportunity,
  RfpAmendment,
  WinThemeEntry,
} from '../types/govcon';
import { generateBackwardActivitiesFromMilestones, getTodayISO } from '../utils/dateUtils';

function createEmptyDatabase(): GovConDatabase {
  return {
    opportunities: [],
    milestones: [],
    activities: [],
    amendments: [],
    winThemeMatrix: [],
  };
}

export interface HistoryStackEntry {
  id: number;
  label: string;
  createdAt: string;
  actorName: string | null;
}

export interface ExcelIngestOperation {
  action: 'add' | 'replace';
  existingOpportunityId?: string;
  opportunity: Omit<Opportunity, 'id' | 'updatedAt'>;
  initialMilestones: Omit<GovMilestone, 'id' | 'opportunityId'>[];
}

interface PipelineHistoryStatus {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  undoStack: HistoryStackEntry[];
}

const EMPTY_HISTORY_STATUS: PipelineHistoryStatus = {
  canUndo: false,
  canRedo: false,
  undoLabel: null,
  redoLabel: null,
  undoStack: [],
};

interface PipelineApiResponse {
  data?: Partial<GovConDatabase> | null;
  history?: Partial<PipelineHistoryStatus> | null;
  ok?: boolean;
  undoneCount?: number;
  undoneLabel?: string | null;
  redoneLabel?: string | null;
  error?: string;
}

interface UseGovConStoreOptions {
  authToken: string | null;
  canEdit: boolean;
  onSyncError?: (message: string) => void;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeDb(raw: Partial<GovConDatabase> | null | undefined): GovConDatabase {
  if (
    raw &&
    Array.isArray(raw.opportunities) &&
    Array.isArray(raw.milestones) &&
    Array.isArray(raw.activities) &&
    Array.isArray(raw.amendments)
  ) {
    return {
      opportunities: raw.opportunities,
      milestones: raw.milestones,
      activities: raw.activities,
      amendments: raw.amendments,
      winThemeMatrix: Array.isArray(raw.winThemeMatrix) ? raw.winThemeMatrix : [],
    };
  }
  return createEmptyDatabase();
}

function normalizeHistoryStatus(
  raw: Partial<PipelineHistoryStatus> | null | undefined
): PipelineHistoryStatus {
  if (!raw) return EMPTY_HISTORY_STATUS;
  const undoStack: HistoryStackEntry[] = Array.isArray(raw.undoStack)
    ? raw.undoStack
        .filter(
          (entry): entry is HistoryStackEntry =>
            Boolean(entry) &&
            typeof entry.id === 'number' &&
            typeof entry.label === 'string' &&
            typeof entry.createdAt === 'string'
        )
        .map((entry) => ({
          id: entry.id,
          label: entry.label,
          createdAt: entry.createdAt,
          actorName: typeof entry.actorName === 'string' ? entry.actorName : null,
        }))
    : [];
  return {
    canUndo: Boolean(raw.canUndo),
    canRedo: Boolean(raw.canRedo),
    undoLabel: typeof raw.undoLabel === 'string' ? raw.undoLabel : null,
    redoLabel: typeof raw.redoLabel === 'string' ? raw.redoLabel : null,
    undoStack,
  };
}

export function useGovConStore({ authToken, canEdit, onSyncError }: UseGovConStoreOptions) {
  const [db, setDb] = useState<GovConDatabase>(() => createEmptyDatabase());
  const [historyStatus, setHistoryStatus] = useState<PipelineHistoryStatus>(EMPTY_HISTORY_STATUS);
  const [loading, setLoading] = useState(false);

  const dbRef = useRef<GovConDatabase>(db);
  dbRef.current = db;

  const canEditRef = useRef(canEdit);
  canEditRef.current = canEdit;

  const tokenRef = useRef(authToken);
  tokenRef.current = authToken;

  const syncErrorRef = useRef(onSyncError);
  syncErrorRef.current = onSyncError;

  // Strict FIFO queue so dynamic DB saves and undo/redo operations never execute out of order
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const pendingOpsRef = useRef<number>(0);

  const fetchFromServer = useCallback(async (token: string): Promise<void> => {
    const res = await fetch('/api/pipeline', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error('Failed to load pipeline');
    }
    const payload = (await res.json()) as PipelineApiResponse;
    const nextDb = normalizeDb(payload.data);
    dbRef.current = nextDb;
    setDb(nextDb);
    setHistoryStatus(normalizeHistoryStatus(payload.history));
  }, []);

  // Load shared pipeline & persistent undo/redo state from SQLite whenever a session starts
  useEffect(() => {
    if (!authToken) {
      const empty = createEmptyDatabase();
      dbRef.current = empty;
      setDb(empty);
      setHistoryStatus(EMPTY_HISTORY_STATUS);
      return;
    }

    let cancelled = false;
    setLoading(true);

    fetchFromServer(authToken)
      .catch(() => {
        if (!cancelled) {
          syncErrorRef.current?.('Unable to load shared pipeline from database.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authToken, fetchFromServer]);

  const enqueue = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    pendingOpsRef.current += 1;
    const run = queueRef.current
      .catch(() => {})
      .then(async () => {
        try {
          return await task();
        } finally {
          pendingOpsRef.current = Math.max(0, pendingOpsRef.current - 1);
        }
      });
    queueRef.current = run;
    return run;
  }, []);

  const commit = useCallback(
    (label: string, updater: (prev: GovConDatabase) => GovConDatabase) => {
      if (!canEditRef.current) {
        syncErrorRef.current?.('Read-Only accounts cannot modify pipeline records.');
        return;
      }

      const prevDb = dbRef.current;
      const nextDb = updater(prevDb);
      if (nextDb === prevDb) return;

      // Apply optimistically for instant UI responsiveness
      dbRef.current = nextDb;
      setDb(nextDb);
      setHistoryStatus((prev) => ({
        canUndo: true,
        canRedo: false,
        undoLabel: label,
        redoLabel: null,
        undoStack: [
          {
            id: -Date.now(),
            label,
            createdAt: new Date().toISOString(),
            actorName: null,
          },
          ...prev.undoStack,
        ].slice(0, 50),
      }));

      const token = tokenRef.current;
      if (!token) return;

      void enqueue(async () => {
        try {
          const res = await fetch('/api/pipeline', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ label, data: nextDb }),
          });

          const payload = (await res.json().catch(() => ({}))) as PipelineApiResponse;
          if (!res.ok) {
            syncErrorRef.current?.(payload.error || 'Could not save changes to database.');
            if (tokenRef.current) {
              await fetchFromServer(tokenRef.current).catch(() => {});
            }
            return;
          }

          if (pendingOpsRef.current <= 1) {
            if (payload.data) {
              const authoritative = normalizeDb(payload.data);
              dbRef.current = authoritative;
              setDb(authoritative);
            }
            if (payload.history) {
              setHistoryStatus(normalizeHistoryStatus(payload.history));
            }
          }
        } catch {
          syncErrorRef.current?.('Network error saving pipeline changes to database.');
          if (tokenRef.current) {
            await fetchFromServer(tokenRef.current).catch(() => {});
          }
        }
      });
    },
    [enqueue, fetchFromServer]
  );

  const undo = useCallback(async (): Promise<string | null> => {
    const token = tokenRef.current;
    if (!canEditRef.current || !token) return null;

    return enqueue(async () => {
      try {
        const res = await fetch('/api/pipeline/undo', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        const payload = (await res.json().catch(() => ({}))) as PipelineApiResponse;
        if (!res.ok) {
          syncErrorRef.current?.(payload.error || 'Could not undo change.');
          return null;
        }
        if (payload.data) {
          const restored = normalizeDb(payload.data);
          dbRef.current = restored;
          setDb(restored);
        }
        if (payload.history) {
          setHistoryStatus(normalizeHistoryStatus(payload.history));
        }
        return payload.ok && typeof payload.undoneLabel === 'string' ? payload.undoneLabel : null;
      } catch {
        syncErrorRef.current?.('Network error while undoing change.');
        return null;
      }
    });
  }, [enqueue]);

  const undoTo = useCallback(
    async (targetId: number): Promise<{ count: number; label: string } | null> => {
      const token = tokenRef.current;
      if (!canEditRef.current || !token) return null;

      return enqueue(async () => {
        try {
          const isRealId = Number.isInteger(targetId) && targetId > 0;
          const res = await fetch('/api/pipeline/undo', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: isRealId ? JSON.stringify({ targetId }) : undefined,
          });
          const payload = (await res.json().catch(() => ({}))) as PipelineApiResponse;
          if (!res.ok) {
            syncErrorRef.current?.(payload.error || 'Could not undo selected change.');
            return null;
          }
          if (payload.data) {
            const restored = normalizeDb(payload.data);
            dbRef.current = restored;
            setDb(restored);
          }
          if (payload.history) {
            setHistoryStatus(normalizeHistoryStatus(payload.history));
          }
          if (payload.ok && typeof payload.undoneLabel === 'string') {
            return {
              count: typeof payload.undoneCount === 'number' ? payload.undoneCount : 1,
              label: payload.undoneLabel,
            };
          }
          return null;
        } catch {
          syncErrorRef.current?.('Network error while undoing change.');
          return null;
        }
      });
    },
    [enqueue]
  );

  const redo = useCallback(async (): Promise<string | null> => {
    const token = tokenRef.current;
    if (!canEditRef.current || !token) return null;

    return enqueue(async () => {
      try {
        const res = await fetch('/api/pipeline/redo', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        const payload = (await res.json().catch(() => ({}))) as PipelineApiResponse;
        if (!res.ok) {
          syncErrorRef.current?.(payload.error || 'Could not redo change.');
          return null;
        }
        if (payload.data) {
          const restored = normalizeDb(payload.data);
          dbRef.current = restored;
          setDb(restored);
        }
        if (payload.history) {
          setHistoryStatus(normalizeHistoryStatus(payload.history));
        }
        return payload.ok && typeof payload.redoneLabel === 'string' ? payload.redoneLabel : null;
      } catch {
        syncErrorRef.current?.('Network error while redoing change.');
        return null;
      }
    });
  }, [enqueue]);

  // Opportunities CRUD
  const addOpportunity = useCallback(
    (
      input: Omit<Opportunity, 'id' | 'updatedAt'>,
      initialMilestones: Omit<GovMilestone, 'id' | 'opportunityId'>[] = []
    ): Opportunity => {
      const created: Opportunity = {
        ...input,
        id: makeId('opp'),
        updatedAt: getTodayISO(),
      };
      const createdMilestones: GovMilestone[] = initialMilestones.map((ms) => ({
        ...ms,
        id: makeId('ms'),
        opportunityId: created.id,
      }));
      commit(`Create opportunity "${created.title}"`, (prev) => ({
        ...prev,
        opportunities: [created, ...prev.opportunities],
        milestones: [...prev.milestones, ...createdMilestones],
      }));
      return created;
    },
    [commit]
  );

  const updateOpportunity = useCallback(
    (id: string, updates: Partial<Omit<Opportunity, 'id'>>) => {
      commit('Edit opportunity details', (prev) => ({
        ...prev,
        opportunities: prev.opportunities.map((opp) =>
          opp.id === id ? { ...opp, ...updates, updatedAt: getTodayISO() } : opp
        ),
      }));
    },
    [commit]
  );

  const updateOpportunityStage = useCallback(
    (id: string, stage: LifecycleStage) => {
      commit('Change lifecycle stage', (prev) => {
        const target = prev.opportunities.find((o) => o.id === id);
        if (!target || target.stage === stage) return prev;
        return {
          ...prev,
          opportunities: prev.opportunities.map((opp) =>
            opp.id === id ? { ...opp, stage, updatedAt: getTodayISO() } : opp
          ),
        };
      });
    },
    [commit]
  );

  const deleteOpportunity = useCallback(
    (id: string) => {
      commit('Delete opportunity', (prev) => ({
        opportunities: prev.opportunities.filter((o) => o.id !== id),
        milestones: prev.milestones.filter((m) => m.opportunityId !== id),
        activities: prev.activities.filter((a) => a.opportunityId !== id),
        amendments: prev.amendments.filter((am) => am.opportunityId !== id),
        winThemeMatrix: prev.winThemeMatrix.filter((wt) => wt.opportunityId !== id),
      }));
    },
    [commit]
  );

  // Milestones CRUD
  const addMilestone = useCallback(
    (input: Omit<GovMilestone, 'id'>): GovMilestone => {
      const created: GovMilestone = { ...input, id: makeId('ms') };
      commit(`Add milestone "${created.title}"`, (prev) => ({
        ...prev,
        milestones: [...prev.milestones, created],
      }));
      return created;
    },
    [commit]
  );

  const updateMilestone = useCallback(
    (id: string, updates: Partial<Omit<GovMilestone, 'id'>>) => {
      commit('Update government milestone', (prev) => ({
        ...prev,
        milestones: prev.milestones.map((ms) => (ms.id === id ? { ...ms, ...updates } : ms)),
      }));
    },
    [commit]
  );

  const toggleMilestoneComplete = useCallback(
    (id: string) => {
      commit('Toggle milestone status', (prev) => ({
        ...prev,
        milestones: prev.milestones.map((ms) =>
          ms.id === id ? { ...ms, completed: !ms.completed } : ms
        ),
      }));
    },
    [commit]
  );

  const deleteMilestone = useCallback(
    (id: string) => {
      commit('Delete government milestone', (prev) => ({
        ...prev,
        milestones: prev.milestones.filter((ms) => ms.id !== id),
        activities: prev.activities.map((act) =>
          act.linkedMilestoneId === id ? { ...act, linkedMilestoneId: undefined } : act
        ),
      }));
    },
    [commit]
  );

  // Activities CRUD
  const addActivity = useCallback(
    (input: Omit<CaptureActivity, 'id'>): CaptureActivity => {
      const created: CaptureActivity = { ...input, id: makeId('act') };
      commit(`Add activity "${created.title}"`, (prev) => ({
        ...prev,
        activities: [created, ...prev.activities],
      }));
      return created;
    },
    [commit]
  );

  const updateActivity = useCallback(
    (id: string, updates: Partial<Omit<CaptureActivity, 'id'>>) => {
      commit('Edit capture activity', (prev) => ({
        ...prev,
        activities: prev.activities.map((act) => (act.id === id ? { ...act, ...updates } : act)),
      }));
    },
    [commit]
  );

  const setActivityStatus = useCallback(
    (id: string, status: ActivityStatus) => {
      commit('Change activity status', (prev) => {
        const target = prev.activities.find((a) => a.id === id);
        if (!target || target.status === status) return prev;
        return {
          ...prev,
          activities: prev.activities.map((act) => (act.id === id ? { ...act, status } : act)),
        };
      });
    },
    [commit]
  );

  const toggleActivityComplete = useCallback(
    (id: string) => {
      commit('Toggle activity completion', (prev) => ({
        ...prev,
        activities: prev.activities.map((act) =>
          act.id === id
            ? { ...act, status: act.status === 'completed' ? 'in_progress' : 'completed' }
            : act
        ),
      }));
    },
    [commit]
  );

  const deleteActivity = useCallback(
    (id: string) => {
      commit('Delete capture activity', (prev) => ({
        ...prev,
        activities: prev.activities.filter((act) => act.id !== id),
      }));
    },
    [commit]
  );

  const generateCapturePlan = useCallback(
    (opportunityId: string): number => {
      if (!canEditRef.current) return 0;
      const present = dbRef.current;
      const opp = present.opportunities.find((o) => o.id === opportunityId);
      if (!opp) return 0;
      const oppMilestones = present.milestones.filter((m) => m.opportunityId === opportunityId);
      const newDrafts = generateBackwardActivitiesFromMilestones(
        opp,
        oppMilestones,
        present.activities
      );
      if (newDrafts.length === 0) return 0;

      const created: CaptureActivity[] = newDrafts.map((item) => ({
        ...item,
        id: makeId('act'),
      }));

      commit('Auto-generate capture plan', (prev) => ({
        ...prev,
        activities: [...created, ...prev.activities],
      }));

      return created.length;
    },
    [commit]
  );

  // Amendments CRUD
  const addAmendment = useCallback(
    (input: Omit<RfpAmendment, 'id'>): RfpAmendment => {
      const created: RfpAmendment = { ...input, id: makeId('am') };
      commit(`Log Amendment ${input.amendmentNumber}`, (prev) => {
        const nextMilestones = [...prev.milestones];
        nextMilestones.push({
          id: makeId('ms'),
          opportunityId: input.opportunityId,
          title: `Amendment ${input.amendmentNumber} Issued`,
          type: 'amendment_issued',
          stage: 'rfp_amendments',
          date: input.issuedDate,
          sourceReference: `SF-30 Amendment ${input.amendmentNumber}`,
          isConfirmed: true,
          completed: true,
          notes: input.summary,
        });

        const updatedMilestones =
          input.extendedDeadline && input.newDueDate
            ? nextMilestones.map((m) =>
                m.opportunityId === input.opportunityId &&
                m.type === 'proposal_due' &&
                !m.completed
                  ? {
                      ...m,
                      date: input.newDueDate!,
                      sourceReference: `SF-30 Amendment ${input.amendmentNumber}`,
                    }
                  : m
              )
            : nextMilestones;

        return {
          ...prev,
          amendments: [created, ...prev.amendments],
          milestones: updatedMilestones,
        };
      });
      return created;
    },
    [commit]
  );

  const toggleAmendmentAcknowledged = useCallback(
    (id: string) => {
      commit('Toggle SF-30 acknowledgment', (prev) => ({
        ...prev,
        amendments: prev.amendments.map((am) =>
          am.id === id ? { ...am, acknowledged: !am.acknowledged } : am
        ),
      }));
    },
    [commit]
  );

  const deleteAmendment = useCallback(
    (id: string) => {
      commit('Delete RFP amendment', (prev) => ({
        ...prev,
        amendments: prev.amendments.filter((am) => am.id !== id),
      }));
    },
    [commit]
  );

  // Win Theme Matrix CRUD
  const addWinThemeRow = useCallback(
    (input: Omit<WinThemeEntry, 'id'>): WinThemeEntry => {
      const created: WinThemeEntry = { ...input, id: makeId('wt') };
      const shortHot = input.hotButton.trim().slice(0, 42);
      commit(
        shortHot ? `Add win theme "${shortHot}"` : 'Add win theme row',
        (prev) => ({
          ...prev,
          winThemeMatrix: [...prev.winThemeMatrix, created],
        })
      );
      return created;
    },
    [commit]
  );

  const updateWinThemeRow = useCallback(
    (id: string, updates: Partial<Omit<WinThemeEntry, 'id' | 'opportunityId'>>) => {
      commit('Edit win theme matrix row', (prev) => ({
        ...prev,
        winThemeMatrix: prev.winThemeMatrix.map((row) =>
          row.id === id ? { ...row, ...updates } : row
        ),
      }));
    },
    [commit]
  );

  const deleteWinThemeRow = useCallback(
    (id: string) => {
      commit('Delete win theme row', (prev) => ({
        ...prev,
        winThemeMatrix: prev.winThemeMatrix.filter((row) => row.id !== id),
      }));
    },
    [commit]
  );

  const moveWinThemeRow = useCallback(
    (id: string, direction: 'up' | 'down') => {
      commit('Reorder win theme matrix', (prev) => {
        const target = prev.winThemeMatrix.find((r) => r.id === id);
        if (!target) return prev;
        const oppRows = prev.winThemeMatrix.filter(
          (r) => r.opportunityId === target.opportunityId
        );
        const idx = oppRows.findIndex((r) => r.id === id);
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (idx < 0 || swapIdx < 0 || swapIdx >= oppRows.length) return prev;

        const reorderedOpp = [...oppRows];
        const [moved] = reorderedOpp.splice(idx, 1);
        reorderedOpp.splice(swapIdx, 0, moved);

        let oppCursor = 0;
        const nextAll = prev.winThemeMatrix.map((row) =>
          row.opportunityId === target.opportunityId ? reorderedOpp[oppCursor++] : row
        );
        return {
          ...prev,
          winThemeMatrix: nextAll,
        };
      });
    },
    [commit]
  );

  const seedWinThemesFromLegacy = useCallback(
    (opportunityId: string): number => {
      if (!canEditRef.current) return 0;
      const opp = dbRef.current.opportunities.find((o) => o.id === opportunityId);
      if (!opp || opp.winThemes.length === 0) return 0;
      const seeded: WinThemeEntry[] = opp.winThemes
        .map((theme) => theme.trim())
        .filter(Boolean)
        .map((theme) => ({
          id: makeId('wt'),
          opportunityId,
          hotButton: '',
          discriminator: theme,
          quantifiedBenefit: '',
          verifiableProof: '',
          ghostingAngle: '',
        }));
      if (seeded.length === 0) return 0;
      commit(`Import ${seeded.length} existing win themes`, (prev) => ({
        ...prev,
        winThemeMatrix: [...prev.winThemeMatrix, ...seeded],
      }));
      return seeded.length;
    },
    [commit]
  );

  const exportJson = useCallback((): string => {
    return JSON.stringify(db, null, 2);
  }, [db]);

  const importJson = useCallback(
    (jsonText: string): { ok: boolean; error?: string } => {
      if (!canEditRef.current) {
        return { ok: false, error: 'Read-Only accounts cannot import data.' };
      }
      try {
        const parsed = JSON.parse(jsonText) as Partial<GovConDatabase>;
        if (
          !Array.isArray(parsed.opportunities) ||
          !Array.isArray(parsed.milestones) ||
          !Array.isArray(parsed.activities) ||
          !Array.isArray(parsed.amendments)
        ) {
          return { ok: false, error: 'Invalid backup format: missing required collections.' };
        }
        commit('Import pipeline JSON', () => normalizeDb(parsed));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not parse JSON file.' };
      }
    },
    [commit]
  );

  const ingestExcelOpportunities = useCallback(
    (operations: ExcelIngestOperation[]): { added: number; replaced: number } => {
      if (!canEditRef.current || operations.length === 0) {
        return { added: 0, replaced: 0 };
      }

      const today = getTodayISO();
      let addedCount = 0;
      let replacedCount = 0;

      for (const op of operations) {
        if (op.action === 'replace' && op.existingOpportunityId) {
          replacedCount += 1;
        } else if (op.action === 'add') {
          addedCount += 1;
        }
      }

      if (addedCount === 0 && replacedCount === 0) {
        return { added: 0, replaced: 0 };
      }

      const labelParts: string[] = [];
      if (addedCount > 0) labelParts.push(`${addedCount} added`);
      if (replacedCount > 0) labelParts.push(`${replacedCount} replaced`);
      const label = `Excel ingest: ${labelParts.join(', ')}`;

      commit(label, (prev) => {
        const nextOpportunities = [...prev.opportunities];
        const nextMilestones = [...prev.milestones];
        const newlyAdded: Opportunity[] = [];

        for (const op of operations) {
          if (op.action === 'replace' && op.existingOpportunityId) {
            const idx = nextOpportunities.findIndex((o) => o.id === op.existingOpportunityId);
            if (idx >= 0) {
              const existing = nextOpportunities[idx];
              nextOpportunities[idx] = {
                ...op.opportunity,
                id: existing.id,
                winThemes: existing.winThemes,
                updatedAt: today,
              };

              for (const ms of op.initialMilestones) {
                const existingMsIdx = nextMilestones.findIndex(
                  (m) => m.opportunityId === existing.id && m.type === ms.type
                );
                if (existingMsIdx >= 0) {
                  nextMilestones[existingMsIdx] = {
                    ...nextMilestones[existingMsIdx],
                    date: ms.date,
                  };
                } else {
                  nextMilestones.push({
                    ...ms,
                    id: makeId('ms'),
                    opportunityId: existing.id,
                  });
                }
              }
              continue;
            }
          }

          if (op.action === 'add') {
            const created: Opportunity = {
              ...op.opportunity,
              id: makeId('opp'),
              updatedAt: today,
            };
            newlyAdded.push(created);
            for (const ms of op.initialMilestones) {
              nextMilestones.push({
                ...ms,
                id: makeId('ms'),
                opportunityId: created.id,
              });
            }
          }
        }

        return {
          ...prev,
          opportunities: [...newlyAdded, ...nextOpportunities],
          milestones: nextMilestones,
        };
      });

      return { added: addedCount, replaced: replacedCount };
    },
    [commit]
  );

  const resetToSampleData = useCallback(() => {
    commit('Clear pipeline data', () => createEmptyDatabase());
  }, [commit]);

  const canUndo = canEdit && historyStatus.canUndo;
  const canRedo = canEdit && historyStatus.canRedo;
  const undoLabel = canUndo ? historyStatus.undoLabel : null;
  const redoLabel = canRedo ? historyStatus.redoLabel : null;
  const undoStack = canEdit ? historyStatus.undoStack : [];

  return {
    loading,
    opportunities: db.opportunities,
    milestones: db.milestones,
    activities: db.activities,
    amendments: db.amendments,
    winThemeMatrix: db.winThemeMatrix,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    undoStack,
    undo,
    undoTo,
    redo,
    addOpportunity,
    updateOpportunity,
    updateOpportunityStage,
    deleteOpportunity,
    addMilestone,
    updateMilestone,
    toggleMilestoneComplete,
    deleteMilestone,
    addActivity,
    updateActivity,
    setActivityStatus,
    toggleActivityComplete,
    deleteActivity,
    generateCapturePlan,
    addAmendment,
    toggleAmendmentAcknowledged,
    deleteAmendment,
    addWinThemeRow,
    updateWinThemeRow,
    deleteWinThemeRow,
    moveWinThemeRow,
    seedWinThemesFromLegacy,
    exportJson,
    importJson,
    ingestExcelOpportunities,
    resetToSampleData,
  };
}
