import { PRODUCT } from "@/lib/brand";

/* Opening screen: the wordmark on paper, then it slides away (animation in globals.css).
   Hidden from screen readers, and the page underneath is already there. */
export function LandingLoader() {
  return (
    <div className="lp-loader" aria-hidden="true">
      <span className="font-serif text-[clamp(3rem,8vw,5.5rem)] leading-none tracking-[-0.045em] text-cocoa">
        {PRODUCT.name}
      </span>
    </div>
  );
}
