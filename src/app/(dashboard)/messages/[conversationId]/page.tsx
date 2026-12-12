'use client'

import { useEffect, useState, useCallback } from 'react'
import { PROFILE_NAME_SELECT, profileName, type ProfileWithNames } from '@/lib/profile-name'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { isDemoMode, DEMO_MESSAGES, DEMO_CONVERSATIONS, DEMO_CONTRACTOR } from '@/lib/demo/data'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  MessageThread,
  MESSAGE_SELECT,
  type MessageItem,
} from '@/components/messaging/message-thread'
import { attachmentColumns, uploadAttachment } from '@/lib/messaging/attachments'
import { MessageInput } from '@/components/messaging/message-input'
import { useLiveMessages } from '@/components/messaging/use-live-messages'
import { isClassificationRestricted } from '@/lib/onboarding/signup-path'
import { loadPartnerNames, withPartnerName } from '@/lib/messaging/partner-names'
import { ArrowLeftIcon, Loader2Icon } from 'lucide-react'
import { toast } from 'sonner'

interface OtherUser {
  id: string
  first_name: string
  last_name: string
  avatar_url: string | null
}

function getDemoInitialState(conversationId: string) {
  const convo = (DEMO_CONVERSATIONS as Record<string, unknown>[]).find(
    (c) => c.id === conversationId,
  )
  // DEMO_CONVERSATIONS stores other_user as { name, role, avatar_url, email }
  // — a single display name string — but the real query returns separate
  // first_name + last_name. Split on the last space so honorifics like "Dr."
  // stay with the first name.
  const demoOther = convo?.other_user as
    | { name: string; avatar_url: string | null }
    | undefined
  let otherUser: OtherUser | null = null
  if (demoOther) {
    const parts = demoOther.name.trim().split(/\s+/)
    const last_name = parts.length > 1 ? parts.pop()! : ''
    const first_name = parts.join(' ')
    otherUser = {
      id: convo?.participant_2 as string,
      first_name,
      last_name,
      avatar_url: demoOther.avatar_url,
    }
  }
  const convoMessages = (DEMO_MESSAGES as unknown as MessageItem[]).filter(
    (m) => m.conversation_id === conversationId,
  )
  return {
    messages: convoMessages,
    otherUser,
  }
}

