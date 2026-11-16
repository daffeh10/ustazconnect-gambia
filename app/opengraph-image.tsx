import { ImageResponse } from 'next/og'

// The picture WhatsApp, Facebook and others show when a TutorConnect link is
// shared. Generated at build time, so there is no image file to maintain.
//
// This is the one place inline styles are unavoidable: the image renderer does
// not read Tailwind classes. The colours are the emerald-700 / emerald-50 /
// emerald-100 values the site itself uses.

export const alt = 'TutorConnect Gambia: find a tutor near you'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const EMERALD_700 = '#047857'
const EMERALD_100 = '#d1fae5'
const EMERALD_50 = '#ecfdf5'

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          backgroundColor: EMERALD_700,
          color: 'white',
        }}
      >
        <div style={{ display: 'flex', fontSize: 34, fontWeight: 700, color: EMERALD_100 }}>
          TutorConnect Gambia
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 84, fontWeight: 700, lineHeight: 1.1 }}>
            Find a tutor near you
          </div>
          <div style={{ display: 'flex', marginTop: 28, fontSize: 38, color: EMERALD_50 }}>
            Maths · English · Quran · WASSCE · GABECE
          </div>
        </div>
        <div style={{ display: 'flex', fontSize: 30, color: EMERALD_100 }}>
          In-person lessons at home · tutorconnectgambia.com
        </div>
      </div>
    ),
    size
  )
}
