/**
 * GitHub Type Definitions
 * ───────────────────────
 * TypeScript interfaces for GitHub entities.
 * These will be used throughout the application for type safety.
 */

/** Represents a GitHub user profile */
export interface GitHubUser {
  id: number
  login: string
  avatar_url: string
  name: string | null
  bio: string | null
  public_repos: number
  followers: number
  following: number
}

/** Represents a GitHub repository */
export interface GitHubRepo {
  id: number
  name: string
  full_name: string
  description: string | null
  private: boolean
  html_url: string
  clone_url: string
  language: string | null
  stargazers_count: number
  forks_count: number
  open_issues_count: number
  created_at: string
  updated_at: string
  pushed_at: string
}

/** Represents a GitHub issue */
export interface GitHubIssue {
  id: number
  number: number
  title: string
  body: string | null
  state: 'open' | 'closed'
  labels: Array<{ name: string; color: string }>
  created_at: string
  updated_at: string
}

/** Configuration for creating a new repository */
export interface CreateRepoConfig {
  /** Repository name */
  name: string
  /** Repository description */
  description?: string
  /** Whether the repo should be private (default: true) */
  isPrivate?: boolean
  /** Organization name — if provided, creates under the org instead of personal */
  org?: string
  /** Initialize with README (default: true) */
  autoInit?: boolean
}

/** Parameters for the git deploy flow */
export interface GitDeployParams {
  folderPath: string
  repoUrl: string
  commitMessage: string
}

/** Result of a single git step */
export interface StepResult {
  step: string
  success: boolean
  output?: string
  error?: string
}

/** Result of the full git deploy flow */
export interface GitFlowResult {
  success: boolean
  steps: StepResult[]
  error?: string
}
