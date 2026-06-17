import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'


const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Concurrent Users - Collaborative Code Editor by Ajitesh Dwivedi',
  description: 'A real-time collaborative code editor built by Ajitesh Dwivedi',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
             
          <body className={inter.className}>{children}</body>
          
    </html>
  )
}
