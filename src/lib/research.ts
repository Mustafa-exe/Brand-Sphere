import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import type { SavedResearch } from '@/lib/workspaceData'

export async function saveResearchItem(
  workspaceId: string,
  sourceId: string,
  item: Omit<SavedResearch, 'id' | 'pinned'>,
): Promise<boolean> {
  const id = `${item.type.toLowerCase()}-${sourceId}`
  const reference = doc(db, 'workspaces', workspaceId, 'library', id)
  const existing = await getDoc(reference)
  if (existing.exists()) return false

  await setDoc(reference, { ...item, pinned: false, savedAt: new Date().toISOString() })
  return true
}
