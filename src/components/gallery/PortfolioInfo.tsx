// Who/where/how-to-book strip under Karl's portfolio gallery.
//
// Two jobs: a visitor who landed from search can call right away, and it is
// the visible copy the ProfessionalService schema (lib/karlray.ts) must match.
import JsonLd from "@/components/JsonLd";
import {
  PHOTO_PHONE_DISPLAY,
  PHOTO_PHONE_TEL,
  PHOTO_SERVICES,
  photographyJsonLd,
} from "@/lib/karlray";

export default function PortfolioInfo({ origin }: { origin: string }) {
  return (
    <section
      aria-labelledby="krp-info"
      className="mx-auto max-w-3xl px-5 py-10 text-center text-text-secondary"
    >
      <h2 id="krp-info" className="text-lg font-semibold text-text-primary">
        Karl Ray Photography · Chicago, IL
      </h2>
      <p className="mt-2">
        Photographing Chicago since 2008: {PHOTO_SERVICES.join(", ").toLowerCase()}.
      </p>
      <p className="mt-3">
        <a
          href={`tel:${PHOTO_PHONE_TEL}`}
          className="font-semibold text-brand-primary hover:underline"
        >
          Call or text {PHOTO_PHONE_DISPLAY}
        </a>{" "}
        to book.
      </p>
      <JsonLd data={photographyJsonLd(origin)} />
    </section>
  );
}
