import type { Metadata } from "next";

// Spaces are private, so search engines should leave them out.
export const metadata: Metadata = { robots: { index: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
	return children;
}
