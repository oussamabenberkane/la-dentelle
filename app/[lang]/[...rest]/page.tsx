import { notFound } from "next/navigation";

export function generateStaticParams() {
  return [{ rest: ["introuvable"] }];
}

/** Any unknown URL: rewritten under the language, so the localised 404 renders. */
export default function UnknownPage() {
  notFound();
}
