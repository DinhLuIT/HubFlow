import { useState, useEffect, useCallback } from 'react'
import { GitHubService } from '@/providers/github.service'
import type { GitHubUser } from '@/types/github.types'
import {
  CheckCircle,
  GitBranch,
  Zap,
  Shield,
  Loader2,
  KeyRound,
  LogOut,
  User
} from 'lucide-react'
import { Toaster, toast } from 'sonner'

const githubService = new GitHubService()

type ConnectionState = 'idle' | 'connecting' | 'connected' | 'error'

function App(): React.JSX.Element {
  const [token, setToken] = useState('')
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle')
  const [user, setUser] = useState<GitHubUser | null>(null)

  // ── Auto-load token on mount ──
  useEffect(() => {
    const autoConnect = async (): Promise<void> => {
      const hasToken = await window.api.getToken()
      if (hasToken) {
        setConnectionState('connecting')
        const authenticated = await githubService.authenticate()
        if (authenticated) {
          const profile = await githubService.validateConnection()
          if (profile) {
            setUser(profile)
            setConnectionState('connected')
            toast.success(`Chào mừng trở lại, ${profile.name || profile.login}!`)
            return
          }
        }
        setConnectionState('idle')
      }
    }
    autoConnect()
  }, [])

  // ── Connect & Store ──
  const handleConnect = useCallback(async () => {
    if (!token.trim()) {
      toast.error('Vui lòng nhập GitHub Token')
      return
    }

    setConnectionState('connecting')

    // 1. Temporarily authenticate to validate
    githubService.authenticateWithToken(token)
    const profile = await githubService.validateConnection()

    if (!profile) {
      setConnectionState('error')
      toast.error('Token không hợp lệ hoặc đã hết hạn')
      githubService.disconnect()
      setTimeout(() => setConnectionState('idle'), 2000)
      return
    }

    // 2. Token is valid → store securely via IPC
    const stored = await window.api.storeToken(token)
    if (!stored) {
      toast.error('Không thể lưu token vào hệ thống bảo mật')
      setConnectionState('error')
      setTimeout(() => setConnectionState('idle'), 2000)
      return
    }

    // 3. Success!
    setUser(profile)
    setToken('')
    setConnectionState('connected')
    toast.success('Đã lưu Token vào hệ thống bảo mật của máy (Keychain/DPAPI)')
  }, [token])

  // ── Disconnect ──
  const handleDisconnect = useCallback(async () => {
    await window.api.deleteToken()
    githubService.disconnect()
    setUser(null)
    setConnectionState('idle')
    toast.info('Đã ngắt kết nối và xóa token')
  }, [])

  return (
    <div className="min-h-screen bg-brand-bg-main flex items-center justify-center p-6 font-sans">
      <Toaster
        position="top-center"
        toastOptions={{
          style: {
            background: '#F5F4E8',
            border: '1px solid rgba(153, 27, 27, 0.1)',
            color: '#2D2926'
          }
        }}
      />

      {/* ── Main Card ── */}
      <div className="bg-brand-bg-surface border border-brand-red/10 rounded-2xl shadow-lg max-w-lg w-full p-10 text-center relative overflow-hidden">
        {/* Decorative gradient orbs */}
        <div className="absolute -top-20 -right-20 w-52 h-52 bg-brand-red/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-40 h-40 bg-brand-red-vibrant/5 rounded-full blur-3xl pointer-events-none" />

        {/* Logo / Icon */}
        <div className="relative mx-auto mb-6 w-16 h-16 bg-brand-red rounded-2xl flex items-center justify-center shadow-md">
          <GitBranch className="w-8 h-8 text-brand-bg-main" />
        </div>

        {/* Title */}
        <h1 className="relative text-2xl font-bold text-brand-red tracking-tight mb-2">
          HubFlow v1.0.0
        </h1>
        <p className="relative text-sm font-semibold text-brand-red/70 mb-8 tracking-wide uppercase">
          Crimson Cream System Ready
        </p>

        {/* Divider */}
        <div className="relative w-full h-px bg-gradient-to-r from-transparent via-brand-red/20 to-transparent mb-8" />

        {/* ── Connected State ── */}
        {connectionState === 'connected' && user ? (
          <ConnectedProfile user={user} onDisconnect={handleDisconnect} />
        ) : (
          <TokenInput
            token={token}
            onTokenChange={setToken}
            onConnect={handleConnect}
            connectionState={connectionState}
          />
        )}

        {/* Divider */}
        <div className="relative w-full h-px bg-gradient-to-r from-transparent via-brand-red/20 to-transparent my-8" />

        {/* Status Items */}
        <div className="relative space-y-3">
          <StatusItem
            icon={<Zap className="w-4 h-4" />}
            label="TypeScript & Octokit Engine"
            status="Active"
            active={true}
          />
          <StatusItem
            icon={<Shield className="w-4 h-4" />}
            label="Secure Storage (safeStorage)"
            status={connectionState === 'connected' ? 'Encrypted' : 'Ready'}
            active={connectionState === 'connected'}
          />
          <StatusItem
            icon={<CheckCircle className="w-4 h-4" />}
            label="GitHub Connection"
            status={
              connectionState === 'connected'
                ? 'Authenticated'
                : connectionState === 'connecting'
                  ? 'Connecting...'
                  : 'Waiting'
            }
            active={connectionState === 'connected'}
          />
        </div>

        {/* Footer */}
        <p className="relative mt-8 text-xs text-brand-text-muted">
          Phase 2 — Secure Integration & GitHub Service
        </p>
      </div>
    </div>
  )
}

