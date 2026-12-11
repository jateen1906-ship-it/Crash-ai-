import { PointerSpotlight } from "@/components/motion/Interactive";

/** Standard page container for app and content pages (the landing page is full-width). */
export default function AppGroupLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <PointerSpotlight />
      <div aria-hidden className="aurora aurora-static">
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">{children}</div>
    </>
  );
}
