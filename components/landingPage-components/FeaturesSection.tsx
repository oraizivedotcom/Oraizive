"use client";
import { Features, PAPER_PNG } from "@/lib/data";
import { motion, useScroll, useTransform } from "framer-motion";
import MaxWContainer from "@/components/ui/MaxWContainer";
import SectionHeading from "./SectionHeading";
import Section from "../ui/Section";
import { NOISE_PNG } from "@/lib/data";
import { useEffect, useRef } from "react";
import { FEATURE_VIDEOS } from "./landingMedia";

function FolderTab({ className }: { className?: string }) {
  const outline =
    "M0.5 24 V9.5 Q0.5 0.5 9.5 0.5 H90 Q95 0.5 98.5 4.5 L112 19 Q115.5 23.5 121 23.5 H130";

  return (
    <svg
      aria-hidden
      width="145"
      height="28"
      viewBox="0 0 130 24"
      className={className}
    >
      <path d={`${outline} V24 H0 Z`} className="fill-primary" stroke="none" />
      <path d={outline} fill="none" strokeWidth="1" className="stroke-border" />
    </svg>
  );
}

function EagerVideo({
  video,
  poster,
  className,
  style,
}: {
  video: string;
  poster: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const el = videoRef.current;
    if (!wrapper || !el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.play().catch(() => {});
        } else {
          el.pause();
        }
      },
      { rootMargin: "150px 0px", threshold: 0.1 },
    );

    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={wrapperRef} className="relative h-full w-full">
      <video
        ref={videoRef}
        src={video}
        poster={poster}
        loop
        muted
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        preload="auto"
        className={className}
        style={style}
      />
    </div>
  );
}

function FolderFrame({ video, poster }: { video: string; poster: string }) {
  return (
    <div className="relative">
      <div className="relative flex justify-start">
        <FolderTab className="relative -m-px" />
      </div>

      <div className="relative overflow-hidden rounded-[1.3rem] !rounded-tl-none bg-gradient-to-br from-primary from-20% via-primary/70 to-transparent md:p-[7px] p-[3px]">
        <div className="relative overflow-hidden app-radius-xl !rounded-tl-none">
          <EagerVideo
            video={video}
            poster={poster}
            className="h-full w-full object-cover"
            style={{ pointerEvents: "none" }}
          />
        </div>
      </div>
    </div>
  );
}

function FeatureItem({
  feature,
  isEven,
}: {
  feature: (typeof Features)[number];
  isEven: boolean;
}) {
  const itemRef = useRef<HTMLDivElement>(null);
  const featureMedia =
    FEATURE_VIDEOS[feature.title as keyof typeof FEATURE_VIDEOS];

  const { scrollYProgress } = useScroll({
    target: itemRef,
    offset: ["start 0.9", "end 0.1"],
  });

  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [0.88, 1, 0.88]);
  const opacity = useTransform(scrollYProgress, [0, 0.5, 1], [0.3, 1, 0.3]);

  if (!featureMedia) return null;
  const { video, poster } = featureMedia;

  return (
    <motion.div
      ref={itemRef}
      style={{ scale, opacity }}
      className={`flex flex-col will-change-transform ${
        isEven ? "md:flex-row" : "md:flex-row-reverse"
      } items-center gap-8 md:gap-12`}
    >
      <div className="w-full md:w-2/3">
        <FolderFrame video={video} poster={poster} />
      </div>
      <div className="w-full md:w-1/2">
        <div className="Desktop:h-[28em] flex flex-col items-start justify-end">
          <div className=" flex justify-start items-center gap-2 mb-4 relative bg-gradient-to-r from-primary/30 to-transparent app-radius-lg px-2.5 py-2">
            <feature.icon strokeWidth={3} className="h-8 w-8 text-primary" />
            <h3 className="text-2xl font-bold text-foreground md:text-4xl">
              {feature.title}
            </h3>
          </div>
          <p className="text-xl leading-relaxed text-muted-foreground">
            {feature.description}
          </p>
        </div>
      </div>
    </motion.div>
  );
}

export default function FeaturesSection() {
  return (
    <Section sectionId="features" className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 app-radius-lg mask-image-gradient-both"
        style={{
          backgroundImage: `url(${NOISE_PNG})`,
          backgroundRepeat: "repeat",
          backgroundSize: "128px 128px",
          opacity: 0.07,
          mixBlendMode: "multiply",
          zIndex: 5,
        }}
      />
      <MaxWContainer className="relative z-10">
        <SectionHeading
          SectionTitle="Features you'll love"
          SectionSubTitle="Everything you need to create documents and organize your stuff without the hassle."
          classNameSubTitle=" mx-1"
          className=" text-start"
        />
        <div className="space-y-32 py-12">
          {Features.map((feature, index) => {
            const isEven = index % 2 === 0;
            if (!FEATURE_VIDEOS[feature.title as keyof typeof FEATURE_VIDEOS])
              return null;
            return (
              <FeatureItem key={index} feature={feature} isEven={isEven} />
            );
          })}
        </div>
      </MaxWContainer>
    </Section>
  );
}
