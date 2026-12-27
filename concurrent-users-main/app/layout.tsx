import type { Metadata } from 'next'
import { EB_Garamond, Figtree } from 'next/font/google'
import { Toaster } from '@/components/ui/toaster'
import { cn } from '@/lib/utils'
import './globals.css'

const sans = Figtree({ subsets: ['latin'], variable: '--font-sans' })
const serif = EB_Garamond({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
})

const title = 'ConcUsers: one code editor, everyone in it'
const description =
  'Interviews and pair programming without the screen share. Open a space, send the link, then write, run and talk through the code together.'

export const metadata: Metadata = {
  title: { default: title, template: '%s | ConcUsers' },
  description,
  openGraph: { siteName: 'ConcUsers', type: 'website', title, description },
  twitter: { card: 'summary_large_image' },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={cn(sans.variable, serif.variable)}
    >
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  )
}
