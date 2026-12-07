import HeroSection from "@/components/landingPage-components/HeroSection";
import FeaturesSection from "@/components/landingPage-components/FeaturesSection";
import SignUpToday from "@/components/landingPage-components/SignUpToday";
import Navbar from "@/components/landingPage-components/Navbar";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import Footer from "@/components/landingPage-components/Footer";
import MoreAboutMe from "@/components/landingPage-components/MoreAboutMe";
import { isAuthenticatedNextjs } from "@convex-dev/auth/nextjs/server";
import FAQ from "@/components/landingPage-components/faq";
import LandingMediaPreloads from "@/components/landingPage-components/LandingMediaPreloads";
import { isStrictProductionApexHost } from "@/lib/domains";

export default async function HomePage() {
  const host = (await headers()).get("host");
  if (!isStrictProductionApexHost(host) && (await isAuthenticatedNextjs())) {
    redirect("/home");
  }

  return (
    <div className="force-light">
      <LandingMediaPreloads />
      <div className="relative flex flex-col min-h-screen bg-background text-foreground">
        <div className="absolute inset-0">
          <Navbar />
        </div>
        <div className="flex-grow flex-1">
          <HeroSection />
          <FeaturesSection />
          <MoreAboutMe />
          <FAQ />
        </div>
        <Footer />
      </div>
    </div>
  );
}
