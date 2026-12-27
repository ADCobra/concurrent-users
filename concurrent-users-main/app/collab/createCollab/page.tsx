import type { Metadata } from "next";
import CreateCollab from "./CreateCollab";

export const metadata: Metadata = { title: "New space" };

export default function Page() {
	return <CreateCollab />;
}
