/**
 * GitHub Service
 * ──────────────
 * Handles all interactions with the GitHub REST API via @octokit/rest.
 * Token is retrieved securely from main process via IPC bridge.
 */

import { Octokit } from '@octokit/rest'
import type { GitHubUser, CreateRepoConfig, GitHubRepo } from '@/types/github.types'

export class GitHubService {
  private octokit: Octokit | null = null
  private _isAuthenticated = false

  /** Check if service has an active authenticated Octokit instance */
  get isAuthenticated(): boolean {
    return this._isAuthenticated
  }

  /**
   * Authenticate with GitHub using the stored token.
   * Retrieves the decrypted token from main process via IPC.
   * @returns true if authentication succeeded
   */
  async authenticate(): Promise<boolean> {
    try {
      const token = await window.api.getToken()
      if (!token) {
        this._isAuthenticated = false
        return false
      }
      this.octokit = new Octokit({ auth: token })
      this._isAuthenticated = true
      return true
    } catch (error) {
      console.error('[GitHubService] Authentication failed:', error)
      this._isAuthenticated = false
      return false
    }
  }

  /**
   * Authenticate with a specific token (used during initial setup).
   * Does NOT store the token — that should be done via window.api.storeToken() first.
   */
  authenticateWithToken(token: string): void {
    this.octokit = new Octokit({ auth: token })
    this._isAuthenticated = true
  }

  /**
   * Validate the current connection by fetching the authenticated user.
   * @returns GitHubUser profile if valid, null otherwise
   */
  async validateConnection(): Promise<GitHubUser | null> {
    if (!this.octokit) {
      return null
    }
    try {
      const { data } = await this.octokit.rest.users.getAuthenticated()
      return {
        id: data.id,
        login: data.login,
        avatar_url: data.avatar_url,
        name: data.name ?? null,
        bio: data.bio ?? null,
        public_repos: data.public_repos,
        followers: data.followers,
        following: data.following
      }
    } catch (error) {
      console.error('[GitHubService] Connection validation failed:', error)
      this._isAuthenticated = false
      return null
    }
  }

  /**
   * Check if a given organization exists.
   */
  async validateOrganization(orgName: string): Promise<boolean> {
    if (!this.octokit || !orgName.trim()) {
      return false
    }
    try {
      await this.octokit.rest.orgs.get({ org: orgName.trim() })
      return true
    } catch (error) {
      console.error(`[GitHubService] Failed to validate organization ${orgName}:`, error)
      return false
    }
  }

  /**
   * Create a new GitHub repository.
   * Supports both personal repos and organization repos.
   */
  async createRepo(config: CreateRepoConfig): Promise<GitHubRepo | null> {
    if (!this.octokit) {
      throw new Error('Not authenticated. Call authenticate() first.')
    }
    try {
      let data
      if (config.org) {
        // Create repo under an organization
        const response = await this.octokit.rest.repos.createInOrg({
          org: config.org,
          name: config.name,
          description: config.description,
          private: config.isPrivate ?? true,
          auto_init: config.autoInit ?? true
        })
        data = response.data
      } else {
        // Create personal repo
        const response = await this.octokit.rest.repos.createForAuthenticatedUser({
          name: config.name,
          description: config.description,
          private: config.isPrivate ?? true,
          auto_init: config.autoInit ?? true
        })
        data = response.data
      }
      return {
        id: data.id,
        name: data.name,
        full_name: data.full_name,
        description: data.description ?? null,
        private: data.private,
        html_url: data.html_url,
        clone_url: data.clone_url,
        language: data.language ?? null,
        stargazers_count: data.stargazers_count,
        forks_count: data.forks_count,
        open_issues_count: data.open_issues_count,
        created_at: data.created_at,
        updated_at: data.updated_at,
        pushed_at: data.pushed_at ?? ''
      }
    } catch (error) {
      console.error('[GitHubService] Failed to create repo:', error)
      return null
    }
  }

  /**
   * List repositories (paginated) for user or organization.
   * @param page - Page number (1-indexed)
   * @param perPage - Results per page (default 10)
   * @param org - If provided, list repos for this organization
   */
  async listRepos(page = 1, perPage = 10, org?: string): Promise<{ repos: GitHubRepo[]; hasMore: boolean }> {
    if (!this.octokit) throw new Error('Not authenticated')
    try {
      const params = { per_page: perPage, page, sort: 'updated' as const, direction: 'desc' as const }
      const { data } = org
        ? await this.octokit.rest.repos.listForOrg({ org, ...params, type: 'all' })
        : await this.octokit.rest.repos.listForAuthenticatedUser({ ...params })

      const repos: GitHubRepo[] = data.map(r => ({
        id: r.id,
        name: r.name,
        full_name: r.full_name,
        description: r.description ?? null,
        private: r.private,
        html_url: r.html_url,
        clone_url: r.clone_url,
        language: r.language ?? null,
        stargazers_count: r.stargazers_count ?? 0,
        forks_count: r.forks_count ?? 0,
        open_issues_count: r.open_issues_count ?? 0,
        created_at: r.created_at ?? '',
        updated_at: r.updated_at ?? '',
        pushed_at: r.pushed_at ?? ''
      }))
      return { repos, hasMore: data.length === perPage }
    } catch (error) {
      console.error('[GitHubService] Failed to list repos:', error)
      return { repos: [], hasMore: false }
    }
  }

  /** Disconnect — clear the Octokit instance */
  disconnect(): void {
    this.octokit = null
    this._isAuthenticated = false
  }
}

export default GitHubService
