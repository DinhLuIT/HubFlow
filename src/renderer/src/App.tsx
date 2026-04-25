import { useState, useEffect, useCallback, useRef } from 'react'
import { GitHubService } from '@/providers/github.service'
import { slugify } from '@/shared/utils'
import type { GitHubUser, GitHubRepo } from '@/types/github.types'
import {
  CheckCircle, Zap, Shield, Loader2, KeyRound, LogOut,
  User, FolderUp, Upload, MessageSquare, Rocket, FolderOpen,
  Building2, UserCircle, X, AlertCircle, Copy, ClipboardCheck,
  List, ChevronLeft, ChevronRight, ExternalLink, Lock, Globe
} from 'lucide-react'
import { Toaster, toast } from 'sonner'
import hubflowLogo from '@/assets/hubflow-icon.png'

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
  const [showRepos, setShowRepos] = useState(false)
  const [repoList, setRepoList] = useState<GitHubRepo[]>([])
  const [repoPage, setRepoPage] = useState(1)
  const [repoHasMore, setRepoHasMore] = useState(false)
  const [repoLoading, setRepoLoading] = useState(false)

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
  const hasAutoConnected = useRef(false)
  useEffect(() => {
    if (hasAutoConnected.current) return
    hasAutoConnected.current = true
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
    <div className="h-screen bg-gradient-to-b from-brand-bg-surface to-brand-bg-main flex flex-col font-sans antialiased overflow-hidden">
      <Toaster position="top-center" toastOptions={{
        style: { background: '#1B1D33', border: '1px solid #2A2D4A', color: '#E8E8F0', fontFamily: 'Inter, sans-serif', fontSize: '13px' },
        classNames: {
          success: 'border-l-4 !border-l-emerald-400',
          error: 'border-l-4 !border-l-rose-400',
          info: 'border-l-4 !border-l-indigo-400',
        }
      }} />

      {/* macOS draggable title bar region */}
      <div className="h-11 flex-shrink-0" style={{ WebkitAppRegion: 'drag' } as React.CSSProperties} />

      <div className="flex-1 overflow-y-auto px-6 py-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>

        {/* Header */}
        <div className="relative flex items-center gap-3.5 mb-5">
          <img src={hubflowLogo} alt="HubFlow" className="w-11 h-11 object-contain flex-shrink-0" />
          <div className="flex-1">
            <h1 className="text-lg font-bold text-brand-text tracking-tight">HubFlow</h1>
            <p className="text-[11px] text-brand-text-muted">Developer Workflow Platform</p>
          </div>
        </div>
        <div className="w-full h-px bg-gradient-to-r from-brand-primary/10 via-brand-border to-brand-primary/10 mb-5" />

        {connectionState === 'connected' && user ? (
          <div className="relative space-y-5 animate-fade-in">
            {/* Connected Header */}
            <div className="flex items-center gap-3 p-3 rounded-xl bg-brand-bg-elevated/50 border border-brand-border">
              {user.avatar_url ? <img src={user.avatar_url} alt={user.login} className="w-9 h-9 rounded-full ring-2 ring-brand-green/30 ring-offset-2 ring-offset-brand-bg-surface" /> : <div className="w-9 h-9 rounded-full bg-brand-primary/10 flex items-center justify-center"><User className="w-5 h-5 text-brand-primary" /></div>}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-brand-text truncate">{user.name || user.login}</p>
                <p className="text-[11px] text-brand-text-muted">@{user.login}</p>
              </div>
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-brand-green-soft border border-brand-green/20">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-green animate-pulse-dot" />
                <span className="text-[10px] font-semibold text-brand-green">Online</span>
              </div>
              <button onClick={handleDisconnect} className="p-1.5 rounded-lg text-brand-text-muted hover:text-brand-danger hover:bg-brand-danger/10 transition-all duration-150 cursor-pointer" title="Ngắt kết nối"><LogOut className="w-3.5 h-3.5" /></button>
            </div>

            {/* Config Panel */}
            <div className="p-4 rounded-xl bg-brand-bg-elevated/30 border border-brand-border space-y-4">
              <p className="text-xs font-semibold text-brand-text-subtle tracking-wide">Thiết lập nộp bài</p>
              <div className="flex items-center gap-2">
                <button onClick={() => { setUseOrg(false); setShowRepos(false) }} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-all duration-200 cursor-pointer ${!useOrg ? 'bg-brand-primary text-white shadow-lg shadow-brand-primary/25' : 'bg-brand-bg-surface text-brand-text-muted hover:text-brand-text border border-brand-border hover:border-brand-primary/30'}`}><UserCircle className="w-3.5 h-3.5" />Tài khoản cá nhân</button>
                <button onClick={() => { setUseOrg(true); setShowRepos(false) }} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-all duration-200 cursor-pointer ${useOrg ? 'bg-brand-primary text-white shadow-lg shadow-brand-primary/25' : 'bg-brand-bg-surface text-brand-text-muted hover:text-brand-text border border-brand-border hover:border-brand-primary/30'}`}><Building2 className="w-3.5 h-3.5" />Organization</button>
              </div>
              {useOrg && (
                <div className="space-y-2 animate-fade-in">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-brand-text-subtle" htmlFor="org-input"><Building2 className="w-3 h-3 text-brand-primary/60" />Tên Organization</label>
                  <div className="relative">
                    <input id="org-input" type="text" value={orgName} onChange={e => { setOrgName(e.target.value); setShowRepos(false) }} placeholder="Ví dụ: re-java-web-application-dinhlnd" className={`w-full pl-3 pr-9 py-2.5 rounded-lg border bg-brand-bg-main text-brand-text text-xs placeholder:text-brand-text-muted/40 outline-none transition-all duration-200 ${orgStatus === 'invalid' ? 'border-brand-danger/50 focus:border-brand-danger focus:ring-2 focus:ring-brand-danger/15' : orgStatus === 'valid' ? 'border-brand-green/50 focus:border-brand-green focus:ring-2 focus:ring-brand-green/15' : 'border-brand-border focus:border-brand-primary/50 focus:ring-2 focus:ring-brand-primary/15'}`} />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center justify-center">
                      {orgStatus === 'validating' && <Loader2 className="w-3.5 h-3.5 text-brand-text-muted animate-spin" />}
                      {orgStatus === 'valid' && (
                        <div className="group relative">
                          <CheckCircle className="w-3.5 h-3.5 text-brand-green cursor-help" />
                          <div className="absolute bottom-full right-0 mb-2 hidden group-hover:block z-50">
                            <div className="px-3 py-2 rounded-lg bg-brand-bg-elevated border border-brand-green/20 shadow-lg text-[11px] text-brand-green font-medium whitespace-nowrap">
                              ✓ Organization hợp lệ
                            </div>
                          </div>
                        </div>
                      )}
                      {orgStatus === 'invalid' && (
                        <div className="group relative">
                          <AlertCircle className="w-3.5 h-3.5 text-brand-danger cursor-help" />
                          <div className="absolute bottom-full right-0 mb-2 hidden group-hover:block z-50">
                            <div className="px-3 py-2.5 rounded-lg bg-brand-bg-elevated border border-brand-danger/20 shadow-lg max-w-[220px]">
                              <p className="text-[11px] font-semibold text-brand-danger mb-1">Organization không tồn tại</p>
                              <p className="text-[10px] text-brand-text-muted leading-relaxed">Tên &quot;<span className="text-brand-text font-medium">{orgName}</span>&quot; không tìm thấy trên GitHub. Vui lòng kiểm tra lại chính tả.</p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-medium text-brand-text-subtle" htmlFor="commit-input"><MessageSquare className="w-3 h-3 text-brand-primary/60" />Nội dung Commit</label>
                <input id="commit-input" type="text" value={commitMessage} onChange={e => setCommitMessage(e.target.value)} placeholder='Mặc định: "init"' className="w-full px-3 py-2.5 rounded-lg border border-brand-border bg-brand-bg-main text-brand-text text-xs placeholder:text-brand-text-muted/40 outline-none focus:border-brand-primary/50 focus:ring-2 focus:ring-brand-primary/15" />
              </div>
            </div>

              {/* Repo Browser — context-aware */}
              {!useOrg && (
                <button
                  onClick={async () => {
                    if (showRepos) { setShowRepos(false); return }
                    setShowRepos(true); setRepoPage(1); setRepoLoading(true)
                    const { repos, hasMore } = await githubService.listRepos(1, 10)
                    setRepoList(repos); setRepoHasMore(hasMore); setRepoLoading(false)
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-[11px] font-medium border border-brand-border bg-brand-bg-main text-brand-text-muted hover:text-brand-text hover:border-brand-primary/30 transition-all duration-200 cursor-pointer"
                >
                  <List className="w-3.5 h-3.5" />
                  {showRepos ? 'Ẩn danh sách repo' : 'Xem repo cá nhân'}
                </button>
              )}
              {useOrg && orgStatus === 'valid' && (
                <button
                  onClick={async () => {
                    if (showRepos) { setShowRepos(false); return }
                    setShowRepos(true); setRepoPage(1); setRepoLoading(true)
                    const { repos, hasMore } = await githubService.listRepos(1, 10, orgName.trim())
                    setRepoList(repos); setRepoHasMore(hasMore); setRepoLoading(false)
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-[11px] font-medium border border-brand-green/20 bg-brand-green-soft text-brand-green hover:border-brand-green/40 transition-all duration-200 cursor-pointer animate-fade-in"
                >
                  <List className="w-3.5 h-3.5" />
                  {showRepos ? 'Ẩn danh sách repo' : `Xem repo trong ${orgName}`}
                </button>
              )}

              {/* Repo List Panel */}
              {showRepos && (
                <div className="rounded-xl border border-brand-border bg-brand-bg-elevated/20 overflow-hidden animate-fade-in">
                  <div className="px-4 py-2.5 border-b border-brand-border flex items-center justify-between">
                    <p className="text-[11px] font-semibold text-brand-text-subtle">{useOrg && orgStatus === 'valid' ? `Repos — ${orgName}` : 'Repos cá nhân'}</p>
                    <p className="text-[10px] text-brand-text-muted">Trang {repoPage}</p>
                  </div>
                  {repoLoading ? (
                    <div className="flex items-center justify-center py-8"><Loader2 className="w-4 h-4 text-brand-primary animate-spin" /></div>
                  ) : repoList.length === 0 ? (
                    <div className="text-center py-8 text-xs text-brand-text-muted">Không có repo nào</div>
                  ) : (
                    <div className="divide-y divide-brand-border/50 max-h-48 overflow-y-auto">
                      {repoList.map(r => (
                        <div key={r.id} className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-brand-primary/[0.03] transition-colors">
                          {r.private ? <Lock className="w-3 h-3 text-brand-amber flex-shrink-0" /> : <Globe className="w-3 h-3 text-brand-green flex-shrink-0" />}
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-brand-text truncate">{r.name}</p>
                            {r.description && <p className="text-[10px] text-brand-text-muted truncate">{r.description}</p>}
                          </div>
                          {r.language && <span className="text-[10px] px-1.5 py-0.5 rounded bg-brand-bg-elevated text-brand-text-muted flex-shrink-0">{r.language}</span>}
                          <a href={r.html_url} target="_blank" rel="noreferrer" className="p-1 rounded text-brand-text-muted hover:text-brand-primary transition-colors flex-shrink-0" onClick={e => e.stopPropagation()}><ExternalLink className="w-3 h-3" /></a>
                        </div>
                      ))}
                    </div>
                  )}
                  {!repoLoading && (repoPage > 1 || repoHasMore) && (
                    <div className="flex items-center justify-between px-4 py-2 border-t border-brand-border">
                      <button
                        disabled={repoPage <= 1}
                        onClick={async () => {
                          const p = repoPage - 1; setRepoPage(p); setRepoLoading(true)
                          const org = useOrg && orgStatus === 'valid' ? orgName.trim() : undefined
                          const { repos, hasMore } = await githubService.listRepos(p, 10, org)
                          setRepoList(repos); setRepoHasMore(hasMore); setRepoLoading(false)
                        }}
                        className="flex items-center gap-1 text-[10px] font-medium text-brand-text-muted hover:text-brand-text disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      ><ChevronLeft className="w-3 h-3" />Trước</button>
                      <button
                        disabled={!repoHasMore}
                        onClick={async () => {
                          const p = repoPage + 1; setRepoPage(p); setRepoLoading(true)
                          const org = useOrg && orgStatus === 'valid' ? orgName.trim() : undefined
                          const { repos, hasMore } = await githubService.listRepos(p, 10, org)
                          setRepoList(repos); setRepoHasMore(hasMore); setRepoLoading(false)
                        }}
                        className="flex items-center gap-1 text-[10px] font-medium text-brand-text-muted hover:text-brand-text disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >Tiếp<ChevronRight className="w-3 h-3" /></button>
                    </div>
                  )}
                </div>
              )}

            {/* DropZone */}
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragOver(true) }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={() => setIsDragOver(false)}
              onClick={handleBrowse}
              className={`relative flex flex-col items-center justify-center gap-3 p-8 rounded-xl border-2 border-dashed cursor-pointer transition-all duration-300 group ${
                isDragOver
                  ? 'border-brand-primary bg-brand-primary/5 animate-glow-pulse'
                  : 'border-brand-border hover:border-brand-primary/40 bg-brand-bg-main hover:bg-brand-primary/[0.02]'
              }`}
            >
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-300 ${isDragOver ? 'bg-brand-primary/15 scale-110' : 'bg-brand-bg-elevated group-hover:bg-brand-primary/10'}`}>
                <FolderUp className={`w-6 h-6 transition-colors duration-300 ${isDragOver ? 'text-brand-primary' : 'text-brand-text-muted group-hover:text-brand-primary-soft'}`} />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-brand-text">{isDragOver ? 'Thả folder ở đây!' : 'Kéo thả hoặc nhấn để chọn folder'}</p>
                <p className="text-[11px] text-brand-text-muted mt-0.5">Hỗ trợ chọn nhiều folder cùng lúc</p>
              </div>
            </div>

            {/* Folder Queue */}
            {folders.length > 0 && (
              <div className="space-y-2.5 animate-fade-in">
                <p className="text-xs font-semibold text-brand-text-subtle">{folders.length} folder đã chọn</p>
                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                  {folders.map(f => (
                    <div key={f.path} className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-xs transition-all duration-200 ${f.status === 'success' ? 'bg-brand-green-soft border-brand-green/20' : f.status === 'error' ? 'bg-brand-danger/5 border-brand-danger/20' : f.status === 'deploying' ? 'bg-brand-amber-soft border-brand-amber/20' : 'bg-brand-bg-main border-brand-border hover:border-brand-primary/20'}`}>
                      {f.status === 'deploying' && <Loader2 className="w-3.5 h-3.5 text-brand-amber animate-spin flex-shrink-0" />}
                      {f.status === 'success' && <CheckCircle className="w-3.5 h-3.5 text-brand-green flex-shrink-0" />}
                      {f.status === 'error' && <AlertCircle className="w-3.5 h-3.5 text-brand-danger flex-shrink-0" />}
                      {f.status === 'pending' && <FolderOpen className="w-3.5 h-3.5 text-brand-text-muted flex-shrink-0" />}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-brand-text truncate">{f.name}</p>
                        <p className="text-[10px] text-brand-text-muted truncate font-mono">
                          {f.status === 'success' && f.repoUrl ? (
                            <a href={f.repoUrl} target="_blank" rel="noreferrer" className="hover:underline hover:text-brand-primary transition-colors" onClick={e => e.stopPropagation()}>
                              {f.repoUrl}
                            </a>
                          ) : repoOwner ? `github.com/${repoOwner}/${f.slug}` : f.slug}
                          {f.status === 'error' && f.error && <span className="text-brand-danger ml-1">— {f.error}</span>}
                        </p>
                      </div>
                      {f.status === 'success' && f.repoUrl && <CopyLinkButton url={f.repoUrl} />}
                      {(f.status === 'pending' || f.status === 'error') && !isDeploying && <button onClick={() => removeFolder(f.path)} className="p-1 rounded-md text-brand-text-muted hover:text-brand-danger hover:bg-brand-danger/10 transition-all duration-150 cursor-pointer"><X className="w-3.5 h-3.5" /></button>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Deploy All Button */}
            {folders.some(f => f.status === 'pending' || f.status === 'error') && (
              <button onClick={handleDeployAll} disabled={isDeploying || (useOrg && (!orgName.trim() || orgStatus !== 'valid'))} className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-gradient-to-r from-brand-primary to-brand-primary-deep text-white text-sm font-semibold transition-all duration-200 hover:shadow-[0_0_20px_rgba(99,102,241,0.3)] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer animate-fade-in">
                {isDeploying ? <><Loader2 className="w-4 h-4 animate-spin" />Đang deploy...</> : <><Rocket className="w-4 h-4" />Deploy tất cả ({folders.filter(f => f.status === 'pending' || f.status === 'error').length} folders)</>}
              </button>
            )}
          </div>
        ) : (
          <div className="relative space-y-5 text-left animate-fade-in">
            <div>
              <label className="block text-sm font-medium text-brand-text mb-3" htmlFor="token-input">
                <div className="flex items-center gap-2"><KeyRound className="w-4 h-4 text-brand-primary/70" />GitHub Personal Access Token</div>
              </label>
              <input id="token-input" type="password" value={token} onChange={e => setToken(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleConnect()} placeholder="ghp_xxxxxxxxxxxxxxxxxxxx" disabled={connectionState === 'connecting'} className={`w-full px-4 py-3 rounded-xl border bg-brand-bg-main text-brand-text text-sm font-mono placeholder:text-brand-text-muted/30 outline-none transition-all duration-200 ${connectionState === 'error' ? 'border-brand-danger/50 ring-2 ring-brand-danger/15' : 'border-brand-border focus:border-brand-primary/50 focus:ring-2 focus:ring-brand-primary/15'} disabled:opacity-50`} />
            </div>
            <button onClick={handleConnect} disabled={connectionState === 'connecting' || !token.trim()} className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-gradient-to-r from-brand-primary to-brand-primary-deep text-white text-sm font-semibold transition-all duration-200 hover:shadow-[0_0_20px_rgba(99,102,241,0.3)] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
              {connectionState === 'connecting' ? <><Loader2 className="w-4 h-4 animate-spin" />Đang kết nối...</> : <><Shield className="w-4 h-4" />Kết nối & Lưu bảo mật</>}
            </button>
            {connectionState === 'error' && <p className="text-xs text-brand-danger text-center animate-fade-in font-medium">Token không hợp lệ. Vui lòng kiểm tra lại.</p>}
          </div>
        )}

        <div className="w-full h-px bg-gradient-to-r from-brand-primary/10 via-brand-border to-brand-primary/10 my-6" />
        <div className="relative space-y-2.5">
          <StatusItem icon={<Zap className="w-3.5 h-3.5" />} label="Octokit Engine" status="Active" active />
          <StatusItem icon={<Shield className="w-3.5 h-3.5" />} label="Secure Storage" status={connectionState === 'connected' ? 'Encrypted' : 'Ready'} active={connectionState === 'connected'} />
          <StatusItem icon={<Upload className="w-3.5 h-3.5" />} label="Git Deploy" status={isDeploying ? 'In Progress' : folders.some(f => f.status === 'success') ? 'Complete' : 'Ready'} active={folders.some(f => f.status === 'success')} />
        </div>
        <p className="relative mt-6 text-[10px] text-brand-text-muted text-center pb-2">HubFlow — Git Automation Engine</p>
      </div>
    </div>
  )
}

function StatusItem({ icon, label, status, active }: { icon: React.ReactNode; label: string; status: string; active: boolean }): React.JSX.Element {
  return (
    <div className="flex items-center justify-between text-xs">
      <div className="flex items-center gap-2 text-brand-text-subtle"><span className="text-brand-primary/60">{icon}</span>{label}</div>
      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${active ? 'bg-brand-green-soft text-brand-green' : 'bg-brand-bg-elevated text-brand-text-muted'}`}>{status}</span>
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
      className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold transition-all duration-200 cursor-pointer flex-shrink-0 ${
        copied
          ? 'bg-brand-green-soft text-brand-green'
          : 'bg-brand-bg-elevated text-brand-text-muted hover:text-brand-primary hover:bg-brand-primary/10 border border-brand-border'
      }`}
      title={url}
    >
      {copied ? <ClipboardCheck className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      {copied ? 'Copied!' : 'Copy'}
    </button>
  )
}



export default App
