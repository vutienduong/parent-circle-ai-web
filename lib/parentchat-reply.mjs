/**
 * @typedef {{ text: string, source: 'openai' | 'fallback' }} ChatReply
 */

/** @param {unknown} payload @returns {ChatReply | null} */
export function parseParentChatReply(payload) {
  if (!payload || typeof payload !== 'object' || !('data' in payload)) return null
  const data = payload.data
  if (!data || typeof data !== 'object' || !('ai_response' in data) ||
      !('response_source' in data) || typeof data.ai_response !== 'string' || !data.ai_response.trim()) return null
  if (data.response_source === 'openai' && 'response_model' in data &&
      typeof data.response_model === 'string' && data.response_model.trim()) {
    return { text: data.ai_response, source: 'openai' }
  }
  if (data.response_source === 'fallback') return { text: data.ai_response, source: 'fallback' }
  return null
}
