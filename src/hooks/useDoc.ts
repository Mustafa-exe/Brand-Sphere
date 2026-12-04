import { useEffect, useState } from 'react'
import { doc, onSnapshot, DocumentData } from 'firebase/firestore'
import { db } from '@/lib/firebase'

export function useDoc<T = DocumentData>(path: string, id: string) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    if (!id) {
      setLoading(false)
      return
    }

    const unsubscribe = onSnapshot(
      doc(db, path, id),
      (snapshot) => {
        if (snapshot.exists()) {
          setData({ id: snapshot.id, ...snapshot.data() } as T)
        } else {
          setData(null)
        }
        setLoading(false)
      },
      (err) => {
        console.error('Document error:', err)
        setError(err as Error)
        setLoading(false)
      }
    )

    return unsubscribe
  }, [path, id])

  return { data, loading, error }
}
