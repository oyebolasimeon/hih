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
      <main className="min-h-screen bg-background">
        <section className="stay-hero">
          <div className="mx-auto max-w-7xl px-5 pb-16 pt-28 sm:px-6 sm:pb-20 sm:pt-32 lg:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal">
              Short stays
            </p>
            <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold tracking-tight text-sand sm:text-5xl">
              Hotels and shortlets, ready when you are
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-sand/75 sm:text-lg">
              Browse published stays, see how far they are from you, open directions
              from your current location, and book with House In Hands.
            </p>
          </div>
        </section>
        <div className="mx-auto -mt-8 max-w-7xl px-5 pb-16 sm:px-6 lg:px-8">
          <StaysBrowseClient />
        </div>
      </main>
      <Footer />
    </>
  );
}
