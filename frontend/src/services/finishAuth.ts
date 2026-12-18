import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import type { Account } from '../types'
import { sessionChannel } from './api'
import { onSignIn } from './guest'

export function useFinishAuth(destination = '/dashboard') {
  const cache = useQueryClient()
  const navigate = useNavigate()
  return async (data: Account) => {
    await cache.cancelQueries({ queryKey: ['session'] })
    onSignIn(data, destination)
    cache.removeQueries({ queryKey: ['account'] })
    cache.setQueryData(['session'], data)
    sessionChannel?.postMessage('refresh')
    navigate(destination, { replace: true })
  }
}
