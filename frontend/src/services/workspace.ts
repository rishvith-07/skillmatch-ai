import { useOutletContext } from 'react-router-dom'
import type { Account, Job } from '../types'

export type Draft = { resume: string; job: Job; analysisId: string }
export type WorkspaceContext = {
  account: Account
  updateAccount: (user: Account) => void
  logout: () => Promise<void>
  draft: Draft | null
  setDraft: (draft: Draft | null) => void
}
export function useWorkspace() {
  return useOutletContext<WorkspaceContext>()
}