export default function ConversationPage() {
  const params = useParams()
  const conversationId = params.conversationId as string
  const isDemo = isDemoMode()

  const initialDemo = isDemo
    ? getDemoInitialState(conversationId)
    : { messages: [], otherUser: null }

  const [messages, setMessages] = useState<MessageItem[]>(
    () => initialDemo.messages
  )
  const [currentUserId, setCurrentUserId] = useState<string | null>(
    isDemo ? DEMO_CONTRACTOR.id : null
  )
  const [otherUser, setOtherUser] = useState<OtherUser | null>(
    initialDemo.otherUser
  )
  const [loading, setLoading] = useState(!isDemo)
  // Not sure accounts awaiting placement (or rejected) can't message
  // professionals; only staff threads stay open. Enforced by RLS too
  // (supabase/migrations/20261014000300_unsure_messaging_gate.sql).
  const [sendBlocked, setSendBlocked] = useState(false)
  // Support thread with the Ocora team (admins). Shown as "Ocora Team" and
  // allows photo / voice / video attachments.
  const [isSupport, setIsSupport] = useState(false)
  // The id doesn't exist or isn't one of the viewer's threads (RLS hides it).
  const [notFound, setNotFound] = useState(false)

  const fetchMessages = useCallback(async () => {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    setCurrentUserId(user.id)

    // Fetch conversation to get other participant
    const { data: convo } = await supabase
      .from('conversations')
      .select(
        `*, participant_1_profile:profiles!conversations_participant_1_fkey(${PROFILE_NAME_SELECT}), participant_2_profile:profiles!conversations_participant_2_fkey(${PROFILE_NAME_SELECT})`
      )
      .eq('id', conversationId)
      .maybeSingle()

    if (!convo) {
      // Not a participant (or a bad link): don't render an empty thread with
      // a composer whose sends would only fail.
      setNotFound(true)
      return
    }

    if (convo.is_support) {
      setIsSupport(true)
      setSendBlocked(false)
      setOtherUser({ id: 'support', first_name: 'Ocora', last_name: 'Team', avatar_url: null })
      await supabase
        .from('messages')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('conversation_id', conversationId)
        .neq('sender_id', user.id)
        .is('read_at', null)
    } else {
      const isP1 = convo.participant_1 === user.id
      const otherProfile = isP1
        ? (convo.participant_2_profile as ProfileWithNames | null)
        : (convo.participant_1_profile as ProfileWithNames | null)

      const { data: me } = await supabase
        .from('profiles')
        .select('signup_path, classification_status')
        .eq('id', user.id)
        .maybeSingle()
      setSendBlocked(
        !!me && isClassificationRestricted(me) && otherProfile?.role !== 'admin'
      )

      const otherId = (isP1 ? convo.participant_2 : convo.participant_1) as string
      const names = await loadPartnerNames(supabase)
      setOtherUser({
        id: otherProfile?.id ?? otherId,
        ...withPartnerName(otherId, profileName(otherProfile), names),
        avatar_url: otherProfile?.avatar_url ?? null,
      })

      // Mark the other participant's messages as read (unread state lives on
      // messages; conversations has no unread counters), and clear this
      // thread's new-message notification so the next one can be sent.
      const now = new Date().toISOString()
      await Promise.all([
        supabase
          .from('messages')
          .update({ is_read: true, read_at: now })
          .eq('conversation_id', conversationId)
          .neq('sender_id', user.id)
          .is('read_at', null),
        supabase
          .from('notifications')
          .update({ is_read: true, read_at: now })
          .eq('user_id', user.id)
          .eq('type', 'new_message')
          .eq('is_read', false)
          .contains('data', { conversation_id: conversationId }),
      ])
    }

    // Fetch messages
    const { data: msgs, error } = await supabase
      .from('messages')
      .select(MESSAGE_SELECT)
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })

    if (error) {
      toast.error('Failed to load messages.')
      return
    }

    setMessages((msgs ?? []) as unknown as MessageItem[])
  }, [conversationId])

  useEffect(() => {
    if (isDemo) return

    let cancelled = false
    fetchMessages().finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [isDemo, fetchMessages])

  const addMessage = useCallback(
    (m: MessageItem) => {
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]))
      if (currentUserId && m.sender_id !== currentUserId && !m.read_at) {
        const supabase = createClient()
        const now = new Date().toISOString()
        supabase
          .from('messages')
          .update({ is_read: true, read_at: now })
          .eq('id', m.id)
          .then()
        // Already reading it here — don't leave a bell notification behind.
        supabase
          .from('notifications')
          .update({ is_read: true, read_at: now })
          .eq('user_id', currentUserId)
          .eq('type', 'new_message')
          .eq('is_read', false)
          .contains('data', { conversation_id: m.conversation_id })
          .then()
      }
    },
    [currentUserId]
  )

  useLiveMessages(
    conversationId,
    messages.at(-1)?.created_at ?? null,
    addMessage,
    !isDemo && !!currentUserId && !notFound
  )

  const handleSend = async (content: string, file: File | null = null) => {
    if (!currentUserId) return

    if (isDemoMode()) {
      const newMsg: MessageItem = {
        id: `demo-msg-${Date.now()}`,
        conversation_id: conversationId,
        sender_id: currentUserId,
        content,
        created_at: new Date().toISOString(),
        read_at: null,
      }
      setMessages((prev) => [...prev, newMsg])
      return
    }

    const supabase = createClient()
    let attachment = null
    if (file) {
      try {
        attachment = await uploadAttachment(supabase, conversationId, currentUserId, file)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to upload attachment.')
        throw err
      }
    }

    // conversations.last_message_* is kept current by a DB trigger.
    const { data: sent, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: currentUserId,
        content,
        ...attachmentColumns(attachment),
      })
      .select(MESSAGE_SELECT)
      .single()

    if (error || !sent) {
      toast.error('Failed to send message.')
      throw error ?? new Error('Failed to send message.')
    }
    // Show it right away instead of waiting for the live update.
    addMessage(sent as unknown as MessageItem)
  }

  const otherName = otherUser
    ? `${otherUser.first_name} ${otherUser.last_name}`.trim()
    : 'Conversation'
  const initials = otherUser
    ? `${otherUser.first_name?.[0] ?? ''}${otherUser.last_name?.[0] ?? ''}`
        .toUpperCase()
        .slice(0, 2)
    : '?'

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-[#e3dfd6] pb-3">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back to messages"
          render={<Link href="/messages" />}
        >
          <ArrowLeftIcon className="size-4" />
        </Button>
        <Avatar size="sm">
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold text-[#1a1a17]">
            {otherName}
          </h1>
        </div>
      </div>

      {/* Messages */}
      {loading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2Icon className="size-6 animate-spin text-[#2f3cf5]" />
        </div>
      ) : notFound ? (
        <div role="status" className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
          <p className="text-sm font-semibold text-[#1a1a17]">Conversation not found</p>
          <p className="text-sm text-[#5f5d57]">It may have been removed, or you don&apos;t have access to it.</p>
          <Link href="/messages" className="text-sm font-semibold text-[#2f3cf5] hover:underline">
            Back to messages
          </Link>
        </div>
      ) : currentUserId ? (
        <>
          <MessageThread
            messages={messages}
            currentUserId={currentUserId}
            emptyText={isSupport ? 'Send the Ocora team a message.' : undefined}
            otherUser={
              otherUser
                ? {
                    first_name: otherUser.first_name,
                    last_name: otherUser.last_name,
                    avatar_url: otherUser.avatar_url,
                  }
                : undefined
            }
          />
          {sendBlocked ? (
            <p
              role="status"
              className="border-t border-[#e3dfd6] px-4 py-3 text-center text-sm text-[#5f5d57]"
            >
              Messaging professionals isn&apos;t available on your account.
              You can still browse, save, and book.
            </p>
          ) : (
            <MessageInput
              onSend={handleSend}
              allowAttachments={isSupport}
              placeholder={isSupport ? 'Message the Ocora team...' : undefined}
            />
          )}
        </>
      ) : null}
    </div>
  )
}
