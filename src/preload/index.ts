import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// ── HubFlow API ─────────────────────────────────────────────
// Secure bridge between renderer and main process for token management
const api = {
  /** Encrypt and store a GitHub token via safeStorage */
  storeToken: (token: string): Promise<boolean> => ipcRenderer.invoke('store-token', token),

  /** Retrieve and decrypt the stored GitHub token */
  getToken: (): Promise<string | null> => ipcRenderer.invoke('get-token'),

  /** Delete the stored GitHub token */
  deleteToken: (): Promise<boolean> => ipcRenderer.invoke('delete-token')
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
