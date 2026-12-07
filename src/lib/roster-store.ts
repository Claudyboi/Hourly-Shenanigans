import { useState, useEffect, useSyncExternalStore } from 'react';
import Papa from 'papaparse';
import { embeddedRoster, embeddedIdRoster } from './roster';

export interface RosterEntry {
  id: string;
  name: string;
  email: string;
  role: string;
  task: string;
  raw?: Record<string, any>;
}

export interface RosterState {
  entries: RosterEntry[];
  source: 'custom' | 'default';
  fileName?: string;
  uploadedAt?: string;
  detectedColumns?: {
    emailCol?: string;
    nameCol?: string;
    idCol?: string;
    roleCol?: string;
    taskCol?: string;
  };
}

const STORAGE_KEY = 'hourly_shenanigans_roster_cache_v1';
const ROSTER_EVENT = 'hourly_shenanigans_roster_updated';

// Build the default embedded roster dataset
function buildDefaultRoster(): RosterEntry[] {
  // Invert embeddedIdRoster to map Name -> ID
  const nameToId = new Map<string, string>();
  for (const [id, name] of Object.entries(embeddedIdRoster)) {
    nameToId.set(name.toLowerCase().trim(), id);
  }

  const defaultEntries: RosterEntry[] = [];
  const processedEmails = new Set<string>();

  for (const [rawEmail, name] of Object.entries(embeddedRoster)) {
    const email = rawEmail.toLowerCase().trim();
    processedEmails.add(email);
    const id = nameToId.get(name.toLowerCase().trim()) || '';
    defaultEntries.push({
      id,
      name,
      email,
      role: 'Agent',
      task: 'General Support'
    });
  }

  return defaultEntries;
}

const defaultRosterEntries = buildDefaultRoster();

// In-memory cache
let currentRosterState: RosterState = loadInitialState();

function loadInitialState(): RosterState {
  if (typeof window === 'undefined') {
    return {
      entries: defaultRosterEntries,
      source: 'default'
    };
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed.entries) && parsed.entries.length > 0) {
        return {
          entries: parsed.entries,
          source: parsed.source || 'custom',
          fileName: parsed.fileName,
          uploadedAt: parsed.uploadedAt,
          detectedColumns: parsed.detectedColumns
        };
      }
    }
  } catch (err) {
    console.error('Failed to load roster from localStorage:', err);
  }

  return {
    entries: defaultRosterEntries,
    source: 'default'
  };
}

function notifySubscribers() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ROSTER_EVENT));
  }
}

/**
 * Parses an uploaded Roster CSV and updates the global store and localStorage
 */
export async function parseAndSaveRosterCSV(file: File): Promise<{
  success: boolean;
  count: number;
  error?: string;
  detectedColumns?: RosterState['detectedColumns'];
}> {
  try {
    const content = typeof file.text === 'function' ? await file.text() : file;
    
    return new Promise((resolve, reject) => {
      Papa.parse(content as any, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const rawRows = results.data as Record<string, any>[];
          if (!rawRows || rawRows.length === 0) {
            resolve({ success: false, count: 0, error: 'CSV file is empty or has no data rows.' });
            return;
          }

          const sampleKeys = Object.keys(rawRows[0] || {});
          
          // Detect relevant columns flexibly
          const emailCol = sampleKeys.find(k => {
            const l = k.trim().toLowerCase();
            return l === 'flex email' || l === 'email' || l.includes('flex email') || l.includes('email');
          });

          const nameCol = sampleKeys.find(k => {
            const l = k.trim().toLowerCase();
            return l === 'employee' || l === 'name' || l === 'agent name' || l === 'full name' || l === 'employee name';
          });

          const idCol = sampleKeys.find(k => {
            const l = k.trim().toLowerCase();
            return l === 'employee number' || l === 'emp id' || l === 'id' || l === 'emp no' || l === 'employee id';
          });

          const roleCol = sampleKeys.find(k => {
            const l = k.trim().toLowerCase();
            return l === 'position' || l === 'role' || l === 'job title' || l === 'title';
          });

          const taskCol = sampleKeys.find(k => {
            const l = k.trim().toLowerCase();
            return l === 'specialty 1' || l === 'specialty' || l === 'task' || l === 'team' || l.includes('specialty');
          });

          if (!emailCol && !nameCol && !idCol) {
            resolve({
              success: false,
              count: 0,
              error: 'Could not detect an Email, Name, or Employee ID column in the CSV.'
            });
            return;
          }

          const detectedColumns = {
            emailCol,
            nameCol,
            idCol,
            roleCol,
            taskCol
          };

          const entries: RosterEntry[] = [];
          for (const row of rawRows) {
            const rawEmail = emailCol ? String(row[emailCol] || '').toLowerCase().trim() : '';
            const rawName = nameCol ? String(row[nameCol] || '').trim() : '';
            const rawId = idCol ? String(row[idCol] || '').trim() : '';
            const role = roleCol ? String(row[roleCol] || '').trim() : '';
            const task = taskCol ? String(row[taskCol] || '').trim() : '';

            // Require at least email or name or ID
            if (!rawEmail && !rawName && !rawId) continue;

            entries.push({
              id: rawId,
              name: rawName,
              email: rawEmail,
              role,
              task,
              raw: row
            });
          }

          if (entries.length === 0) {
            resolve({ success: false, count: 0, error: 'No valid roster entries could be extracted.' });
            return;
          }

          const newState: RosterState = {
            entries,
            source: 'custom',
            fileName: file.name,
            uploadedAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            detectedColumns
          };

          try {
            if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(newState));
            }
          } catch (e) {
            console.warn('Storage quota exceeded, keeping roster in memory only:', e);
          }

          currentRosterState = newState;
          notifySubscribers();

          resolve({
            success: true,
            count: entries.length,
            detectedColumns
          });
        },
        error: (err) => {
          resolve({ success: false, count: 0, error: err.message });
        }
      });
    });
  } catch (err: any) {
    return { success: false, count: 0, error: err.message };
  }
}

