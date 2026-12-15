import { ApiError, newKey, student } from '../../shared/api'
import { type ChatMessage } from '../../shared/model'
import { asError, db, emit, memory, remember, sortMessages, type CachedMessage } from './cache'
import { applyMessageToConversation, mergeMessages, primeMessages } from './messages'

export async function enqueueMessage(conversationId: string, body: string, senderId: string) {
  const clientId = newKey()
  const optimistic: CachedMessage = {
    id: 'local-' + clientId,
    conversation_id: conversationId,
    sender_id: senderId,
    client_id: clientId,
    kind: 'TEXT',
    body,
    created_at: new Date().toISOString(),
    pending: true,
  }
  await db.messages.put(optimistic)
  await db.outbox.add({ conversationId, clientId, senderId, body, createdAt: optimistic.created_at })
  const current = await primeMessages(conversationId)
  remember(conversationId, {
    messages: sortMessages([...current.messages, optimistic]),
    hasMore: current.hasMore,
  })
  emit({ type: 'message.created', conversation_id: conversationId, message: optimistic })
  void applyMessageToConversation(optimistic)
  void flushOutbox(conversationId)
  return optimistic
}

async function updateLocalMessage(message: CachedMessage, patch: Partial<CachedMessage>) {
  const next = { ...message, ...patch }
  await db.messages.put(next)
  const state = memory.get(message.conversation_id)
  if (state) {
    remember(message.conversation_id, {
      messages: state.messages.map((item) => (item.id === message.id ? next : item)),
      hasMore: state.hasMore,
    })
  }
  emit({ type: 'message.created', conversation_id: message.conversation_id, message: next })
}

const flushing = new Set<string>()

export async function stopOutbox(conversationId: string) {
  const pending = await db.transaction('rw', db.outbox, db.messages, async () => {
    const batch = db.outbox.where('conversationId').equals(conversationId)
    const keys = (await batch.toArray()).map((row) => 'local-' + row.clientId)
    const messages = await db.messages.bulkGet(keys)
    await batch.delete()
    return messages
  })
  for (const message of pending) {
    if (message) await updateLocalMessage(message, { pending: false, failed: true, stopped: true })
  }
}

export async function stopPeer(peerId: string) {
  const threads = await db.conversations.filter((row) => row.peer.id === peerId).toArray()
  for (const thread of threads) {
    await stopOutbox(thread.id)
    const conversation = { ...thread, blocked_by_me: true, can_send: false }
    await db.conversations.put(conversation)
    emit({ type: 'conversation.updated', conversation })
  }
}

export async function flushOutbox(conversationId: string) {
  if (flushing.has(conversationId)) return
  flushing.add(conversationId)
  try {
    // Sending a second message while the first flush is in flight must not be
    // lost: re-read the outbox after each batch until it is empty or a send
    // fails.
    let stopped = false
    for (let batch = 0; batch < 10 && !stopped; batch++) {
      const rows = (await db.outbox.where('conversationId').equals(conversationId).toArray()).sort(
        (a, b) => (a.seq || 0) - (b.seq || 0),
      )
      if (!rows.length) break
      for (const item of rows) {
        const local = await db.messages.get('local-' + item.clientId)
        if (!local || local.stopped) {
          if (item.seq !== undefined) await db.outbox.delete(item.seq)
          continue
        }
        try {
          const message = await student.getJson<ChatMessage>(
            '/conversations/' + conversationId + '/messages',
            {
              method: 'POST',
              body: { body: item.body, client_id: item.clientId },
            },
          )
          await db.transaction('rw', db.messages, db.outbox, async () => {
            await db.messages.delete(local.id)
            await db.messages.put(message)
            if (item.seq !== undefined) await db.outbox.delete(item.seq)
          })
          const messages = await mergeMessages(conversationId, [message])
          remember(conversationId, { messages, hasMore: memory.get(conversationId)?.hasMore ?? false })
          emit({ type: 'message.created', conversation_id: conversationId, message })
          void applyMessageToConversation(message)
        } catch (error) {
          const failure = asError(error)
          const status = error instanceof ApiError ? error.status : 0
          if (error instanceof ApiError && (error.code === 'chat_unavailable' || status === 404)) {
            await stopOutbox(conversationId)
          } else if (status >= 400 && status < 500) {
            if (item.seq !== undefined) await db.outbox.delete(item.seq)
            await updateLocalMessage(local, { pending: false, failed: true })
          } else {
            await updateLocalMessage(local, { pending: true, failed: true })
          }
          emit({
            type: 'send.failed',
            conversation_id: conversationId,
            client_id: item.clientId,
            error: failure,
          })
          stopped = true
          break
        }
      }
    }
  } catch {
    /* IndexedDB hiccups leave the outbox in place for the next attempt. */
  } finally {
    flushing.delete(conversationId)
  }
}

export async function retryMessage(conversationId: string, clientId: string) {
  const local = await db.messages.get('local-' + clientId)
  if (!local || local.stopped) return
  await db.outbox
    .where('conversationId')
    .equals(conversationId)
    .filter((item) => item.clientId === clientId)
    .delete()
  await db.outbox.add({
    conversationId,
    clientId,
    senderId: local.sender_id,
    body: local.body,
    createdAt: local.created_at,
  })
  await updateLocalMessage(local, { pending: true, failed: false })
  await flushOutbox(conversationId)
}