// ── Token Input Component ────────────────────────────────────
function TokenInput({
  token,
  onTokenChange,
  onConnect,
  connectionState
}: {
  token: string
  onTokenChange: (value: string) => void
  onConnect: () => void
  connectionState: ConnectionState
}): React.JSX.Element {
  const isLoading = connectionState === 'connecting'
  const isError = connectionState === 'error'

  return (
    <div className="relative space-y-4 text-left animate-fade-in">
      <label className="block text-sm font-medium text-brand-text" htmlFor="token-input">
        <div className="flex items-center gap-2 mb-2">
          <KeyRound className="w-4 h-4 text-brand-red/60" />
          GitHub Personal Access Token
        </div>
      </label>

      <input
        id="token-input"
        type="password"
        value={token}
        onChange={(e) => onTokenChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && onConnect()}
        placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
        disabled={isLoading}
        className={`w-full px-4 py-3 rounded-xl border bg-brand-bg-main text-brand-text text-sm placeholder:text-brand-text-muted/50 outline-none transition-all duration-200 ${
          isError
            ? 'border-brand-red-vibrant/50 ring-2 ring-brand-red-vibrant/20'
            : 'border-brand-red/10 focus:border-brand-red/30 focus:ring-2 focus:ring-brand-red/10'
        } disabled:opacity-50`}
      />

      <button
        onClick={onConnect}
        disabled={isLoading || !token.trim()}
        className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-red text-brand-bg-main text-sm font-semibold transition-all duration-200 hover:bg-brand-red-vibrant active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-brand-red shadow-md hover:shadow-lg cursor-pointer"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Đang kết nối...
          </>
        ) : (
          <>
            <Shield className="w-4 h-4" />
            Kết nối & Lưu bảo mật
          </>
        )}
      </button>

      {isError && (
        <p className="text-xs text-brand-red-vibrant text-center animate-fade-in">
          Token không hợp lệ. Vui lòng kiểm tra lại.
        </p>
      )}
    </div>
  )
}

// ── Connected Profile Component ──────────────────────────────
function ConnectedProfile({
  user,
  onDisconnect
}: {
  user: GitHubUser
  onDisconnect: () => void
}): React.JSX.Element {
  return (
    <div className="relative space-y-4 animate-fade-in">
      {/* User Info */}
      <div className="flex items-center gap-4 p-4 rounded-xl bg-brand-bg-main border border-brand-green/20">
        {user.avatar_url ? (
          <img
            src={user.avatar_url}
            alt={user.login}
            className="w-12 h-12 rounded-full border-2 border-brand-green/30 shadow-sm"
          />
        ) : (
          <div className="w-12 h-12 rounded-full bg-brand-red/10 flex items-center justify-center">
            <User className="w-6 h-6 text-brand-red" />
          </div>
        )}
        <div className="text-left flex-1">
          <p className="text-sm font-bold text-brand-text">{user.name || user.login}</p>
          <p className="text-xs text-brand-text-muted">@{user.login}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-brand-green animate-pulse-dot" />
          <span className="text-xs font-medium text-brand-green">Connected</span>
        </div>
      </div>

      {/* Security Badge */}
      <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-green-soft/50 border border-brand-green/10">
        <Shield className="w-4 h-4 text-brand-green flex-shrink-0" />
        <p className="text-xs text-brand-green font-medium">
          Đã lưu Token vào hệ thống bảo mật của máy (Keychain/DPAPI)
        </p>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-2">
        <StatBadge label="Repos" value={user.public_repos} />
        <StatBadge label="Followers" value={user.followers} />
        <StatBadge label="Following" value={user.following} />
      </div>

      {/* Disconnect Button */}
      <button
        onClick={onDisconnect}
        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-brand-red/10 text-brand-text-muted text-xs font-medium transition-all duration-200 hover:border-brand-red-vibrant/30 hover:text-brand-red-vibrant hover:bg-brand-red-vibrant/5 cursor-pointer"
      >
        <LogOut className="w-3.5 h-3.5" />
        Ngắt kết nối
      </button>
    </div>
  )
}

// ── Stat Badge ──────────────────────────────────────────────
function StatBadge({ label, value }: { label: string; value: number }): React.JSX.Element {
  return (
    <div className="px-3 py-2 rounded-lg bg-brand-bg-main border border-brand-red/5 text-center">
      <p className="text-lg font-bold text-brand-red">{value}</p>
      <p className="text-[10px] text-brand-text-muted uppercase tracking-wider">{label}</p>
    </div>
  )
}

// ── Status Item Row ─────────────────────────────────────────
function StatusItem({
  icon,
  label,
  status,
  active
}: {
  icon: React.ReactNode
  label: string
  status: string
  active: boolean
}): React.JSX.Element {
  return (
    <div className="flex items-center justify-between text-sm">
      <div className="flex items-center gap-2 text-brand-text">
        <span className="text-brand-red/60">{icon}</span>
        {label}
      </div>
      <span
        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
          active
            ? 'bg-brand-red/10 text-brand-red'
            : 'bg-brand-text-muted/10 text-brand-text-muted'
        }`}
      >
        {status}
      </span>
    </div>
  )
}

export default App
