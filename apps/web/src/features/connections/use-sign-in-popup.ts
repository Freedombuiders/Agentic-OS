import { useCallback, useEffect, useRef, useState } from 'react'
import type { Connection } from '@aios/shared'
import { useConnections } from './api'

export type PopupState = 'idle' | 'waiting' | 'done' | 'failed'

/**
 * Mở cửa sổ đăng nhập OAuth và chờ kết nối thành `ok`.
 * Nghe message {type:'aios-connection', id, ok} từ trang callback, đồng thời hỏi lại danh sách mỗi 2 giây.
 */
export function useSignInPopup(onDone: (c: Connection | undefined) => void) {
  const [state, setState] = useState<PopupState>('idle')
  const [id, setId] = useState<string | null>(null)
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null)
  const win = useRef<Window | null>(null)
  const doneRef = useRef(onDone)
  useEffect(() => { doneRef.current = onDone })
  const list = useConnections(state === 'waiting')
  const conn = list.data?.connections.find((c) => c.id === id)

  const finish = useCallback((s: PopupState) => {
    setState(s)
    if (s === 'done') doneRef.current(conn)
  }, [conn])

  const start = useCallback((connId: string, url: string) => {
    setId(connId)
    setBlockedUrl(null)
    const w = window.open(url, 'aios-oauth', 'width=560,height=760')
    win.current = w
    if (!w) setBlockedUrl(url)
    setState('waiting')
  }, [])

  const reset = useCallback(() => {
    setState('idle'); setId(null); setBlockedUrl(null)
    try { win.current?.close() } catch { /* bỏ qua */ }
    win.current = null
  }, [])

  useEffect(() => {
    if (state !== 'waiting') return
    function onMsg(e: MessageEvent) {
      const d = e.data as { type?: string; id?: string; ok?: boolean } | null
      if (d?.type !== 'aios-connection' || (d.id && d.id !== id)) return
      void list.refetch()
      if (d.ok === false) setState('failed')
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [state, id, list])

  useEffect(() => {
    if (state !== 'waiting' || !conn) return
    if (conn.status === 'ok') {
      const t = setTimeout(() => finish('done'), 0)
      return () => clearTimeout(t)
    }
  }, [state, conn, finish])

  // Cửa sổ đã đóng mà vẫn chưa ok: hỏi lại một lần rồi báo lỗi.
  useEffect(() => {
    if (state !== 'waiting' || blockedUrl) return
    const t = setInterval(() => {
      if (win.current && win.current.closed) {
        clearInterval(t)
        void list.refetch().then((r) => {
          const c = r.data?.connections.find((x) => x.id === id)
          setState(c?.status === 'ok' ? 'done' : 'failed')
          if (c?.status === 'ok') doneRef.current(c)
        })
      }
    }, 1000)
    return () => clearInterval(t)
  }, [state, blockedUrl, id, list])

  return { state, conn, blockedUrl, start, reset }
}
