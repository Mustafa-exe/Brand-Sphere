import { create } from 'zustand'

interface UIState {
  sidebarCollapsed: boolean
  toggleSidebar: () => void
  
  dateRange: '7D' | '30D' | '90D'
  setDateRange: (range: '7D' | '30D' | '90D') => void
  
  sectorFilter: string
  setSectorFilter: (sector: string) => void
  
  searchOpen: boolean
  setSearchOpen: (open: boolean) => void
}

export const useUIStore = create<UIState>((set) => ({
  sidebarCollapsed: false,
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  
  dateRange: '30D',
  setDateRange: (range) => set({ dateRange: range }),
  
  sectorFilter: 'B2B Enterprise SaaS',
  setSectorFilter: (sector) => set({ sectorFilter: sector }),
  
  searchOpen: false,
  setSearchOpen: (open) => set({ searchOpen: open }),
}))
