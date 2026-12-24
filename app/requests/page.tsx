import type { Metadata } from 'next'
import Footer from '@/app/components/Footer'
import Header from '@/app/components/Header'
import TutorRequestForm from '@/app/components/TutorRequestForm'
import { loadPublicTutorRequests } from '@/lib/public-tutors'
import { formatPostedAgo } from '@/lib/tutor-requests'
import RequestBoard, { type BoardRequest } from './RequestBoard'

export const metadata: Metadata = {
  title: 'Families Looking for a Tutor | Tutoring Jobs in The Gambia',
  description:
    'Families across The Gambia who asked TutorConnect to find them a tutor. If you teach the subject in their area, offer to help and we will introduce you.',
  alternates: { canonical: '/requests' },
}

// A request an admin approves shows up within a minute.
export const revalidate = 60

export default async function RequestsPage() {
  const requests = await loadPublicTutorRequests()
  const now = new Date()
  const boardRequests: BoardRequest[] = (requests ?? []).map((request) => ({
    ...request,
    postedAgo: formatPostedAgo(request.published_at, now),
  }))

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />

      <main className="mx-auto max-w-3xl px-4 py-10 md:py-12">
        <h1 className="text-3xl font-bold text-gray-900">Families looking for a tutor</h1>
        <p className="mt-3 text-gray-600">
          These families asked TutorConnect to find them a tutor. If you can teach one of
          them, tap &ldquo;I can teach this&rdquo; and we will call the family and introduce
          you. We never show a family&rsquo;s name or number here.
        </p>

        <div className="mt-8">
          {requests === null ? (
            <div className="rounded-xl border border-gray-100 bg-white p-6 text-gray-600 shadow-sm">
              We could not load the requests just now. Please refresh the page in a minute.
            </div>
          ) : (
            <RequestBoard requests={boardRequests} />
          )}
        </div>

        <section className="mt-14 border-t border-gray-200 pt-10">
          <TutorRequestForm source="/requests" heading="Looking for a tutor yourself?" />
        </section>
      </main>

      <Footer />
    </div>
  )
}
