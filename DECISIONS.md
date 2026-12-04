# Brand Sphere — Implementation Decisions

This document tracks design ambiguities and implementation choices made during development.

## Design System
- **Border colors**: Using `#E5E7EB` as primary border color (matches design system), `#E2E8F0` as secondary for form inputs
- **Control radius**: 6px for buttons/inputs/chips as specified in DESIGN.md
- **Card radius**: 8px for structural containers as specified in DESIGN.md
- **Focus states**: Using 1px ring with primary color instead of blurred halos per design requirements

## Component Architecture
- **UI primitives**: Building reusable components in `components/ui/` to avoid code duplication
- **Layout components**: Shared shell (AppShell, Sidebar, Topbar) built once and reused across all authenticated routes
- **Type safety**: Strict TypeScript with proper prop types for all components

## Date/Time Handling
- Using `date-fns` for date manipulation and formatting
- Default date ranges: 7D, 30D, 90D as shown in designs

## State Management
- **Global UI state**: Zustand for sidebar collapse, date range, sector filters
- **Server state**: TanStack Query for Firebase data fetching and caching
- **Auth state**: Firebase Auth SDK with custom hooks

## Data Model
- Following multi-tenant structure under `workspaces/{wid}` as specified in brief
- All subcollections inherit workspace membership via Firestore rules

## Icons
- Using Material Symbols Outlined font as specified (not lucide-react)
- Icon names preserved from design HTML files
