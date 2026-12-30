import type { MoleculeData } from '../types';

export interface CalculationAuditRecord {
  id: string;
  title: string;
  method: string;
  softwareVersion: string;
  constantsVersion: string;
  inputSummary: string;
  outputSummary: string;
  tolerance: string;
  warnings: string[];
  elapsedMs: number;
  timestamp: number;
}

export interface LearningProgressRecord {
  completedLessons: string[];
  quizScores: Record<string, number>;
  updatedAt: number;
}

const DB_NAME = 'quantumverse_db_v1';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('audits')) {
        db.createObjectStore('audits', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function idbGetProjects(): Promise<MoleculeData[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('projects', 'readonly');
      const req = tx.objectStore('projects').getAll();
      req.onsuccess = () => {
        const list = (req.result as MoleculeData[]).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function idbSaveProject(mol: MoleculeData): Promise<MoleculeData[]> {
  const next: MoleculeData = {
    ...mol,
    id: mol.isCustom ? mol.id : `proj-${Date.now()}`,
    isCustom: true,
    updatedAt: Date.now(),
  };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('projects', 'readwrite');
      tx.objectStore('projects').put(next);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage error gracefully
  }
  return idbGetProjects();
}

export async function idbDeleteProject(id: string): Promise<MoleculeData[]> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('projects', 'readwrite');
      tx.objectStore('projects').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
  return idbGetProjects();
}

export async function idbGetAudits(): Promise<CalculationAuditRecord[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('audits', 'readonly');
      const req = tx.objectStore('audits').getAll();
      req.onsuccess = () => {
        const list = (req.result as CalculationAuditRecord[]).sort((a, b) => b.timestamp - a.timestamp);
        resolve(list.slice(0, 80));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function idbAddAudit(record: CalculationAuditRecord): Promise<CalculationAuditRecord[]> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('audits', 'readwrite');
      tx.objectStore('audits').put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
  return idbGetAudits();
}

export async function idbClearAudits(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('audits', 'readwrite');
      tx.objectStore('audits').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function idbGetProgress(): Promise<LearningProgressRecord> {
  const fallback: LearningProgressRecord = { completedLessons: [], quizScores: {}, updatedAt: 0 };
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction('meta', 'readonly');
      const req = tx.objectStore('meta').get('learning_progress');
      req.onsuccess = () => {
        const row = req.result as { key: string; value: LearningProgressRecord } | undefined;
        resolve(row?.value || fallback);
      };
      req.onerror = () => resolve(fallback);
    });
  } catch {
    return fallback;
  }
}

export async function idbSaveProgress(progress: LearningProgressRecord): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('meta', 'readwrite');
      tx.objectStore('meta').put({ key: 'learning_progress', value: { ...progress, updatedAt: Date.now() } });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function estimateStorageUsage(): Promise<{ usedKb: number; quotaMb: number | null }> {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usedKb: Math.round((est.usage || 0) / 1024),
        quotaMb: est.quota ? Math.round(est.quota / (1024 * 1024)) : null,
      };
    }
  } catch {
    // Ignore
  }
  return { usedKb: 0, quotaMb: null };
}
