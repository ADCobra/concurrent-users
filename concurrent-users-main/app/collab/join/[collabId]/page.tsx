import JoinCollab from "./JoinCollab"

export default async function Page({
  params,
}: {
  params: Promise<{ collabId: string }>
}) {
  const { collabId } = await params
  return <JoinCollab collabId={collabId} />
}
