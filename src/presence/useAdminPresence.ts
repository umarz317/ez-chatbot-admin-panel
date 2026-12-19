import { useQueryClient } from '@tanstack/react-query'
import { useChatSound } from './useChatSound'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { io } from 'socket.io-client'

import { API_BASE_URL } from '../config'
import type { AdminUser } from '../types'

export type UserPresence = {
  user_key: string
  user_id: number | null
  email: string | null
  is_online: boolean
  last_seen_at: string | null
}

type PresenceSnapshotPayload = {
  users?: UserPresence[]
}

function keyForUser(user: AdminUser | null | undefined): string | null {
  if (!user) {
    return null
  }
  if (user.id !== null && user.id !== undefined) {
    return `id:${user.id}`
  }
  if (user.email) {
    return `email:${user.email.toLowerCase()}`
  }
  return null
}

export type AdminPresenceState = {
  soundEnabled: boolean
  toggleSound: () => void
  isConnected: boolean
  onlineUsersCount: number
  getPresenceForUser: (user: AdminUser | null | undefined) => UserPresence | null
}

export function useAdminPresence(authToken: string): AdminPresenceState {
  const client = useQueryClient()
  const sound = useChatSound()
  const notify = useEffectEvent(() => {
    if (sound.enabled) sound.play()
  })
  const [isConnected, setIsConnected] = useState(false)
  const [presenceByUserKey, setPresenceByUserKey] = useState<Record<string, UserPresence>>({})

  useEffect(() => {
    if (!authToken) {
      return undefined
    }

    const socket = io(API_BASE_URL, {
      transports: ['websocket'],
      auth: {
        role: 'admin',
        token: authToken,
      },
    })

    const handleConnect = () => {
      setIsConnected(true)
      client.invalidateQueries({ queryKey: ['admin-conversations', authToken] })
      client.invalidateQueries({ queryKey: ['admin-users', authToken] })
      client.invalidateQueries({ queryKey: ['admin-user-sessions', authToken] })
      client.invalidateQueries({ queryKey: ['admin-conversation-thread', authToken] })
    }

    const handleDisconnect = () => {
      setIsConnected(false)
    }

    const handleSnapshot = (payload: PresenceSnapshotPayload) => {
      const users = Array.isArray(payload?.users) ? payload.users : []
      const next: Record<string, UserPresence> = {}
      users.forEach((presence) => {
        if (!presence?.user_key) {
          return
        }
        next[presence.user_key] = presence
      })
      setPresenceByUserKey(next)
    }

    const handleUpdate = (payload: UserPresence) => {
      if (!payload?.user_key) {
        return
      }
      setPresenceByUserKey((previous) => ({
        ...previous,
        [payload.user_key]: payload,
      }))
    }

    const handleConversationEvent = ({ event, session_id, moderation_label }: { event: string; session_id: string; moderation_label?: string }) => {
      client.invalidateQueries({ queryKey: ['admin-conversation-thread', authToken, session_id] })
      if (event === 'offline_email_updated') return
      client.invalidateQueries({ queryKey: ['admin-conversations', authToken] })
      client.invalidateQueries({ queryKey: ['admin-users', authToken] })
      client.invalidateQueries({ queryKey: ['admin-user-sessions', authToken] })
      client.invalidateQueries({ queryKey: ['admin-stats', authToken] })
      if (moderation_label !== 'marketing_spam' && (event === 'handoff_requested' || event === 'handoff_customer_message')) notify()
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('connect_error', handleDisconnect)
    socket.on('presence:snapshot', handleSnapshot)
    socket.on('presence:update', handleUpdate)
    socket.on('admin:conversation-event', handleConversationEvent)

    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('connect_error', handleDisconnect)
      socket.off('presence:snapshot', handleSnapshot)
      socket.off('presence:update', handleUpdate)
      socket.off('admin:conversation-event', handleConversationEvent)
      socket.disconnect()
      setIsConnected(false)
      setPresenceByUserKey({})
    }
  }, [authToken, client])

  const onlineUsersCount = useMemo(() => {
    return Object.values(presenceByUserKey).filter((presence) => presence.is_online).length
  }, [presenceByUserKey])

  return {
    soundEnabled: sound.enabled,
    toggleSound: sound.toggle,
    isConnected,
    onlineUsersCount,
    getPresenceForUser: (user: AdminUser | null | undefined) => {
      const userKey = keyForUser(user)
      if (!userKey) {
        return null
      }
      return presenceByUserKey[userKey] || null
    },
  }
}
