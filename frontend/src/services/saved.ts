import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, message } from './api'
import type { Preferences, Step } from '../types'

export function notify(text: string, error = false) {
  window.dispatchEvent(new CustomEvent('feedback', { detail: { text, error } }))
}
export function usePreferences() {
  const cache = useQueryClient()
  const key = ['account', 'preferences']
  const query = useQuery({ queryKey: key, queryFn: () => api<Preferences>('/preferences') })
  const update = useMutation({
    mutationFn: (body: Partial<Preferences>) => api<Preferences>('/preferences', 'PATCH', body),
    scope: { id: 'preferences' },
    onSuccess(data) {
      cache.setQueryData(key, data)
    },
    onError(error) {
      notify(message(error), true)
    },
  })
  return { query, update }
}
export function useSteps(enabled = true) {
  return useQuery({ queryKey: ['account', 'roadmap'], queryFn: () => api<Step[]>('/roadmap'), enabled })
}
export type ChangeStep = { id: string; skill?: string; selected?: boolean; completed?: boolean }
export function useStepChange() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: ChangeStep) =>
      api<void>('/analyses/' + encodeURIComponent(id) + '/roadmap', 'PATCH', body),
    async onSuccess(_, values) {
      await cache.invalidateQueries({ queryKey: ['account', 'roadmap'] })
      notify(
        values.selected === false
          ? 'Removed from roadmap.'
          : values.completed === true
            ? 'Practice marked complete.'
            : values.completed === false
              ? 'Practice reopened.'
              : 'Saved to your roadmap.',
      )
    },
    onError(error) {
      notify(message(error), true)
    },
  })
}
export function useFavorite() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: ({ id, favorite }: { id: string; favorite: boolean }) =>
      api('/analyses/' + encodeURIComponent(id) + '/favorite', 'PATCH', { favorite }),
    async onSuccess(_, change) {
      await cache.invalidateQueries({
        queryKey: ['account'],
        predicate: (query) =>
          ['history', 'analysis', 'ranking', 'dashboard'].includes(String(query.queryKey[1])),
      })
      notify(change.favorite ? 'Opportunity added to favorites.' : 'Removed from favorites.')
    },
    onError(error) {
      notify(message(error), true)
    },
  })
}
