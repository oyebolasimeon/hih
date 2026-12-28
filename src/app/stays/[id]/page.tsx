import type { Metadata } from "next";
import mongoose from "mongoose";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StayDetailClient from "@/components/stays/StayDetailClient";
import { connectDB } from "@/lib/db";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { StayProperty } from "@/models/StayProperty";

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) return { title: "Stay not found" };
  try {
    await connectDB();
    const stay = await StayProperty.findOne({
      _id: id,
      status: "published",
      unavailable: { $ne: true },
    })
      .select("name description kind location")
      .lean();
    if (!stay) return { title: "Stay not found" };
    return buildPageMetadata({
      title: `${stay.name} | ${stay.kind === "hotel" ? "Hotel" : "Shortlet"}`,
      description: stay.description || `Book ${stay.name} on House In Hands.`,
      path: `/stays/${id}`,
    });
  } catch {
    return { title: "Stay" };
  }
}

export default async function StayDetailPage({ params }: PageProps) {
  const { id } = await params;
  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-background pt-24 pb-16">
        <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
          <StayDetailClient stayId={id} />
        </div>
      </main>
      <Footer />
    </>
  );
}
