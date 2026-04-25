import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// ── Drop handler — uses webUtils.getPathForFile() (Electron 29+) ──
let _dropCallback: ((paths: string[]) => void) | null = null

document.addEventListener('DOMContentLoaded', () => {
  document.addEventListener('dragover', (e) => e.preventDefault())
  document.addEventListener('drop', (e) => {
    e.preventDefault()
    const files = e.dataTransfer?.files
    if (!files || files.length === 0) return
    const paths: string[] = []
    for (let i = 0; i < files.length; i++) {
      const filePath = webUtils.getPathForFile(files[i])
      if (filePath) paths.push(filePath)
    }
    console.log('[Preload] Drop paths resolved:', paths)
    if (paths.length > 0 && _dropCallback) {
      _dropCallback(paths)
    }
  })
})

// ── HubFlow API ─────────────────────────────────────────────
// Secure bridge between renderer and main process
const api = {
  /** Encrypt and store a GitHub token via safeStorage */
  storeToken: (token: string): Promise<boolean> => ipcRenderer.invoke('store-token', token),

  /** Retrieve and decrypt the stored GitHub token */
  getToken: (): Promise<string | null> => ipcRenderer.invoke('get-token'),

  /** Delete the stored GitHub token */
  deleteToken: (): Promise<boolean> => ipcRenderer.invoke('delete-token'),

  /** Execute git init → add → commit → push flow */
  gitDeploy: (params: {
    folderPath: string
    repoUrl: string
    commitMessage: string
  }): Promise<{
    success: boolean
    steps: Array<{ step: string; success: boolean; output?: string; error?: string }>
    error?: string
  }> => ipcRenderer.invoke('git-deploy', params),

  /** Open native folder picker dialog (multi-select) */
  selectFolders: (): Promise<string[]> => ipcRenderer.invoke('select-folders'),

  /** Register callback for drag-and-drop file paths (resolved in main world) */
  onFileDrop: (callback: (paths: string[]) => void): void => {
    _dropCallback = callback
  },

  /** Unregister drop callback */
  offFileDrop: (): void => {
    _dropCallback = null
  }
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