/**
 * Resets the active roster back to the default embedded roster
 */
export function resetRosterToDefault(): void {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch (e) {
    console.error('Error clearing localStorage:', e);
  }

  currentRosterState = {
    entries: defaultRosterEntries,
    source: 'default'
  };
  notifySubscribers();
}

/**
 * Retrieves the current roster state synchronously
 */
export function getActiveRosterState(): RosterState {
  return currentRosterState;
}

/**
 * Returns pre-indexed lookup maps for instant querying
 */
export function getRosterLookupMaps(entries: RosterEntry[] = currentRosterState.entries) {
  // email -> { role, task, name, id }
  const emailMap = new Map<string, { role: string; task: string; name: string; id: string }>();
  // email -> name
  const emailToName = new Map<string, string>();
  // id -> name
  const idToName = new Map<string, string>();

  for (const entry of entries) {
    const email = entry.email.toLowerCase().trim();
    if (email) {
      emailMap.set(email, {
        role: entry.role,
        task: entry.task,
        name: entry.name,
        id: entry.id
      });
      if (entry.name) {
        emailToName.set(email, entry.name);
      }
    }

    if (entry.id && entry.name) {
      idToName.set(entry.id.trim(), entry.name);
    }
  }

  // Also include fallback entries from embedded rosters if missing
  for (const [email, name] of Object.entries(embeddedRoster)) {
    const e = email.toLowerCase().trim();
    if (!emailToName.has(e)) {
      emailToName.set(e, name);
    }
    if (!emailMap.has(e)) {
      emailMap.set(e, { role: '', task: '', name, id: '' });
    }
  }

  for (const [id, name] of Object.entries(embeddedIdRoster)) {
    if (!idToName.has(id.trim())) {
      idToName.set(id.trim(), name);
    }
  }

  return { emailMap, emailToName, idToName };
}

/**
 * React hook to access and subscribe to the reactive Roster state
 */
export function useRoster() {
  const [state, setState] = useState<RosterState>(currentRosterState);

  useEffect(() => {
    const handleUpdate = () => {
      setState({ ...currentRosterState });
    };

    window.addEventListener(ROSTER_EVENT, handleUpdate);
    return () => {
      window.removeEventListener(ROSTER_EVENT, handleUpdate);
    };
  }, []);

  const lookupMaps = getRosterLookupMaps(state.entries);

  return {
    state,
    entries: state.entries,
    isCustom: state.source === 'custom',
    fileName: state.fileName,
    uploadedAt: state.uploadedAt,
    detectedColumns: state.detectedColumns,
    totalCount: state.entries.length,
    lookupMaps,
    parseAndSaveRosterCSV,
    resetRosterToDefault
  };
}
