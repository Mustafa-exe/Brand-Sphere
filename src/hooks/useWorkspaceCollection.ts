import { useEffect, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useAuth } from '@/hooks/useAuth'

export function useWorkspaceCollection<T extends { id: string }>(collectionName: string) {
  const { userData, loading: authLoading } = useAuth()
  const workspaceId = userData?.workspaceId
  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    if (!workspaceId) {
      setItems([])
      setLoading(authLoading)
      setError(null)
      return
    }

    setLoading(true)
    const records = collection(db, 'workspaces', workspaceId, collectionName)
    return onSnapshot(records, (snapshot) => {
      setItems(snapshot.docs.map((record) => ({
        ...record.data(),
        id: record.id,
      }) as T))
      setError(null)
      setLoading(false)
    }, (snapshotError) => {
      console.error(`Unable to load workspace ${collectionName}`, snapshotError)
      setError(snapshotError)
      setLoading(false)
    })
  }, [authLoading, collectionName, workspaceId])

  return { items, loading, error, workspaceId }
}
