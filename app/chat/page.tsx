'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { getAuthToken, removeAuthToken } from '@/lib/auth'
import { parseParentChatReply } from '@/lib/parentchat-reply.mjs'

interface Message {
  id: string
  content: string
  role: 'user' | 'assistant'
  timestamp: Date
  helpful?: boolean
  source?: 'openai' | 'fallback'
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      content: 'Chào bạn! Bạn có thể hỏi ParentChat về hoạt động học hoặc sinh hoạt gia đình. Đừng gửi tên, địa chỉ, thông tin sức khỏe hay dữ liệu riêng tư của trẻ. ParentChat không thay thế chuyên gia y tế.',
      role: 'assistant',
      timestamp: new Date()
    }
  ])
  const [inputMessage, setInputMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [service, setService] = useState<'checking' | 'configured' | 'unavailable'>('checking')
  const [feedback, setFeedback] = useState<{ text: string; signIn?: boolean } | null>(null)
  const sessionId = useRef<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/v1/chat/status', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const data = response.ok ? await response.json() : null
        if (!controller.signal.aborted) setService(data?.configured === true ? 'configured' : 'unavailable')
      })
      .catch(() => {
        if (!controller.signal.aborted) setService('unavailable')
      })
    return () => controller.abort()
  }, [])

  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSendMessage = async () => {
    const question = inputMessage.trim()
    if (!question || isLoading || service !== 'configured') return

    const token = getAuthToken()
    if (!token) {
      setFeedback({ text: 'Bạn cần đăng nhập để gửi câu hỏi.', signIn: true })
      return
    }

    sessionId.current ??= crypto.randomUUID()
    setFeedback(null)
    setInputMessage('')
    setMessages(prev => [...prev, {
      id: crypto.randomUUID(), content: question, role: 'user', timestamp: new Date()
    }])
    setIsLoading(true)

    try {
      const response = await fetch('/api/v1/chat/query', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ message: question, session_id: sessionId.current })
      })
      if (response.status === 401) {
        removeAuthToken()
        setFeedback({ text: 'Phiên đăng nhập đã hết hạn. Câu hỏi chưa được xử lý.', signIn: true })
        return
      }
      if (response.status === 503) {
        setService('unavailable')
        return
      }
      const reply = response.ok ? parseParentChatReply(await response.json()) : null
      if (!reply) throw new Error('No verified chat reply')
      setMessages(prev => [...prev, {
        id: crypto.randomUUID(), content: reply.text, source: reply.source,
        role: 'assistant', timestamp: new Date()
      }])
    } catch {
      setFeedback({ text: 'Chưa nhận được câu trả lời xác thực. ParentChat không tự tạo câu trả lời dự phòng.' })
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  const handleSuggestedQuestion = (question: string) => {
    setInputMessage(question)
  }

  const handleCopyMessage = (content: string) => {
    navigator.clipboard.writeText(content)
    // You could add a toast notification here
  }

  const handleMarkHelpful = (messageId: string) => {
    setMessages(prev => prev.map(msg => 
      msg.id === messageId ? { ...msg, helpful: !msg.helpful } : msg
    ))
  }

  const handleNewChat = () => {
    if (isLoading) return
    sessionId.current = null
    setFeedback(null)
    setMessages([{
      id: '1',
      content: 'Chào bạn! Bạn có thể hỏi ParentChat về hoạt động học hoặc sinh hoạt gia đình. Đừng gửi tên, địa chỉ, thông tin sức khỏe hay dữ liệu riêng tư của trẻ. ParentChat không thay thế chuyên gia y tế.',
      role: 'assistant',
      timestamp: new Date()
    }])
    setInputMessage('')
  }

  const suggestedQuestions = [
    {
      icon: '😴',
      text: 'Làm sao để tạo thói quen đọc truyện buổi tối?',
      category: 'Giấc ngủ'
    },
    {
      icon: '🍎',
      text: 'Ý tưởng chuẩn bị bữa ăn cùng gia đình',
      category: 'Dinh dưỡng'
    },
    {
      icon: '📚',
      text: 'Hoạt động phát triển trí tuệ cho trẻ 2 tuổi',
      category: 'Giáo dục'
    },
    {
      icon: '🤒',
      text: 'Trò chơi đơn giản cho cả gia đình',
      category: 'Hoạt động'
    }
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-purple-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
              <span className="text-white text-xl">🤖</span>
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">ParentChat AI</h1>
              <p className="text-sm text-gray-500">Trợ lý AI chuyên về nuôi dạy con</p>
            </div>
          </div>
          <div className="flex items-center space-x-3">
            <button
              onClick={handleNewChat}
              disabled={isLoading}
              className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              title="Cuộc trò chuyện mới"
            >
              <span className="text-lg">🔄</span>
            </button>
            <Link
              href="/communities"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
            >
              💬 Tham gia cộng đồng
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-6">
        {/* Suggested Questions - Only show when messages is just the welcome message */}
        {messages.length === 1 && (
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <span className="mr-2">💡</span>
              Câu hỏi gợi ý
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {suggestedQuestions.map((question, index) => (
                <button
                  key={index}
                  onClick={() => handleSuggestedQuestion(question.text)}
                  className="text-left p-4 bg-white rounded-xl border border-gray-200 hover:border-blue-300 hover:shadow-md transition-all duration-200 group"
                >
                  <div className="flex items-start space-x-3">
                    <span className="text-2xl">{question.icon}</span>
                    <div className="flex-1">
                      <div className="text-sm text-blue-600 font-medium mb-1">{question.category}</div>
                      <div className="text-gray-900 font-medium">{question.text}</div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Chat Messages */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col h-[600px]">
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'} group`}
              >
                <div className={`flex space-x-3 max-w-3xl ${message.role === 'user' ? 'flex-row-reverse space-x-reverse' : ''}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                    message.role === 'user' 
                      ? 'bg-blue-600 text-white' 
                      : 'bg-gradient-to-br from-purple-500 to-blue-600 text-white'
                  }`}>
                    <span className="text-sm">
                      {message.role === 'user' ? '👤' : '🤖'}
                    </span>
                  </div>
                  <div className={`relative px-4 py-3 rounded-2xl ${
                    message.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-900'
                  }`}>
                    {message.source === 'fallback' && <p className="mb-1 text-xs font-semibold text-amber-800">Gợi ý có sẵn · Không phải AI</p>}
                    <div className="whitespace-pre-wrap break-words">{message.content}</div>
                    <div className={`text-xs mt-2 ${
                      message.role === 'user' ? 'text-blue-100' : 'text-gray-500'
                    }`}>
                      {message.timestamp.toLocaleTimeString('vi-VN', { 
                        hour: '2-digit', 
                        minute: '2-digit' 
                      })}
                    </div>
                    
                    {message.role === 'assistant' && (
                      <div className="flex items-center space-x-2 mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => handleCopyMessage(message.content)}
                          className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
                          title="Sao chép"
                        >
                          <span className="text-sm">📋</span>
                        </button>
                        <button
                          onClick={() => handleMarkHelpful(message.id)}
                          className={`p-1 transition-colors ${
                            message.helpful 
                              ? 'text-green-600' 
                              : 'text-gray-400 hover:text-green-600'
                          }`}
                          title="Hữu ích"
                        >
                          <span className="text-sm">👍</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            
            {isLoading && (
              <div className="flex justify-start">
                <div className="flex space-x-3 max-w-3xl">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-blue-600 flex items-center justify-center">
                    <span className="text-white text-sm">🤖</span>
                  </div>
                  <div className="bg-gray-100 rounded-2xl px-4 py-3">
                    <div className="flex space-x-1">
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></div>
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></div>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div aria-live="polite" className="px-4">
            {service === 'checking' && <p className="text-sm text-gray-500">Đang kiểm tra cấu hình ParentChat…</p>}
            {service === 'unavailable' && <p className="text-sm text-amber-800">ParentChat chưa kết nối được với máy chủ. Không gửi câu hỏi và không hiện câu trả lời mẫu.</p>}
            {feedback && <p className="text-sm text-amber-800">{feedback.text} {feedback.signIn && <Link className="underline" href="/auth/login">Đăng nhập</Link>}</p>}
          </div>

          {/* Input */}
          <div className="border-t border-gray-200 p-4">
            <div className="flex space-x-3">
              <textarea
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Hỏi tôi về nuôi dạy con... (Enter để gửi, Shift+Enter để xuống dòng)"
                className="flex-1 px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none max-h-32"
                rows={1}
                disabled={isLoading || service !== 'configured'}
                maxLength={2000}
              />
              <button
                onClick={handleSendMessage}
                disabled={!inputMessage.trim() || isLoading || service !== 'configured'}
                className="px-6 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center space-x-2"
              >
                <span>📤</span>
                <span className="hidden sm:inline">Gửi</span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer Info */}
        <div className="mt-6 text-center text-sm text-gray-500">
          <p>Không nhập thông tin riêng tư của trẻ. ParentChat không dùng để chẩn đoán hoặc tư vấn y tế.</p>
        </div>
      </div>
    </div>
  )
}
