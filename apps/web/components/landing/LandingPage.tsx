"use client";

import { BottomBlur } from "./BottomBlur";
import { BuiltOnTicker } from "./BuiltOnTicker";
import { Capabilities } from "./Capabilities";
import { Footer } from "./Footer";
import { Hero } from "./Hero";
import { LandingNav } from "./LandingNav";
import { ProductTabs } from "./ProductTabs";
import { Proof } from "./Proof";
import { Safety } from "./Safety";
import { SignatureMoment } from "./SignatureMoment";
import { TryIt } from "./TryIt";
import { useSmoothScroll } from "./use-smooth-scroll";

export function LandingPage() {
  useSmoothScroll();
  return (
    <div id="top" className="min-h-dvh overflow-x-clip bg-background text-foreground">
      <LandingNav />
      <main>
        <Hero />
        <BuiltOnTicker />
        <Capabilities />
        <SignatureMoment />
        <ProductTabs />
        <Proof />
        <Safety />
        <TryIt />
      </main>
      <Footer />
      <BottomBlur />
    </div>
  );
}
