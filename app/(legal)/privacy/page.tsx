import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Privacy Policy | TutorConnect Gambia',
  description:
    'How TutorConnect Gambia collects, uses and protects the personal information of families and tutors.',
  alternates: { canonical: '/privacy' },
}

export default function PrivacyPage() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-12">
      <Link href="/" className="text-sm text-emerald-600 hover:underline">
        ← Back to Home
      </Link>

      <h1 className="text-3xl font-bold text-gray-900 mt-6 mb-1">Privacy Policy</h1>
      <p className="text-sm text-gray-400 mb-8">Last updated: December 2026</p>

      <div className="text-base text-gray-700 leading-relaxed">
        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">What Data We Collect</h2>
        <p>
          We collect the personal information needed to run the platform. This may include your
          name, email address, phone number, location, profile details, and payment reference
          information linked to lessons or bookings.
        </p>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">How We Use Your Data</h2>
        <p>
          We use your data to match families with tutors, manage accounts, process booking-related
          actions, and send useful service updates. In some cases, we may use WhatsApp or similar
          contact details to send booking and support notifications.
        </p>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">Tutor Requests</h2>
        <p>
          When you ask us to find you a tutor, our team sees your name, number and notes so we can
          call you. Once our team has checked your request, we may also show the subject and your
          area on our public list of families looking for a tutor, so tutors can offer to help. We
          never show your name, phone number or your own notes there, and the request comes off the
          list once you have a tutor.
        </p>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">Your Privacy Rights</h2>
        <p>
          We aim to handle personal information responsibly and in line with The Gambia&apos;s
          Personal Data Protection and Privacy Act, 2025. You can contact us to request access,
          correction, or deletion of the personal data we hold about your account, subject to any
          records we must keep for disputes, fraud prevention, payments, or legal compliance.
        </p>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">How Long We Keep Data</h2>
        <p>
          We keep account, booking, payment, and support records for as long as they are reasonably
          needed to operate the platform, resolve disputes, prevent abuse, and meet legal or
          financial obligations. When data is no longer needed, we aim to delete it or reduce it to
          the minimum we must keep.
        </p>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">We Do Not Sell Your Data</h2>
        <p>
          TutorConnect Gambia does not sell your personal information to advertisers, brokers, or
          any outside company. We only use your data to operate and improve the platform.
        </p>

        <h2 className="text-xl font-semibold text-gray-900 mt-8 mb-3">Account Deletion</h2>
        <p>
          If you want your account removed, use the account settings page or email
          tutorconnectgambia@gmail.com. We may keep limited records when required for disputes,
          fraud prevention, or legal compliance.
        </p>
        <Link href="/account/settings" className="mt-3 inline-flex text-emerald-700 hover:underline">
          Open account settings
        </Link>
      </div>
    </main>
  )
}
