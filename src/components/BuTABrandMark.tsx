import Image from "next/image";

/** One icon for the sidebar, sign-in, and legacy header; favicon uses the same SVG. */
export default function BuTABrandMark({ size = 42 }: { size?: number }) {
  return <Image src="/icon.svg" width={size} height={size}
    alt="" aria-hidden="true" className="buta-brand-image" priority />;
}
