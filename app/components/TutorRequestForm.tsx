'use client'

import { useState, type FormEvent } from 'react'
import CaptchaWidget, { useCaptcha } from '@/app/components/CaptchaWidget'
import { CAPTCHA_WAIT_MESSAGE } from '@/lib/captcha'

interface TutorRequestFormProps {
  defaultSubject?: string
  defaultLocation?: string
  /** Where the request came from, so we can see which pages produce leads. */
  source: string
  heading?: string
}

interface TutorRequestResponse {
  ok?: boolean
  error?: string
}

const INPUT_CLASSES =
  'min-h-12 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500'

export default function TutorRequestForm({
  defaultSubject = '',
  defaultLocation = '',
  source,
  heading = 'Tell us what you need and we will find a tutor for you',
}: TutorRequestFormProps) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [subject, setSubject] = useState(defaultSubject)
  const [location, setLocation] = useState(defaultLocation)
  const [details, setDetails] = useState('')
  // Hidden from people; bots that fill every field reveal themselves here.
  const [website, setWebsite] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSent, setIsSent] = useState(false)
  const [error, setError] = useState('')
  const captcha = useCaptcha()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (phone.replace(/\D/g, '').length < 7) {
      setError('Please enter a phone number we can reach you on.')
      return
    }

    if (captcha.isWaiting) {
      setError(CAPTCHA_WAIT_MESSAGE)
      return
    }

    setError('')
    setIsSubmitting(true)

    try {
      const response = await fetch('/api/tutor-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone,
          subject,
          location,
          details,
          website,
          source,
          captchaToken: captcha.takeToken() ?? '',
        }),
      })
      const payload = (await response.json()) as TutorRequestResponse

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || 'Could not send your request.')
      }

      setIsSent(true)
    } catch (submitError) {
      console.error('Tutor request failed', submitError)
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Could not send your request. Please try again.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isSent) {
    return (
      <div
        role="status"
        className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-left"
      >
        <h2 className="text-lg font-semibold text-gray-900">We have your request</h2>
        <p className="mt-2 text-gray-700">
          We will look for a tutor who teaches {subject.trim() || 'what you need'}
          {location.trim() ? ` around ${location.trim()}` : ''} and call or message you on{' '}
          {phone.trim()}. You do not pay anything until you choose a tutor.
        </p>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-gray-100 bg-white p-5 text-left shadow-sm sm:p-6"
    >
      <h2 className="text-lg font-semibold text-gray-900">{heading}</h2>
      <p className="mt-1 text-sm text-gray-600">
        Leave your number and we will contact you when we have a match. It is free to ask.
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="request-name" className="mb-1 block text-sm font-medium text-gray-700">
            Your name
          </label>
          <input
            id="request-name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={INPUT_CLASSES}
            autoComplete="name"
            maxLength={120}
            required
          />
        </div>
        <div>
          <label htmlFor="request-phone" className="mb-1 block text-sm font-medium text-gray-700">
            Phone or WhatsApp number
          </label>
          <input
            id="request-phone"
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className={INPUT_CLASSES}
            placeholder="+220 XXX XXXX"
            autoComplete="tel"
            maxLength={30}
            required
          />
        </div>
        <div>
          <label htmlFor="request-subject" className="mb-1 block text-sm font-medium text-gray-700">
            Subject or exam
          </label>
          <input
            id="request-subject"
            type="text"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            className={INPUT_CLASSES}
            placeholder="Maths, Quran, WASSCE..."
            maxLength={100}
            required
          />
        </div>
        <div>
          <label htmlFor="request-location" className="mb-1 block text-sm font-medium text-gray-700">
            Your area
          </label>
          <input
            id="request-location"
            type="text"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            className={INPUT_CLASSES}
            placeholder="Bakau, Brikama, Sukuta..."
            maxLength={100}
            required
          />
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="request-details" className="mb-1 block text-sm font-medium text-gray-700">
          Anything else we should know? (optional)
        </label>
        <textarea
          id="request-details"
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          rows={3}
          className={INPUT_CLASSES}
          placeholder="Grade or age, preferred days, male or female tutor."
          maxLength={1000}
        />
      </div>

      <div className="hidden" aria-hidden="true">
        <label htmlFor="request-website">Website</label>
        <input
          id="request-website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>

      <div className="mt-4">
        <CaptchaWidget action="tutor_request" {...captcha.widgetProps} />
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="mt-5 min-h-12 w-full rounded-lg bg-emerald-600 px-6 py-3 font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? 'Sending...' : 'Find Me a Tutor'}
      </button>
      <p className="mt-3 text-xs text-gray-500">
        We use your number only to contact you about this request. To find you a tutor
        faster, we may show the subject and your area to tutors on TutorConnect. Never your
        name or number.
      </p>
    </form>
  )
}
