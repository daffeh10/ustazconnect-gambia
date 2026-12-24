import type { Metadata } from 'next'
import Link from 'next/link'
import Footer from '@/app/components/Footer'
import Header from '@/app/components/Header'
import { PRICING } from '@/lib/pricing'

const TUTOR_SHARE_PERCENT = Math.round((1 - PRICING.tutorCommissionRate) * 100)
const COMMISSION_PERCENT = Math.round(PRICING.tutorCommissionRate * 100)
const EXAMPLE_MONTHLY_FEE = 2000
const EXAMPLE_TUTOR_SHARE = Math.round(EXAMPLE_MONTHLY_FEE * (1 - PRICING.tutorCommissionRate))

export const metadata: Metadata = {
  title: 'Teach with TutorConnect Gambia | Become a Tutor',
  description: `Join TutorConnect Gambia as a tutor. Set your own price, keep ${TUTOR_SHARE_PERCENT}% of every lesson, and get paid for lessons families have already paid for. Free to join.`,
  alternates: { canonical: '/register' },
}

const BENEFITS = [
  {
    title: `You keep ${TUTOR_SHARE_PERCENT}%`,
    description: `We take ${COMMISSION_PERCENT}% when you are paid and nothing else. On a GMD ${EXAMPLE_MONTHLY_FEE.toLocaleString()} monthly booking you receive GMD ${EXAMPLE_TUTOR_SHARE.toLocaleString()}.`,
  },
  {
    title: 'The family pays first',
    description:
      'A family pays TutorConnect before lessons begin and we hold the money for you. You do not chase fees at the end of the month.',
  },
  {
    title: 'Free to join',
    description:
      'No registration fee and no monthly charge. You pay commission only on lessons you have taught.',
  },
  {
    title: 'You set the terms',
    description:
      'Choose your subjects, your hourly rate or a flat monthly package, the days you teach and the areas you will travel to.',
  },
]

const STEPS = [
  {
    title: 'Create your profile',
    description:
      'About ten minutes on your phone: your subjects, area, price and a short introduction. A clear photo and a certificate help families choose you.',
  },
  {
    title: 'We review it',
    description:
      'We check your details and aim to reply within 5 working days. If something is missing, we tell you exactly what.',
  },
  {
    title: 'Families send requests',
    description:
      'You get an email when a family asks for lessons. Accept or decline from your dashboard.',
  },
  {
    title: 'Teach and get paid',
    description: `Lesson earnings are paid monthly, after the month ends. A first intro session pays GMD ${PRICING.trialFeeAmount.toLocaleString()} for your transport, with no commission.`,
  },
]

const QUESTIONS = [
  {
    question: 'Who can see my details?',
    answer:
      'Families see your first name and the first letter of your surname, your area, subjects and price. Your phone number is shared with a family only after they book you. We never show your home address.',
  },
  {
    question: 'Do I need a degree?',
    answer:
      'No. University students, school teachers, Quran teachers and subject specialists all teach here. Tell us what you studied and where; a certificate or study proof earns your profile a higher review label.',
  },
  {
    question: 'I teach Quran and prefer Arabic. Can I register?',
    answer: 'Yes. The registration form is available in Arabic.',
  },
]

export default function TeachWithUsPage() {
  return (
    <div className="min-h-screen bg-white">
      <Header />

      <main>
        <section className="border-b border-emerald-100 bg-emerald-50">
          <div className="mx-auto max-w-4xl px-4 py-12 text-center md:py-16">
            <p className="mb-3 text-sm font-semibold uppercase text-emerald-700">
              For tutors and teachers
            </p>
            <h1 className="text-3xl font-bold text-gray-950 md:text-5xl">
              Teach families near you, and be sure you get paid
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-lg text-gray-600">
              TutorConnect Gambia brings you families who are looking for a tutor and
              collects the fee before your first lesson.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/register/tutor"
                className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-emerald-600 px-6 py-3 font-semibold text-white transition-colors hover:bg-emerald-700 sm:w-auto"
              >
                Create Tutor Account
              </Link>
              <Link
                href="/register/tutor/ar"
                lang="ar"
                dir="rtl"
                className="inline-flex min-h-12 w-full items-center justify-center rounded-lg border border-gray-300 bg-white px-6 py-3 font-semibold text-gray-800 transition-colors hover:bg-gray-50 sm:w-auto"
              >
                التسجيل بالعربية
              </Link>
            </div>
            <Link
              href="/requests"
              className="mt-5 inline-flex min-h-12 items-center font-semibold text-emerald-700 hover:text-emerald-800"
            >
              See families looking for a tutor right now
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12 md:py-14">
          <h2 className="text-2xl font-bold text-gray-950">Why tutors join</h2>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BENEFITS.map((benefit) => (
              <div
                key={benefit.title}
                className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm"
              >
                <h3 className="font-semibold text-gray-950">{benefit.title}</h3>
                <p className="mt-2 text-sm text-gray-600">{benefit.description}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y border-gray-200 bg-gray-50">
          <div className="mx-auto max-w-6xl px-4 py-12 md:py-14">
            <h2 className="text-2xl font-bold text-gray-950">How it works</h2>
            <ol className="mt-7 grid gap-8 md:grid-cols-4">
              {STEPS.map((step, index) => (
                <li key={step.title}>
                  <span className="text-sm font-bold text-emerald-700">STEP {index + 1}</span>
                  <h3 className="mt-2 font-semibold text-gray-950">{step.title}</h3>
                  <p className="mt-2 text-sm text-gray-600">{step.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-4 py-12 md:py-14">
          <h2 className="text-2xl font-bold text-gray-950">Common questions</h2>
          <dl className="mt-7 space-y-6">
            {QUESTIONS.map((item) => (
              <div key={item.question}>
                <dt className="font-semibold text-gray-950">{item.question}</dt>
                <dd className="mt-2 text-gray-600">{item.answer}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-8 text-sm text-gray-600">
            Read the{' '}
            <Link href="/tutor-conduct" className="font-medium text-emerald-700 hover:underline">
              tutor code of conduct
            </Link>{' '}
            before you apply. Every tutor agrees to it.
          </p>
        </section>

        <section className="bg-emerald-700">
          <div className="mx-auto max-w-4xl px-4 py-12 text-center text-white md:py-14">
            <h2 className="text-2xl font-bold">Ready to start?</h2>
            <p className="mx-auto mt-4 max-w-2xl text-emerald-50">
              Create your profile today. Looking for a tutor instead?{' '}
              <Link href="/find-tutor" className="font-semibold underline">
                Browse tutors
              </Link>
              .
            </p>
            <Link
              href="/register/tutor"
              className="mt-7 inline-flex min-h-12 items-center justify-center rounded-lg bg-white px-6 py-3 font-semibold text-emerald-800 hover:bg-emerald-50"
            >
              Create Tutor Account
            </Link>
            <p className="mt-6 text-sm text-emerald-50">
              Already registered?{' '}
              <Link href="/login" className="font-semibold underline">
                Sign in
              </Link>
            </p>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
