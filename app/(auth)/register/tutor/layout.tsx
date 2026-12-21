import type { Metadata } from 'next'
import type { ReactNode } from 'react'

// Tutor sign-up is a page we want found by teachers searching for work.
export const metadata: Metadata = {
  title: 'Create a Tutor Account | TutorConnect Gambia',
  description:
    'Teach in-person lessons across The Gambia. Create a free tutor account, set your own hourly rate, choose your areas and keep 95% of every lesson.',
  alternates: { canonical: '/register/tutor' },
}

export default function Layout({ children }: { children: ReactNode }) {
  return children
}
