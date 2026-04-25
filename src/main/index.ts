import { app, shell, BrowserWindow, ipcMain, safeStorage, dialog } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import Store from 'electron-store'
import { executeGitFlow, type GitDeployParams, type GitFlowResult } from './git.service'
import icon from '../../resources/icon.png?asset'

// ── Secure Store Setup ──────────────────────────────────────
// electron-store persists config to disk.
// We store the GitHub token encrypted via safeStorage (Keychain/DPAPI/libsecret).
const store = new Store<{ encryptedToken?: string }>()

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 720,
    height: 720,
    minWidth: 640,
    minHeight: 460,
    maxWidth: 820,
    show: false,
    autoHideMenuBar: true,
    center: true,
    resizable: true,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 18 },
    backgroundColor: '#131525',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.hubflow')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // ── IPC: Store Token ──────────────────────────────────────
  // Receives plaintext token from renderer → encrypts → stores as Base64
  ipcMain.handle('store-token', async (_event, token: string): Promise<boolean> => {
    try {
      if (!safeStorage.isEncryptionAvailable()) {
        console.error('[HubFlow] safeStorage encryption is not available on this system')
        return false
      }
      const encrypted = safeStorage.encryptString(token)
      store.set('encryptedToken', encrypted.toString('base64'))
      console.log('[HubFlow] Token encrypted and stored successfully')
      return true
    } catch (error) {
      console.error('[HubFlow] Failed to store token:', error)
      return false
    }
  })

  // ── IPC: Get Token ────────────────────────────────────────
  // Reads Base64 from store → decrypts → returns plaintext to renderer
  ipcMain.handle('get-token', async (): Promise<string | null> => {
    try {
      const encryptedBase64 = store.get('encryptedToken')
      if (!encryptedBase64) {
        return null
      }
      if (!safeStorage.isEncryptionAvailable()) {
        console.error('[HubFlow] safeStorage encryption is not available on this system')
        return null
      }
      const decrypted = safeStorage.decryptString(Buffer.from(encryptedBase64, 'base64'))
      return decrypted
    } catch (error) {
      console.error('[HubFlow] Failed to retrieve token:', error)
      return null
    }
  })

  // ── IPC: Delete Token ─────────────────────────────────────
  // Removes the encrypted token from the store
  ipcMain.handle('delete-token', async (): Promise<boolean> => {
    try {
      store.delete('encryptedToken')
      console.log('[HubFlow] Token deleted from store')
      return true
    } catch (error) {
      console.error('[HubFlow] Failed to delete token:', error)
      return false
    }
  })

  // ── IPC: Git Deploy ───────────────────────────────────────
  // Executes the full git init → add → commit → push flow
  ipcMain.handle(
    'git-deploy',
    async (_event, params: GitDeployParams): Promise<GitFlowResult> => {
      console.log('[HubFlow] Starting git deploy for:', params.folderPath)

      // Retrieve decrypted token for git authentication
      let token = ''
      const encryptedBase64 = store.get('encryptedToken') as string | undefined
      if (encryptedBase64 && safeStorage.isEncryptionAvailable()) {
        token = safeStorage.decryptString(Buffer.from(encryptedBase64, 'base64'))
      }
      if (!token) {
        return { success: false, steps: [], error: 'No GitHub token available for authentication' }
      }

      const result = await executeGitFlow({ ...params, token })
      if (result.success) {
        console.log('[HubFlow] Git deploy completed successfully')
      } else {
        console.error('[HubFlow] Git deploy failed:', result.error)
      }
      return result
    }
  )

  // ── IPC: Select Folders ────────────────────────────────────
  // Opens native folder picker dialog (supports multiple selection)
  ipcMain.handle('select-folders', async (): Promise<string[]> => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'multiSelections'],
      title: 'Chọn các folder để deploy'
    })
    if (result.canceled || result.filePaths.length === 0) {
      return []
    }
    return result.filePaths
  })

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
