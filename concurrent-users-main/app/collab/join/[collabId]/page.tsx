import type { Metadata } from "next"
import JoinCollab from "./JoinCollab"

const title = "You're invited to code together"
const description =
  "Open the link, pick a name and you're in. No account and nothing to install."

/** This is also what people see when the link is shared in a chat. */
export const metadata: Metadata = {
  title,
  description,
  openGraph: { siteName: "ConcUsers", type: "website", title, description },
}

export default async function Page({
  params,
}: {
  params: Promise<{ collabId: string }>
}) {
  const { collabId } = await params
  return <JoinCollab collabId={collabId} />
}
