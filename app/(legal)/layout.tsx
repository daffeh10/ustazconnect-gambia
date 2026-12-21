import type { ReactNode } from 'react'
import Footer from '@/app/components/Footer'
import Header from '@/app/components/Header'

// The legal pages share the site's header and footer, so a visitor who lands on
// one from a search can carry on to the rest of the site.
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white">
      <Header />
      {children}
      <Footer />
    </div>
  )
}
