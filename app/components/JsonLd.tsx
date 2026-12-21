import type { JsonLdObject } from '@/lib/seo'

interface JsonLdProps {
  data: JsonLdObject | JsonLdObject[]
}

// Structured data for search engines. "<" is escaped so a value such as a tutor
// bio can never close the script tag early.
export default function JsonLd({ data }: JsonLdProps) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c')

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
}
