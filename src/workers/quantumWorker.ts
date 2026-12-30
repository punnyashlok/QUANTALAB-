import { sampleOrbitalCloud } from '../quantum/wavefunctions';
import { optimizeGeometry } from '../quantum/forcefield';
import { solveHuckelMO } from '../quantum/hmo';
import { computeH2PotentialCurve } from '../quantum/h2scf';
import type { AtomNode, BondEdge, MoleculeData, QuantumState } from '../types';

export type WorkerRequest =
  | { id: string; task: 'orbital'; state: QuantumState; count: number }
  | { id: string; task: 'optimize'; atoms: AtomNode[]; bonds: BondEdge[]; maxIterations: number }
  | { id: string; task: 'hmo'; molecule: MoleculeData }
  | { id: string; task: 'h2scf'; rMin: number; rMax: number; points: number };

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  const t0 = performance.now();
  try {
    switch (msg.task) {
      case 'orbital': {
        const result = sampleOrbitalCloud(msg.state, msg.count);
        self.postMessage({ id: msg.id, ok: true, result, elapsedMs: performance.now() - t0 });
        break;
      }
      case 'optimize': {
        const result = optimizeGeometry(msg.atoms, msg.bonds, msg.maxIterations);
        self.postMessage({ id: msg.id, ok: true, result, elapsedMs: performance.now() - t0 });
        break;
      }
      case 'hmo': {
        const result = solveHuckelMO(msg.molecule);
        self.postMessage({ id: msg.id, ok: true, result, elapsedMs: performance.now() - t0 });
        break;
      }
      case 'h2scf': {
        const result = computeH2PotentialCurve(msg.rMin, msg.rMax, msg.points);
        self.postMessage({ id: msg.id, ok: true, result, elapsedMs: performance.now() - t0 });
        break;
      }
    }
  } catch (err) {
    self.postMessage({
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Worker computation failed',
      elapsedMs: performance.now() - t0,
    });
  }
};
