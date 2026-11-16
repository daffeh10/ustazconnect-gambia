'use client'

import { FormEvent, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { createClient } from '@/lib/supabase/client'
import Avatar from '@/app/components/Avatar'
import { isTutorPubliclyVisible } from '@/lib/tutor-review'
import { computeBookingCharge, computePackageBookingCharge, computeTrialBookingCharge } from '@/lib/pricing'
import { trackFunnelEvent } from '@/lib/funnel'
import { DIASPORA_QURAN_ENABLED } from '@/lib/features'
import { getTutorSubjectOptions } from '@/lib/tutor-subjects'

interface TutorProfile {
  id: string
  name: string
  location: string | null
  subjects: string[] | null
  hourly_rate: number | null
  available_days: string[] | null
  profile_photo_url: string | null
  offers_online?: boolean | null
  verification_status?: string | null
  created_at: string | null
}

interface TutorPackage {
  id: string
  title: string
  description: string | null
  frequency_per_week: number
  hours_per_visit: number
  monthly_price: number
  additional_child_amount: number | null
}

const HOURS_OPTIONS = [4, 8, 12, 16]
const getBookingDraftKey = (tutorId: string) => `booking-draft:${tutorId}`

interface BookingDraft {
  selectedSubject: string
  hoursPerMonth: number
  preferredDays: string[]
  familyName: string
  familyPhone: string
  specialRequests: string
  lessonFormat: 'in_person' | 'online'
  bookingType: 'monthly' | 'trial'
  pricingModel: 'hourly' | 'package'
  packageId: string
  childrenCount: number
  timezone: string
}

export default function BookTutorPage() {
  const params = useParams<{ tutorId: string }>()
  const tutorId = typeof params?.tutorId === 'string' ? params.tutorId : ''
  const [supabase] = useState(() => createClient())
  const { user, role, profile, isLoading: isAuthLoading, openAuthModal } = useAuth()

  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [error, setError] = useState('')
  const [authError, setAuthError] = useState('')
  const [helperMessage, setHelperMessage] = useState('')
  const [tutor, setTutor] = useState<TutorProfile | null>(null)
  const [familyId, setFamilyId] = useState('')
  const [selectedSubject, setSelectedSubject] = useState('')
  const [hoursPerMonth, setHoursPerMonth] = useState(4)
  const [preferredDays, setPreferredDays] = useState<string[]>([])
  const [familyName, setFamilyName] = useState('')
  const [familyPhone, setFamilyPhone] = useState('')
  const [specialRequests, setSpecialRequests] = useState('')
  const [lessonFormat, setLessonFormat] = useState<'in_person' | 'online'>('in_person')
  const [bookingType, setBookingType] = useState<'monthly' | 'trial'>('monthly')
  const [pricingModel, setPricingModel] = useState<'hourly' | 'package'>('hourly')
  const [packages, setPackages] = useState<TutorPackage[]>([])
  const [packageId, setPackageId] = useState('')
  const [childrenCount, setChildrenCount] = useState(1)
  const [timezone, setTimezone] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadPage() {
      try {
        const { data: tutorData, error: tutorError } = await supabase
          .from('public_tutors')
          .select('id,name,location,subjects,hourly_rate,available_days,profile_photo_url,offers_online,verification_status,created_at')
          .eq('id', tutorId)
          .maybeSingle<TutorProfile>()

        if (tutorError) throw tutorError

        if (!isMounted) return

        if (
          !tutorData ||
          !isTutorPubliclyVisible({
            verificationStatus: tutorData.verification_status,
            createdAt: tutorData.created_at,
          })
        ) {
          setError('Tutor not found.')
          return
        }

        setTutor(tutorData)
        const requestedFormat =
          DIASPORA_QURAN_ENABLED &&
          typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('format') === 'online'
        setLessonFormat(requestedFormat && tutorData.offers_online ? 'online' : 'in_person')
        setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || '')
        if ((tutorData.subjects || []).length > 0) {
          setSelectedSubject(tutorData.subjects?.[0] || '')
        }

        const { data: packageData, error: packageError } = await supabase
          .from('public_tutor_packages')
          .select('id,title,description,frequency_per_week,hours_per_visit,monthly_price,additional_child_amount')
          .eq('tutor_id', tutorId)
          .order('monthly_price', { ascending: true })

        if (packageError) {
          const message = packageError.message.toLowerCase()
          if (!message.includes('tutor_packages') && !message.includes('schema cache') && !message.includes('does not exist')) {
            throw packageError
          }
        } else {
          const rows = (packageData ?? []) as TutorPackage[]
          setPackages(rows)
          if (rows[0]?.id) setPackageId(rows[0].id)
        }
      } catch (err) {
        console.error(err)
        if (isMounted) {
          setError('Could not load this booking page. Please refresh and try again.')
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void loadPage()

    return () => {
      isMounted = false
    }
  }, [supabase, tutorId])

  useEffect(() => {
    if (typeof window === 'undefined' || !tutorId) return

    try {
      // localStorage, not sessionStorage: the account-confirmation email opens
      // in a new tab, where a session-scoped draft would be gone and the family
      // would face an empty form again.
      const rawDraft = window.localStorage.getItem(getBookingDraftKey(tutorId))
      if (!rawDraft) return

      const draft = JSON.parse(rawDraft) as Partial<BookingDraft>

      if (typeof draft.selectedSubject === 'string') setSelectedSubject(draft.selectedSubject)
      if (typeof draft.hoursPerMonth === 'number') setHoursPerMonth(draft.hoursPerMonth)
      if (Array.isArray(draft.preferredDays)) setPreferredDays(draft.preferredDays.filter((item) => typeof item === 'string'))
      if (typeof draft.familyName === 'string') setFamilyName(draft.familyName)
      if (typeof draft.familyPhone === 'string') setFamilyPhone(draft.familyPhone)
      if (typeof draft.specialRequests === 'string') setSpecialRequests(draft.specialRequests)
      if (
        draft.lessonFormat === 'in_person' ||
        (DIASPORA_QURAN_ENABLED && draft.lessonFormat === 'online')
      ) {
        setLessonFormat(draft.lessonFormat)
      }
      if (draft.bookingType === 'trial' || draft.bookingType === 'monthly') setBookingType(draft.bookingType)
      if (draft.pricingModel === 'package' || draft.pricingModel === 'hourly') setPricingModel(draft.pricingModel)
      if (typeof draft.packageId === 'string') setPackageId(draft.packageId)
      if (typeof draft.childrenCount === 'number') setChildrenCount(Math.max(1, Math.floor(draft.childrenCount)))
      if (typeof draft.timezone === 'string') setTimezone(draft.timezone)
    } catch (draftError) {
      console.error('Failed to load booking draft', draftError)
    }
  }, [tutorId])

  useEffect(() => {
    if (!tutorId || typeof window === 'undefined') return

    const draft: BookingDraft = {
      selectedSubject,
      hoursPerMonth,
      preferredDays,
      familyName,
      familyPhone,
      specialRequests,
      lessonFormat,
      bookingType,
      pricingModel,
      packageId,
      childrenCount,
      timezone,
    }

    try {
      window.localStorage.setItem(getBookingDraftKey(tutorId), JSON.stringify(draft))
    } catch (draftError) {
      console.error('Failed to save booking draft', draftError)
    }
  }, [bookingType, childrenCount, familyName, familyPhone, hoursPerMonth, lessonFormat, packageId, preferredDays, pricingModel, selectedSubject, specialRequests, timezone, tutorId])

  useEffect(() => {
    const profileRecord = profile as Record<string, unknown> | null

    if (!user) {
      setFamilyId('')
      setAuthError('')
      return
    }

    if (role !== 'family') {
      setFamilyId('')
      setAuthError('Only Family/Student accounts can send booking requests.')
      return
    }

    setAuthError('')
    setFamilyId(user.id)
    setHelperMessage('You are signed in. Review your details below, then send your booking request.')

    const profileName =
      typeof profileRecord?.parent_name === 'string'
        ? profileRecord.parent_name
        : typeof user.user_metadata?.full_name === 'string'
          ? user.user_metadata.full_name.trim()
          : user.email?.split('@')[0] || 'Family'

    const profilePhone = typeof profileRecord?.phone === 'string' ? profileRecord.phone : user.phone || ''

    setFamilyName((current) => current.trim() || profileName)
    setFamilyPhone((current) => current.trim() || profilePhone)
  }, [profile, role, user])

  function togglePreferredDay(day: string) {
    setPreferredDays((prev) =>
      prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day]
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!tutor) {
      setError('Tutor details are missing. Please refresh and try again.')
      return
    }

    if (!selectedSubject) {
      setError('Please choose a subject.')
      return
    }

    if (!familyName.trim()) {
      setError('Please enter your name.')
      return
    }

    if (familyPhone.replace(/\D/g, '').length < 7) {
      setError('Please enter a phone number the tutor can reach you on.')
      return
    }

    if (bookingType === 'monthly' && pricingModel === 'package' && !packageId) {
      setError('Please choose a monthly package.')
      return
    }

    if (!user || !familyId) {
      setError('')
      setHelperMessage('Create your family account, or sign in, to send this request. Your booking details are saved on this page.')
      openAuthModal(`/book/${tutorId}`)
      return
    }

    if (role !== 'family') {
      setError('Please sign in with a Family/Student account to send this request.')
      return
    }

    setError('')
    setIsSubmitting(true)

    try {
      const response = await fetch('/api/bookings/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tutorId: tutor.id,
          subject: selectedSubject,
          familyName: familyName.trim(),
          familyPhone: familyPhone.trim() || null,
          specialRequests: specialRequests.trim() || null,
          preferredDays,
          bookingType,
          pricingModel,
          packageId,
          hoursPerMonth,
          childrenCount,
          lessonFormat,
          timezone,
        }),
      })
      const payload = (await response.json()) as { ok?: boolean; error?: string }

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || 'Could not send your booking request.')
      }

      try {
        window.localStorage.removeItem(getBookingDraftKey(tutorId))
      } catch (draftError) {
        console.error('Failed to clear booking draft', draftError)
      }

      trackFunnelEvent('booking_request_sent', {
        tutor_id: tutor.id,
        booking_type: bookingType,
      })
      setIsSuccess(true)
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Could not send your booking request. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const hourlyRate = tutor?.hourly_rate || 0
  const selectedPackage = packages.find((item) => item.id === packageId) || null
  const { monthlyTotal, serviceFee, grandTotal } =
    bookingType === 'trial'
      ? computeTrialBookingCharge()
      : pricingModel === 'package' && selectedPackage
        ? computePackageBookingCharge({
            monthlyPrice: selectedPackage.monthly_price,
            additionalChildAmount: selectedPackage.additional_child_amount,
            childrenCount,
          })
        : computeBookingCharge({ hourlyRate, hoursPerMonth, childrenCount })

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-12" aria-label="Loading booking options">
        <div className="mx-auto max-w-3xl space-y-5 rounded-lg border border-gray-200 bg-white p-6">
          <div className="h-16 w-64 animate-pulse rounded bg-gray-200" />
          <div className="h-24 animate-pulse rounded bg-gray-100" />
          <div className="h-32 animate-pulse rounded bg-gray-100" />
          <div className="h-48 animate-pulse rounded bg-gray-100" />
        </div>
      </div>
    )
  }

  if (error && !tutor) {
    return (
      <div className="min-h-screen bg-gray-50 py-12 px-4">
        <div className="max-w-3xl mx-auto">
          <Link href="/find-tutor" className="text-sm text-emerald-600 hover:underline">
            ← Back to tutors
          </Link>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8 mt-6 text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Tutor not found</h1>
            <p className="text-gray-600">The tutor you are trying to book does not exist.</p>
          </div>
        </div>
      </div>
    )
  }

  if (authError) {
    return (
      <div className="min-h-screen bg-gray-50 py-12 px-4">
        <div className="max-w-3xl mx-auto">
          <Link href={`/tutor/${tutorId}`} className="text-sm text-emerald-600 hover:underline">
            ← Back to tutor profile
          </Link>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8 mt-6 text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Booking unavailable</h1>
            <p className="text-gray-600">{authError}</p>
            <p className="text-sm text-gray-500 mt-4">Sign out and use a Family/Student account if you want to book this tutor.</p>
          </div>
        </div>
      </div>
    )
  }

  if (!tutor) {
    return null
  }

  const subjectOptions = getTutorSubjectOptions(tutor.subjects)

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-3xl mx-auto">
        <Link href={`/tutor/${tutor.id}`} className="text-sm text-emerald-600 hover:underline">
          ← Back to tutor profile
        </Link>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 md:p-8 mt-6">
          {!isSuccess ? (
            <>
              <div className="flex items-center gap-4 mb-8">
                <Avatar name={tutor.name} photoUrl={tutor.profile_photo_url} size="md" />
                <div>
                  <h1 className="text-3xl font-bold text-gray-900">{tutor.name}</h1>
                  <p className="text-gray-600 mt-1">{tutor.location || 'Location not available'}</p>
                </div>
              </div>

              {!isAuthLoading && !user && (
                <div className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  Fill in your request first. We only ask you to create an account when you send it, and you pay nothing until the tutor accepts.
                </div>
              )}

              {helperMessage && (
                <div className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  {helperMessage}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Booking type</label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex items-start gap-3 rounded-lg border border-gray-300 px-4 py-3">
                      <input
                        type="radio"
                        name="booking-type"
                        value="monthly"
                        checked={bookingType === 'monthly'}
                        onChange={() => setBookingType('monthly')}
                        className="mt-1 h-4 w-4 border-gray-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>
                        <span className="block text-sm font-medium text-gray-900">Monthly tutoring</span>
                        <span className="block text-sm text-gray-600">Book regular lessons for the month.</span>
                      </span>
                    </label>
                    <label className="flex items-start gap-3 rounded-lg border border-gray-300 px-4 py-3">
                      <input
                        type="radio"
                        name="booking-type"
                        value="trial"
                        checked={bookingType === 'trial'}
                        onChange={() => setBookingType('trial')}
                        className="mt-1 h-4 w-4 border-gray-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>
                        <span className="block text-sm font-medium text-gray-900">Intro session</span>
                        <span className="block text-sm text-gray-600">A 45-minute first meeting. GMD 150 plus the service fee.</span>
                      </span>
                    </label>
                  </div>
                </div>

                <div>
                  <label htmlFor="subject" className="block text-sm font-medium text-gray-700 mb-1">
                    Subject
                  </label>
                  <select
                    id="subject"
                    value={selectedSubject}
                    onChange={(event) => setSelectedSubject(event.target.value)}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    required
                  >
                    <option value="">Select a subject</option>
                    {subjectOptions.map((subject) => (
                      <option key={subject.value} value={subject.value}>
                        {subject.label}
                      </option>
                    ))}
                  </select>
                </div>

                {bookingType === 'monthly' && (
                  <>
                    {packages.length > 0 && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Pricing option</label>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="flex items-center gap-3 rounded-lg border border-gray-300 px-4 py-3">
                            <input
                              type="radio"
                              name="pricing-model"
                              checked={pricingModel === 'hourly'}
                              onChange={() => setPricingModel('hourly')}
                              className="h-4 w-4 border-gray-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <span className="text-sm text-gray-700">Hourly</span>
                          </label>
                          <label className="flex items-center gap-3 rounded-lg border border-gray-300 px-4 py-3">
                            <input
                              type="radio"
                              name="pricing-model"
                              checked={pricingModel === 'package'}
                              onChange={() => setPricingModel('package')}
                              className="h-4 w-4 border-gray-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <span className="text-sm text-gray-700">Flat monthly package</span>
                          </label>
                        </div>
                      </div>
                    )}

                    {pricingModel === 'package' && packages.length > 0 ? (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Monthly package</label>
                        <div className="space-y-3">
                          {packages.map((pkg) => (
                            <label key={pkg.id} className="flex items-start gap-3 rounded-lg border border-gray-300 px-4 py-3">
                              <input
                                type="radio"
                                name="package-id"
                                value={pkg.id}
                                checked={packageId === pkg.id}
                                onChange={() => setPackageId(pkg.id)}
                                className="mt-1 h-4 w-4 border-gray-300 text-emerald-600 focus:ring-emerald-500"
                              />
                              <span>
                                <span className="block text-sm font-medium text-gray-900">{pkg.title}</span>
                                <span className="block text-sm text-gray-600">
                                  {pkg.frequency_per_week}x/week, {pkg.hours_per_visit} hour{pkg.hours_per_visit === 1 ? '' : 's'} per visit · GMD {pkg.monthly_price.toLocaleString()}/month
                                </span>
                                {pkg.description && <span className="block text-sm text-gray-500 mt-1">{pkg.description}</span>}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label htmlFor="hours-per-month" className="block text-sm font-medium text-gray-700 mb-1">
                          Hours per month
                        </label>
                        <select
                          id="hours-per-month"
                          value={hoursPerMonth}
                          onChange={(event) => setHoursPerMonth(Number(event.target.value))}
                          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                        >
                          {HOURS_OPTIONS.map((hours) => (
                            <option key={hours} value={hours}>
                              {hours}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label htmlFor="children-count" className="block text-sm font-medium text-gray-700 mb-1">
                        Children learning together
                      </label>
                      <select
                        id="children-count"
                        value={childrenCount}
                        onChange={(event) => setChildrenCount(Number(event.target.value))}
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                      >
                        {[1, 2, 3, 4].map((count) => (
                          <option key={count} value={count}>
                            {count}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {DIASPORA_QURAN_ENABLED && tutor.offers_online && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Lesson format</label>
                    <div className="space-y-3">
                      <label className="flex items-center gap-3 rounded-lg border border-gray-300 px-4 py-3">
                        <input
                          type="radio"
                          name="lesson-format"
                          value="in_person"
                          checked={lessonFormat === 'in_person'}
                          onChange={() => setLessonFormat('in_person')}
                          className="h-4 w-4 border-gray-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-sm text-gray-700">In-person</span>
                      </label>
                      <label className="flex items-center gap-3 rounded-lg border border-gray-300 px-4 py-3">
                        <input
                          type="radio"
                          name="lesson-format"
                          value="online"
                          checked={lessonFormat === 'online'}
                          onChange={() => setLessonFormat('online')}
                          className="h-4 w-4 border-gray-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-sm text-gray-700">Online</span>
                      </label>
                    </div>
                    {lessonFormat === 'online' && (
                      <div className="mt-3 space-y-3">
                        <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                          Your tutor will contact you with a meeting link (WhatsApp, Zoom, or Google Meet)
                          before each lesson.
                        </p>
                        <div>
                          <label htmlFor="timezone" className="block text-sm font-medium text-gray-700 mb-1">
                            Your timezone
                          </label>
                          <input
                            id="timezone"
                            type="text"
                            value={timezone}
                            onChange={(event) => setTimezone(event.target.value)}
                            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                            placeholder="Example: Europe/London"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {(tutor.available_days || []).length > 0 && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Preferred days</label>
                    <div className="flex flex-wrap gap-2">
                      {(tutor.available_days || []).map((day) => {
                        const selected = preferredDays.includes(day)
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => togglePreferredDay(day)}
                            className={`min-h-12 px-4 py-2 rounded-lg text-sm transition-colors ${
                              selected
                                ? 'bg-emerald-600 text-white font-medium'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            }`}
                          >
                            {day}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="family-name" className="block text-sm font-medium text-gray-700 mb-1">
                    Your name
                  </label>
                  <input
                    id="family-name"
                    type="text"
                    value={familyName}
                    onChange={(event) => setFamilyName(event.target.value)}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="family-phone" className="block text-sm font-medium text-gray-700 mb-1">
                    Your phone or WhatsApp number
                  </label>
                  <input
                    id="family-phone"
                    type="tel"
                    value={familyPhone}
                    onChange={(event) => setFamilyPhone(event.target.value)}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    placeholder="+220 XXX XXXX"
                    autoComplete="tel"
                    required
                  />
                  <p className="mt-1 text-sm text-gray-500">
                    The tutor uses this to arrange lesson times with you.
                  </p>
                </div>

                <div>
                  <label htmlFor="special-requests" className="block text-sm font-medium text-gray-700 mb-1">
                    Special requests
                  </label>
                  <textarea
                    id="special-requests"
                    value={specialRequests}
                    onChange={(event) => setSpecialRequests(event.target.value)}
                    rows={4}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    placeholder="Share any special requests or learning goals."
                  />
                </div>

                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm">
                  <h2 className="text-base font-semibold text-gray-900 mb-3">
                    {bookingType === 'trial' ? 'Estimated Intro Session Cost' : 'Estimated Monthly Cost'}
                  </h2>
                  <div className="space-y-2 text-gray-700">
                    <p className="flex justify-between gap-4">
                      <span>{bookingType === 'trial' ? 'Intro session' : 'Lesson cost'}</span>
                      <span className="font-medium">GMD {monthlyTotal.toLocaleString()}</span>
                    </p>
                    <p className="flex justify-between gap-4">
                      <span>Service fee (3%)</span>
                      <span className="font-medium">GMD {serviceFee.toLocaleString()}</span>
                    </p>
                    <p className="flex justify-between gap-4 text-gray-900 font-semibold border-t border-emerald-200 pt-2">
                      <span>Estimated total</span>
                      <span>GMD {grandTotal.toLocaleString()}</span>
                    </p>
                  </div>
                </div>

                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || isAuthLoading}
                  className="w-full bg-emerald-600 text-white font-medium px-6 py-3 rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting
                    ? 'Sending request...'
                    : !user
                      ? 'Continue to Create Account'
                      : 'Send Booking Request'}
                </button>
              </form>
            </>
          ) : (
            <div className="text-center py-8">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto text-2xl mb-4">
                ✓
              </div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Request sent</h1>
              <p className="text-gray-600">
                {tutor.name} has up to 48 hours to respond. We will email you when the booking status changes.
              </p>
              <Link
                href="/find-tutor"
                className="inline-block mt-6 bg-emerald-600 text-white font-medium px-6 py-3 rounded-lg hover:bg-emerald-700 transition-colors"
              >
                Browse more tutors
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
