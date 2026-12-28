import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StaysBrowseClient from "@/components/stays/StaysBrowseClient";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Hotels and Shortlets in Nigeria",
  description:
    "Find and book hotels and shortlets across Nigeria on House In Hands. See rooms, nightly rates, location, and pay securely.",
  path: "/stays",
  keywords: [
    "hotels Nigeria",
    "shortlets Lagos",
    "book hotel Abuja",
    "short stay Nigeria",
  ],
});

export default function StaysPage() {
  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-sand/40 pt-24 pb-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal">
            Short stays
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">
            Hotels and shortlets
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Browse published hotels and shortlets, check open dates, and book a
            stay as a House In Hands guest.
          </p>
          <div className="mt-8">
            <StaysBrowseClient />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
