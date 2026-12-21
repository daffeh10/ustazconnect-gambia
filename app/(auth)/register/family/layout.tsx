import type { Metadata } from 'next'
import type { ReactNode } from 'react'

// A sign-up form with nothing for a searcher to read, so it stays out of search results.
export const metadata: Metadata = {
  title: 'Create a Family Account | TutorConnect Gambia',
  robots: { index: false, follow: true },
}

export default function Layout({ children }: { children: ReactNode }) {
  return children
}
