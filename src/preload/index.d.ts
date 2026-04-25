import { ElectronAPI } from '@electron-toolkit/preload'

/** Result of a single git step */
interface StepResult {
  step: string
  success: boolean
  output?: string
  error?: string
}

/** Result of the full git deploy flow */
interface GitFlowResult {
  success: boolean
  steps: StepResult[]
  error?: string
}

/** Parameters for git deploy */
interface GitDeployParams {
  folderPath: string
  repoUrl: string
  commitMessage: string
}

/** HubFlow API exposed via contextBridge from preload */
interface HubFlowAPI {
  /** Encrypt and store a GitHub token via safeStorage */
  storeToken: (token: string) => Promise<boolean>
  /** Retrieve and decrypt the stored GitHub token */
  getToken: () => Promise<string | null>
  /** Delete the stored GitHub token */
  deleteToken: () => Promise<boolean>
  /** Execute git init → add → commit → push flow */
  gitDeploy: (params: GitDeployParams) => Promise<GitFlowResult>
  /** Open native folder picker dialog (multi-select) */
  selectFolders: () => Promise<string[]>
  /** Register callback for drag-and-drop file paths */
  onFileDrop: (callback: (paths: string[]) => void) => void
  /** Unregister drop callback */
  offFileDrop: () => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: HubFlowAPI
  }
}
