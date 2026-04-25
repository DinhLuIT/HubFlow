/**
 * Git Service (Main Process)
 * ──────────────────────────
 * Executes Git CLI commands via child_process in the main process.
 * All operations are async (promisified) to avoid blocking the UI.
 */

import { exec as execCallback } from 'child_process'
import { promisify } from 'util'

const exec = promisify(execCallback)

export interface StepResult {
  step: string
  success: boolean
  output?: string
  error?: string
}

export interface GitFlowResult {
  success: boolean
  steps: StepResult[]
  error?: string
}

export interface GitDeployParams {
  folderPath: string
  repoUrl: string
  commitMessage: string
  token: string
}

/**
 * Execute a single Git command inside a folder.
 * Returns a StepResult with success/failure and output.
 */
async function runGitCommand(
  cwd: string,
  command: string,
  stepName: string
): Promise<StepResult> {
  try {
    const { stdout, stderr } = await exec(command, { cwd })
    return {
      step: stepName,
      success: true,
      output: (stdout || stderr).trim()
    }
  } catch (error) {
    const err = error as { stderr?: string; message?: string }
    return {
      step: stepName,
      success: false,
      error: (err.stderr || err.message || 'Unknown error').trim()
    }
  }
}

/**
 * Execute the full Git deploy flow:
 * 1. git init
 * 2. git add .
 * 3. git commit -m "{message}"
 * 4. git remote add/set-url origin {repoUrl}
 * 5. git branch -M main
 * 6. git push -u origin main
 */
export async function executeGitFlow(params: GitDeployParams): Promise<GitFlowResult> {
  const { folderPath, repoUrl, commitMessage, token } = params
  const steps: StepResult[] = []

  // Embed token in remote URL for authentication
  // https://github.com/owner/repo.git → https://TOKEN@github.com/owner/repo.git
  const authenticatedUrl = repoUrl.replace('https://', `https://${token}@`)

  // ── Step 1: git init ──
  const initResult = await runGitCommand(folderPath, 'git init', 'git init')
  steps.push(initResult)
  if (!initResult.success) {
    return { success: false, steps, error: `git init failed: ${initResult.error}` }
  }

  // ── Step 2: git add . ──
  const addResult = await runGitCommand(folderPath, 'git add .', 'git add')
  steps.push(addResult)
  if (!addResult.success) {
    return { success: false, steps, error: `git add failed: ${addResult.error}` }
  }

  // ── Step 3: git commit ──
  const safeMessage = commitMessage.replace(/"/g, '\\"')
  const commitResult = await runGitCommand(
    folderPath,
    `git commit -m "${safeMessage}"`,
    'git commit'
  )
  steps.push(commitResult)
  if (!commitResult.success) {
    // Check if it's "nothing to commit" — that's OK
    if (commitResult.error?.includes('nothing to commit')) {
      commitResult.success = true
      commitResult.output = 'Nothing to commit (working tree clean)'
    } else {
      return { success: false, steps, error: `git commit failed: ${commitResult.error}` }
    }
  }

  // ── Step 4: git remote ──
  // Try "add" first; if remote already exists, use "set-url"
  const remoteAddResult = await runGitCommand(
    folderPath,
    `git remote add origin ${authenticatedUrl}`,
    'git remote'
  )
  if (!remoteAddResult.success) {
    // Remote likely already exists — try set-url instead
    const remoteSetResult = await runGitCommand(
      folderPath,
      `git remote set-url origin ${authenticatedUrl}`,
      'git remote set-url'
    )
    steps.push(remoteSetResult)
    if (!remoteSetResult.success) {
      return { success: false, steps, error: `git remote failed: ${remoteSetResult.error}` }
    }
  } else {
    steps.push(remoteAddResult)
  }

  // ── Step 5: git branch -M main ──
  const branchResult = await runGitCommand(folderPath, 'git branch -M main', 'git branch')
  steps.push(branchResult)
  if (!branchResult.success) {
    return { success: false, steps, error: `git branch failed: ${branchResult.error}` }
  }

  // ── Step 6: git push ──
  const pushResult = await runGitCommand(
    folderPath,
    'git push -u origin main',
    'git push'
  )
  steps.push(pushResult)
  if (!pushResult.success) {
    return { success: false, steps, error: `git push failed: ${pushResult.error}` }
  }

  return { success: true, steps }
}
