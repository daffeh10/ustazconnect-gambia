import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Terms of Service | TutorConnect Gambia',
  description:
    'The terms for families and tutors using TutorConnect Gambia, including fees, bookings, payments and account rules.',
  alternates: { canonical: '/terms' },
}

export default function TermsPage() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-12">
      <Link href="/" className="text-sm text-emerald-600 hover:underline">
        ← Back to Home
      </Link>

      <h1 className="text-3xl font-bold text-gray-900 mt-6 mb-1">Terms of Service</h1>
      <p className="text-sm text-gray-400 mb-8">Last updated: May 2026</p>

      <div className="text-base text-gray-700 leading-relaxed">
        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">What TutorConnect Gambia Does</h2>
        <p>
          TutorConnect Gambia helps families and students find in-person tutors across The Gambia.
          We introduce tutors and learners, support bookings, and help manage trust and communication
          on the platform. We are not a school and we do not guarantee exam results.
        </p>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">Platform Fees</h2>
        <p>
          Families currently see a 3% service fee added to the tutor subtotal on platform bookings.
          Tutors currently pay a 5% commission on lesson earnings processed through the platform.
          Any fee shown during booking or payment checkout is the amount that applies to that transaction.
        </p>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">Rules for Tutors</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>Show up on time and give proper notice if you need to cancel.</li>
          <li>Be honest about your qualifications, experience, and subjects.</li>
          <li>Behave professionally in family homes and around students.</li>
          <li>Do not ask families to pay you directly outside the platform.</li>
        </ul>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">Rules for Families</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>Pay agreed fees on time and use the proper booking process.</li>
          <li>Treat tutors respectfully and provide a safe learning environment.</li>
          <li>Give accurate information about the student and lesson needs.</li>
          <li>Report serious concerns honestly and without abuse.</li>
        </ul>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">Disputes</h2>
        <p>
          If there is a disagreement about attendance, conduct, or payments, contact us at
          tutorconnectgambia@gmail.com. We review the issue and aim to respond within 7 days.
        </p>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">Payments and Refunds</h2>
        <p>
          Booking totals, including any service fee, are shown before payment. If a payment issue,
          no-show, or serious dispute happens, contact us promptly so we can review the case under
          our refund and support process.
        </p>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">Suspension and Removal</h2>
        <p>
          We may suspend or remove accounts for off-platform payments, abuse, repeated no-shows,
          false qualifications, harassment, or any conduct that puts students or families at risk.
        </p>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">Governing Law</h2>
        <p>These terms are governed by the laws of the Republic of The Gambia.</p>
      </div>
    </main>
  )
}
