/**
 * Git Service
 * ───────────
 * Handles local Git operations (clone, commit, push, etc.)
 * via Electron's main process IPC bridge.
 * Will be implemented in Phase 3+.
 */

export class GitService {
  /** Check if Git CLI is available on the system */
  static isAvailable(): boolean {
    // TODO: Implement via IPC to main process
    return false
  }
}

export default GitService
