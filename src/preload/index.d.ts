import { ElectronAPI } from '@electron-toolkit/preload'

/** HubFlow API exposed via contextBridge from preload */
interface HubFlowAPI {
  /** Encrypt and store a GitHub token via safeStorage */
  storeToken: (token: string) => Promise<boolean>
  /** Retrieve and decrypt the stored GitHub token */
  getToken: () => Promise<string | null>
  /** Delete the stored GitHub token */
  deleteToken: () => Promise<boolean>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: HubFlowAPI
  }
}
