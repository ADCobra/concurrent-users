import type { Metadata } from "next"
import HostAccess from "./HostAccess"

const title = "Private host link"
const description = "This link gives full control of a space. Don't share it."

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
  return <HostAccess collabId={collabId} />
}
