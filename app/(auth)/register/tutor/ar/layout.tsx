import type { Metadata } from 'next'
import type { ReactNode } from 'react'

// The Arabic sign-up form, for Quran teachers who do not read English.
export const metadata: Metadata = {
  title: 'التسجيل كمعلم — Create a Tutor Account in Arabic | TutorConnect Gambia',
  description:
    'سجّل كمعلم قرآن أو لغة عربية في غامبيا. Register as a Quran or Arabic tutor in The Gambia using the Arabic sign-up form.',
  alternates: { canonical: '/register/tutor/ar' },
}

export default function Layout({ children }: { children: ReactNode }) {
  return children
}
