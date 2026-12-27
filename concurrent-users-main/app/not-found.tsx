import type { Metadata } from "next"
import BackToStart from "@/components/site/BackToStart"
import EntryLayout from "@/components/site/EntryLayout"

export const metadata: Metadata = { title: "Page not found" }

export default function NotFound() {
  return (
    <EntryLayout
      title={<>Nothing <em>here</em></>}
      intro="Check that you have the whole address, or start again from the home page."
    >
      <BackToStart />
    </EntryLayout>
  )
}
