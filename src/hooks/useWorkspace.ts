import { useEffect, useState } from 'react'
import { doc, getDoc, collection, getDocs } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useAuth } from './useAuth'

interface Workspace {
  id: string
  name: string
  domain: string
  sector: string
  size: string
  region: string
  description: string
  plan: string
  ownerUid: string
  createdAt: Date
}

interface Member {
  uid: string
  role: 'owner' | 'admin' | 'analyst' | 'viewer'
  status: 'active' | 'invited' | 'suspended'
}

export function useWorkspace() {
  const { userData } = useAuth()
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!userData?.workspaceId) {
      setLoading(false)
      return
    }

    const fetchWorkspace = async () => {
      try {
        const workspaceDoc = await getDoc(doc(db, 'workspaces', userData.workspaceId))
        if (workspaceDoc.exists()) {
          setWorkspace({ id: workspaceDoc.id, ...workspaceDoc.data() } as Workspace)
          
          // Fetch members
          const membersSnapshot = await getDocs(
            collection(db, 'workspaces', userData.workspaceId, 'members')
          )
          const membersList = membersSnapshot.docs.map(doc => ({
            uid: doc.id,
            ...doc.data()
          } as Member))
          setMembers(membersList)
        }
      } catch (error) {
        console.error('Error fetching workspace:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchWorkspace()
  }, [userData?.workspaceId])

  return {
    workspace,
    members,
    loading,
    isOwner: userData?.role === 'owner',
    isAdmin: userData?.role === 'owner' || userData?.role === 'admin',
    canWrite: userData?.role === 'owner' || userData?.role === 'admin' || userData?.role === 'analyst',
  }
}
