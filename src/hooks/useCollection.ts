import { useEffect, useState } from 'react'
import { 
  collection, 
  query, 
  onSnapshot, 
  QueryConstraint,
  DocumentData 
} from 'firebase/firestore'
import { db } from '@/lib/firebase'

export function useCollection<T = DocumentData>(
  path: string,
  ...queryConstraints: QueryConstraint[]
) {
  const [data, setData] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    const q = query(collection(db, path), ...queryConstraints)
    
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as T))
        setData(items)
        setLoading(false)
      },
      (err) => {
        console.error('Collection error:', err)
        setError(err as Error)
        setLoading(false)
      }
    )

    return unsubscribe
  }, [path, ...queryConstraints.map(c => JSON.stringify(c))])

  return { data, loading, error }
}
