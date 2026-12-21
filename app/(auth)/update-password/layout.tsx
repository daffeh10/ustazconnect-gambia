import type { Metadata } from 'next'
import type { ReactNode } from 'react'

// A private page: kept out of search results, but its links are still followed.
export const metadata: Metadata = {
  title: 'Choose a New Password | TutorConnect Gambia',
  robots: { index: false, follow: true },
}

export default function Layout({ children }: { children: ReactNode }) {
  return children
}
