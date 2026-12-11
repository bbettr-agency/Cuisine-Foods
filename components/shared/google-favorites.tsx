import { Star } from "lucide-react";
import { site } from "@/config/site";
import { cn } from "@/lib/utils";

/**
 * GoogleFavorites — invites readers to add Cuisine Foods to their favorites in Google
 * Search (formerly "Preferred Sources").
 *
 * This is Google's official DEEPLINK method, not its JavaScript button
 * (https://developers.google.com/search/docs/appearance/favorites). The script version
 * loads news.google.com/swg/js/v1/publisher.js on every page it appears on – in the
 * footer that is the whole site – before the visitor has made any consent choice. A
 * plain link contacts Google only when someone clicks it, adds no script, and needs no
 * consent handling. Google requires the wording "Add to favorites".
 *
 * Server component, no client JavaScript. Not used on the advertising funnels.
 */
const domain = new URL(site.url).hostname.replace(/^www\./, "");
export const googleFavoritesUrl = `https://www.google.com/preferences/favorites?q=${encodeURIComponent(domain)}`;

const copy = `Find us more easily on Google. Add ${site.name} to your favorites for cooking oil insights, frying guides and industry updates.`;

export function GoogleFavorites({ variant = "panel", className }: { variant?: "panel" | "footer"; className?: string }) {
  if (variant === "footer") {
    // Subtle single line for the dark footer.
    return (
      <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-paper/50", className)}>
        <span>Find us more easily on Google.</span>
        <a
          href={googleFavoritesUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-paper/70 underline-offset-2 transition-colors hover:text-gold-400 hover:underline"
        >
          <Star className="h-3.5 w-3.5 text-gold-500" aria-hidden />
          Add to favorites
        </a>
      </p>
    );
  }

  return (
    <aside
      aria-label="Add Cuisine Foods to your Google favorites"
      className={cn(
        "flex flex-col items-start gap-4 rounded-[var(--radius)] border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between sm:gap-8",
        className,
      )}
    >
      <p className="max-w-xl text-sm leading-relaxed text-ink-soft">{copy}</p>
      <a
        href={googleFavoritesUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex shrink-0 items-center gap-2 rounded-full border border-ink/15 bg-paper px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-gold-500 hover:text-brand-700"
      >
        <Star className="h-4 w-4 text-gold-600" aria-hidden />
        Add to favorites
      </a>
    </aside>
  );
}
