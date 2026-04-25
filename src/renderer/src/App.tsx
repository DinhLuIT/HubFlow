import { useState, useEffect, useCallback } from 'react'
import { GitHubService } from '@/providers/github.service'
import { slugify } from '@/shared/utils'
import type { GitHubUser } from '@/types/github.types'
import {
  CheckCircle, GitBranch, Zap, Shield, Loader2, KeyRound, LogOut,
  User, FolderUp, Upload, MessageSquare, Rocket, FolderOpen,
  Building2, UserCircle, X, AlertCircle, Copy, ClipboardCheck
} from 'lucide-react'
import { Toaster, toast } from 'sonner'

const githubService = new GitHubService()

type ConnectionState = 'idle' | 'connecting' | 'connected' | 'error'

interface FolderItem {
  path: string
  name: string
  slug: string
  status: 'pending' | 'deploying' | 'success' | 'error'
  repoUrl?: string
  error?: string
}

function App(): React.JSX.Element {
  const [token, setToken] = useState('')
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle')
  const [user, setUser] = useState<GitHubUser | null>(null)
  const [folders, setFolders] = useState<FolderItem[]>([])
  const [commitMessage, setCommitMessage] = useState('')
  const [useOrg, setUseOrg] = useState(() => localStorage.getItem('hubflow-useOrg') === 'true')
  const [orgName, setOrgName] = useState(() => localStorage.getItem('hubflow-orgName') || '')
  const [orgStatus, setOrgStatus] = useState<'idle' | 'validating' | 'valid' | 'invalid'>('idle')
  const [isDeploying, setIsDeploying] = useState(false)

  // Persist org settings to localStorage
  useEffect(() => { localStorage.setItem('hubflow-useOrg', String(useOrg)) }, [useOrg])
  useEffect(() => { localStorage.setItem('hubflow-orgName', orgName) }, [orgName])

  // Validate Organization Name with debounce
  useEffect(() => {
    let active = true

    if (!useOrg || !orgName.trim() || connectionState !== 'connected') {
      setTimeout(() => { if (active) setOrgStatus('idle') }, 0)
      return
    }
    
    setTimeout(() => { if (active) setOrgStatus('validating') }, 0)
    
    const timer = setTimeout(async () => {
      const isValid = await githubService.validateOrganization(orgName)
      if (active) setOrgStatus(isValid ? 'valid' : 'invalid')
    }, 500)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [orgName, useOrg, connectionState])


  // ── Auto-load token on mount ──
  useEffect(() => {
    const autoConnect = async (): Promise<void> => {
      const hasToken = await window.api.getToken()
      if (hasToken) {
        setConnectionState('connecting')
        const ok = await githubService.authenticate()
        if (ok) {
          const profile = await githubService.validateConnection()
          if (profile) { setUser(profile); setConnectionState('connected'); toast.success(`Chào mừng trở lại, ${profile.name || profile.login}!`); return }
        }
        setConnectionState('idle')
      }
    }
    autoConnect()
  }, [])

  const handleConnect = useCallback(async () => {
    if (!token.trim()) { toast.error('Vui lòng nhập GitHub Token'); return }
    setConnectionState('connecting')
    githubService.authenticateWithToken(token)
    const profile = await githubService.validateConnection()
    if (!profile) { setConnectionState('error'); toast.error('Token không hợp lệ'); githubService.disconnect(); setTimeout(() => setConnectionState('idle'), 2000); return }
    const stored = await window.api.storeToken(token)
    if (!stored) { toast.error('Không thể lưu token'); setConnectionState('error'); setTimeout(() => setConnectionState('idle'), 2000); return }
    setUser(profile); setToken(''); setConnectionState('connected'); toast.success('Đã lưu Token bảo mật (Keychain/DPAPI)')
  }, [token])

  const handleDisconnect = useCallback(async () => {
    await window.api.deleteToken(); githubService.disconnect()
    setUser(null); setFolders([]); setCommitMessage(''); setConnectionState('idle'); setIsDeploying(false)
    toast.info('Đã ngắt kết nối')
  }, [])

  const pathToFolderItem = (p: string): FolderItem => {
    const name = p.split('/').pop() || p.split('\\').pop() || p
    return { path: p, name, slug: slugify(name), status: 'pending' }
  }

  const addFolders = useCallback((paths: string[]) => {
    setFolders(prev => {
      const existingPaths = new Set(prev.map(f => f.path))
      const newItems = paths.filter(p => !existingPaths.has(p)).map(pathToFolderItem)
      return [...prev, ...newItems]
    })
  }, [])

  const removeFolder = useCallback((path: string) => {
    setFolders(prev => prev.filter(f => f.path !== path))
  }, [])

  const handleBrowse = useCallback(async () => {
    const paths = await window.api.selectFolders()
    if (paths.length > 0) addFolders(paths)
  }, [addFolders])

  // ── Drag-and-drop: paths resolved in preload (main world) ──
  const [isDragOver, setIsDragOver] = useState(false)

  useEffect(() => {
    window.api.onFileDrop((paths) => {
      console.log('[HubFlow] Received drop paths from preload:', paths)
      addFolders(paths)
    })
    return () => { window.api.offFileDrop() }
  }, [addFolders])

  const repoOwner = useOrg ? orgName.trim() : (user?.login ?? '')

  // ── Deploy All ──
  const handleDeployAll = useCallback(async () => {
    if (!user || folders.length === 0) return
    if (useOrg && !orgName.trim()) { toast.error('Vui lòng nhập tên Organization'); return }
    const pendingFolders = folders.filter(f => f.status === 'pending' || f.status === 'error')
    if (pendingFolders.length === 0) { toast.info('Không có folder nào cần deploy'); return }

    setIsDeploying(true)
    const msg = commitMessage.trim() || 'init'

    for (const folder of pendingFolders) {
      if (!folder.slug) { setFolders(p => p.map(f => f.path === folder.path ? { ...f, status: 'error', error: 'Tên folder không hợp lệ' } : f)); continue }

      setFolders(p => p.map(f => f.path === folder.path ? { ...f, status: 'deploying' } : f))
      toast.loading(`Đang deploy: ${folder.name}...`, { id: folder.path })

      try {
        const repo = await githubService.createRepo({ name: folder.slug, description: `HubFlow — ${folder.name}`, isPrivate: false, autoInit: false, org: useOrg ? orgName.trim() : undefined })
        if (!repo) { setFolders(p => p.map(f => f.path === folder.path ? { ...f, status: 'error', error: 'Không thể tạo repo (có thể đã tồn tại)' } : f)); toast.error(`${folder.name}: Không thể tạo repo`, { id: folder.path }); continue }

        const result = await window.api.gitDeploy({ folderPath: folder.path, repoUrl: repo.clone_url, commitMessage: msg })
        if (result.success) {
          setFolders(p => p.map(f => f.path === folder.path ? { ...f, status: 'success', repoUrl: repo.html_url } : f))
          toast.success(`${folder.name}: Thành công! ✅`, { id: folder.path })
        } else {
          setFolders(p => p.map(f => f.path === folder.path ? { ...f, status: 'error', error: result.error } : f))
          toast.error(`${folder.name}: ${result.error}`, { id: folder.path })
        }
      } catch (err) {
        const error = err as Error
        setFolders(p => p.map(f => f.path === folder.path ? { ...f, status: 'error', error: error.message } : f))
        toast.error(`${folder.name}: ${error.message}`, { id: folder.path })
      }
    }
    setIsDeploying(false)
    const successCount = folders.filter(f => f.status === 'success').length + pendingFolders.filter(f => f.status !== 'error').length
    toast.success(`Hoàn tất! ${successCount}/${pendingFolders.length} folders đã deploy`)
  }, [user, folders, commitMessage, useOrg, orgName])

  return (
    <div className="min-h-screen bg-brand-bg-main flex items-center justify-center p-6 font-sans">
      <Toaster position="top-center" toastOptions={{ style: { background: '#F5F4E8', border: '1px solid rgba(153,27,27,0.1)', color: '#2D2926' } }} />

      <div className="bg-brand-bg-surface border border-brand-red/10 rounded-2xl shadow-lg max-w-xl w-full p-8 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 w-52 h-52 bg-brand-red/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-40 h-40 bg-brand-red-vibrant/5 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="relative flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-brand-red rounded-xl flex items-center justify-center shadow-md flex-shrink-0">
            <GitBranch className="w-5 h-5 text-brand-bg-main" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-brand-red tracking-tight">HubFlow</h1>
            <p className="text-[10px] text-brand-text-muted uppercase tracking-widest">Git Automation Engine</p>
          </div>
        </div>
        <div className="relative w-full h-px bg-gradient-to-r from-transparent via-brand-red/20 to-transparent mb-6" />

        {connectionState === 'connected' && user ? (
          <div className="relative space-y-5 animate-fade-in">
            {/* Connected Header */}
            <div className="flex items-center gap-3 p-3 rounded-xl bg-brand-bg-main border border-brand-green/20">
              {user.avatar_url ? <img src={user.avatar_url} alt={user.login} className="w-9 h-9 rounded-full border-2 border-brand-green/30" /> : <div className="w-9 h-9 rounded-full bg-brand-red/10 flex items-center justify-center"><User className="w-5 h-5 text-brand-red" /></div>}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-brand-text truncate">{user.name || user.login}</p>
                <p className="text-[10px] text-brand-text-muted">@{user.login}</p>
              </div>
              <span className="w-1.5 h-1.5 rounded-full bg-brand-green animate-pulse-dot" />
              <span className="text-[10px] font-medium text-brand-green">Online</span>
              <button onClick={handleDisconnect} className="p-1.5 rounded-lg text-brand-text-muted hover:text-brand-red-vibrant hover:bg-brand-red-vibrant/5 transition-colors cursor-pointer" title="Ngắt kết nối"><LogOut className="w-3.5 h-3.5" /></button>
            </div>

            {/* Config Panel */}
            <div className="p-4 rounded-xl bg-brand-bg-surface border border-brand-red/5 space-y-4">
              <p className="text-xs font-semibold text-brand-text uppercase tracking-wider">Thiết lập nộp bài</p>
              <div className="flex items-center gap-2">
                <button onClick={() => setUseOrg(false)} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-200 cursor-pointer ${!useOrg ? 'bg-brand-red text-brand-bg-main shadow-sm' : 'bg-brand-bg-main text-brand-text-muted hover:text-brand-text border border-brand-red/10'}`}><UserCircle className="w-3.5 h-3.5" />Tài khoản cá nhân</button>
                <button onClick={() => setUseOrg(true)} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-200 cursor-pointer ${useOrg ? 'bg-brand-red text-brand-bg-main shadow-sm' : 'bg-brand-bg-main text-brand-text-muted hover:text-brand-text border border-brand-red/10'}`}><Building2 className="w-3.5 h-3.5" />Organization</button>
              </div>
              {useOrg && (
                <div className="space-y-1.5 animate-fade-in">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-brand-text" htmlFor="org-input"><Building2 className="w-3 h-3 text-brand-red/60" />Tên Organization</label>
                  <div className="relative">
                    <input id="org-input" type="text" value={orgName} onChange={e => setOrgName(e.target.value)} placeholder="Ví dụ: re-java-web-application-dinhlnd" className={`w-full pl-3 pr-9 py-2 rounded-lg border bg-brand-bg-main text-brand-text text-xs placeholder:text-brand-text-muted/50 outline-none transition-all duration-200 ${orgStatus === 'invalid' ? 'border-red-500/50 focus:border-red-500 focus:ring-2 focus:ring-red-500/20' : orgStatus === 'valid' ? 'border-brand-green/50 focus:border-brand-green focus:ring-2 focus:ring-brand-green/20' : 'border-brand-red/10 focus:border-brand-red/30 focus:ring-2 focus:ring-brand-red/10'}`} />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center justify-center">
                      {orgStatus === 'validating' && <Loader2 className="w-3.5 h-3.5 text-brand-text-muted animate-spin" />}
                      {orgStatus === 'valid' && <CheckCircle className="w-3.5 h-3.5 text-brand-green" title="Organization hợp lệ" />}
                      {orgStatus === 'invalid' && <AlertCircle className="w-3.5 h-3.5 text-red-500" title="Organization không tồn tại" />}
                    </div>
                  </div>
                </div>
              )}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-brand-text" htmlFor="commit-input"><MessageSquare className="w-3 h-3 text-brand-red/60" />Nội dung Commit</label>
                <input id="commit-input" type="text" value={commitMessage} onChange={e => setCommitMessage(e.target.value)} placeholder='Mặc định: "init"' className="w-full px-3 py-2 rounded-lg border border-brand-red/10 bg-brand-bg-main text-brand-text text-xs placeholder:text-brand-text-muted/50 outline-none focus:border-brand-red/30 focus:ring-2 focus:ring-brand-red/10" />
              </div>
            </div>

            {/* DropZone — visual drag feedback only, paths resolved in preload */}
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragOver(true) }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={() => setIsDragOver(false)}
              onClick={handleBrowse}
              className={`relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed cursor-pointer transition-all duration-300 ${
                isDragOver
                  ? 'border-brand-red bg-brand-red/5 animate-glow-pulse'
                  : 'border-brand-red/20 bg-brand-bg-main hover:border-brand-red/40 hover:bg-brand-red/[0.02]'
              }`}
            >
              <FolderUp className={`w-7 h-7 ${isDragOver ? 'text-brand-red' : 'text-brand-red/40'}`} />
              <p className="text-sm font-medium text-brand-text">{isDragOver ? 'Thả folder ở đây!' : 'Kéo thả hoặc nhấn để chọn folder'}</p>
              <p className="text-[10px] text-brand-text-muted">Hỗ trợ chọn nhiều folder cùng lúc</p>
            </div>

            {/* Folder Queue */}
            {folders.length > 0 && (
              <div className="space-y-2 animate-fade-in">
                <p className="text-xs font-semibold text-brand-text">{folders.length} folder đã chọn</p>
                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                  {folders.map(f => (
                    <div key={f.path} className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${f.status === 'success' ? 'bg-brand-green-soft/30 border-brand-green/20' : f.status === 'error' ? 'bg-red-50 border-red-200' : f.status === 'deploying' ? 'bg-brand-amber-soft/30 border-brand-amber/20' : 'bg-brand-bg-main border-brand-red/5'}`}>
                      {f.status === 'deploying' && <Loader2 className="w-3.5 h-3.5 text-brand-amber animate-spin flex-shrink-0" />}
                      {f.status === 'success' && <CheckCircle className="w-3.5 h-3.5 text-brand-green flex-shrink-0" />}
                      {f.status === 'error' && <AlertCircle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />}
                      {f.status === 'pending' && <FolderOpen className="w-3.5 h-3.5 text-brand-red/40 flex-shrink-0" />}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-brand-text truncate">{f.name}</p>
                        <p className="text-[10px] text-brand-text-muted truncate">
                          {f.status === 'success' && f.repoUrl ? (
                            <a href={f.repoUrl} target="_blank" rel="noreferrer" className="hover:underline hover:text-brand-green transition-colors" onClick={e => e.stopPropagation()}>
                              {f.repoUrl}
                            </a>
                          ) : repoOwner ? `github.com/${repoOwner}/${f.slug}` : f.slug}
                          {f.status === 'error' && f.error && <span className="text-red-500 ml-1">— {f.error}</span>}
                        </p>
                      </div>
                      {f.status === 'success' && f.repoUrl && <CopyLinkButton url={f.repoUrl} />}
                      {(f.status === 'pending' || f.status === 'error') && !isDeploying && <button onClick={() => removeFolder(f.path)} className="p-0.5 text-brand-text-muted hover:text-brand-red-vibrant cursor-pointer"><X className="w-3.5 h-3.5" /></button>}
                    </div>
                  ))}
                </div>

              </div>
            )}

            {/* Deploy All Button */}
            {folders.some(f => f.status === 'pending' || f.status === 'error') && (
              <button onClick={handleDeployAll} disabled={isDeploying || (useOrg && (!orgName.trim() || orgStatus !== 'valid'))} className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-red text-brand-bg-main text-sm font-semibold transition-all duration-200 hover:bg-brand-red-vibrant active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed shadow-md hover:shadow-lg cursor-pointer animate-fade-in">
                {isDeploying ? <><Loader2 className="w-4 h-4 animate-spin" />Đang deploy...</> : <><Rocket className="w-4 h-4" />Deploy tất cả ({folders.filter(f => f.status === 'pending' || f.status === 'error').length} folders)</>}
              </button>
            )}
          </div>
        ) : (
          <div className="relative space-y-4 text-left animate-fade-in">
            <label className="block text-sm font-medium text-brand-text" htmlFor="token-input"><div className="flex items-center gap-2 mb-2"><KeyRound className="w-4 h-4 text-brand-red/60" />GitHub Personal Access Token</div></label>
            <input id="token-input" type="password" value={token} onChange={e => setToken(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleConnect()} placeholder="ghp_xxxxxxxxxxxxxxxxxxxx" disabled={connectionState === 'connecting'} className={`w-full px-4 py-3 rounded-xl border bg-brand-bg-main text-brand-text text-sm placeholder:text-brand-text-muted/50 outline-none transition-all duration-200 ${connectionState === 'error' ? 'border-brand-red-vibrant/50 ring-2 ring-brand-red-vibrant/20' : 'border-brand-red/10 focus:border-brand-red/30 focus:ring-2 focus:ring-brand-red/10'} disabled:opacity-50`} />
            <button onClick={handleConnect} disabled={connectionState === 'connecting' || !token.trim()} className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-red text-brand-bg-main text-sm font-semibold transition-all duration-200 hover:bg-brand-red-vibrant active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg cursor-pointer">
              {connectionState === 'connecting' ? <><Loader2 className="w-4 h-4 animate-spin" />Đang kết nối...</> : <><Shield className="w-4 h-4" />Kết nối & Lưu bảo mật</>}
            </button>
            {connectionState === 'error' && <p className="text-xs text-brand-red-vibrant text-center animate-fade-in">Token không hợp lệ. Vui lòng kiểm tra lại.</p>}
          </div>
        )}

        <div className="relative w-full h-px bg-gradient-to-r from-transparent via-brand-red/20 to-transparent my-6" />
        <div className="relative space-y-2.5">
          <StatusItem icon={<Zap className="w-3.5 h-3.5" />} label="Octokit Engine" status="Active" active />
          <StatusItem icon={<Shield className="w-3.5 h-3.5" />} label="Secure Storage" status={connectionState === 'connected' ? 'Encrypted' : 'Ready'} active={connectionState === 'connected'} />
          <StatusItem icon={<Upload className="w-3.5 h-3.5" />} label="Git Deploy" status={isDeploying ? 'In Progress' : folders.some(f => f.status === 'success') ? 'Complete' : 'Ready'} active={folders.some(f => f.status === 'success')} />
        </div>
        <p className="relative mt-6 text-[10px] text-brand-text-muted text-center">HubFlow — GitHub Automation Tool</p>
      </div>
    </div>
  )
}

function StatusItem({ icon, label, status, active }: { icon: React.ReactNode; label: string; status: string; active: boolean }): React.JSX.Element {
  return (
    <div className="flex items-center justify-between text-xs">
      <div className="flex items-center gap-2 text-brand-text"><span className="text-brand-red/60">{icon}</span>{label}</div>
      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${active ? 'bg-brand-red/10 text-brand-red' : 'bg-brand-text-muted/10 text-brand-text-muted'}`}>{status}</span>
    </div>
  )
}

// ── Copy Link Button (per folder) ────────────────────────────
function CopyLinkButton({ url }: { url: string }): React.JSX.Element {
  const [copied, setCopied] = useState(false)

  const handleCopy = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      toast.success('Đã copy link!')
      setTimeout(() => setCopied(false), 2000)
    })
  }, [url])

  return (
    <button
      onClick={handleCopy}
      className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-all duration-200 cursor-pointer flex-shrink-0 ${
        copied
          ? 'bg-brand-green/10 text-brand-green'
          : 'bg-brand-bg-main text-brand-text-muted hover:text-brand-green hover:bg-brand-green/5 border border-brand-green/20'
      }`}
      title={url}
    >
      {copied ? <ClipboardCheck className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      {copied ? 'Copied!' : 'Copy'}
    </button>
  )
}



export default App
