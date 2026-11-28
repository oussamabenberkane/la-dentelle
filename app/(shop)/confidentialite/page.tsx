import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageTransition } from "@/components/layout/PageTransition";

export const metadata: Metadata = {
  title: "Politique de confidentialité",
  description: "Les données que La Dentelle collecte, pourquoi, combien de temps, et comment exercer vos droits.",
};

/** Marks text the owner / legal counsel must complete or validate before launch. */
function Todo({ children }: { children: ReactNode }) {
  return (
    <mark className="rounded bg-secondary-fixed px-1 py-0.5 font-semibold text-on-secondary-fixed" title="À compléter ou valider par le propriétaire / le conseil juridique">
      [À compléter : {children}]
    </mark>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-headline-sm font-bold text-primary">
        {title}
      </h2>
      <div className="space-y-3 text-body-md text-on-surface-variant">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <PageTransition>
      <article className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6 xs:px-margin md:py-14">
        <h1 className="text-headline-lg-mobile text-primary md:text-headline-lg">Politique de confidentialité</h1>
        <p className="mt-2 text-body-md text-on-surface-variant">
          Dernière mise à jour : <Todo>date de mise en ligne</Todo>. Cette page explique, simplement, ce que La Dentelle fait de vos données.
        </p>

        <div className="mt-8 flex flex-col gap-8">
          <Section id="qui" title="Qui est responsable de vos données ?">
            <p>
              Le restaurant La Dentelle, Hydra, Alger : <Todo>raison sociale, forme juridique, numéro de registre du commerce</Todo>. Pour toute question sur vos données, écrivez-nous
              à <Todo>adresse email de contact</Todo> ou appelez le restaurant.
            </p>
          </Section>

          <Section id="collecte" title="Ce que nous collectons">
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong className="text-on-surface">Votre identité</strong> : prénom et nom.
              </li>
              <li>
                <strong className="text-on-surface">Vos coordonnées</strong> : numéro de mobile et adresse email (l&apos;email est facultatif pour une commande sans compte).
              </li>
              <li>
                <strong className="text-on-surface">Vos adresses de livraison</strong> : commune, rue, bâtiment, instructions pour le livreur.
              </li>
              <li>
                <strong className="text-on-surface">Vos commandes</strong> : plats, montants, code promo utilisé, statut, heures, préférence de monnaie. Le paiement se fait en espèces :
                nous ne collectons aucune donnée bancaire.
              </li>
              <li>
                <strong className="text-on-surface">Votre connexion</strong> : si vous créez un compte, un mot de passe (conservé uniquement sous forme chiffrée) ou l&apos;identifiant de votre compte Google ou
                Facebook si vous choisissez ces méthodes.
              </li>
              <li>
                <strong className="text-on-surface">La position GPS du livreur</strong>, uniquement pendant la livraison de votre commande. Nous ne collectons jamais votre propre position.
              </li>
              <li>
                <strong className="text-on-surface">Des données techniques</strong> nécessaires à la sécurité (adresse IP pour limiter les abus, vérification anti-robot Cloudflare Turnstile).
              </li>
            </ul>
          </Section>

          <Section id="finalites" title="Pourquoi nous les utilisons">
            <ul className="list-disc space-y-2 pl-5">
              <li>Préparer, livrer et suivre votre commande, et vous contacter à son sujet.</li>
              <li>Vous permettre de retrouver vos adresses, vos favoris et vos commandes dans votre compte.</li>
              <li>Vous envoyer les emails liés à votre commande (réception, acceptation, livraison) et votre code de bienvenue.</li>
              <li>Vous montrer la position de votre livreur sur la carte (réservé aux comptes).</li>
              <li>Protéger le service contre les fraudes et les abus, et tenir notre comptabilité.</li>
            </ul>
            <p>Nous ne vendons pas vos données et ne les utilisons pas pour de la publicité.</p>
          </Section>

          <Section id="partage" title="Avec qui elles sont partagées">
            <p>
              Uniquement avec les prestataires techniques nécessaires au service (hébergement et base de données, envoi d&apos;emails, cartographie, anti-robot) : <Todo>liste définitive des prestataires et
              pays d&apos;hébergement</Todo>. Votre livreur ne voit que ce qu&apos;il lui faut pour vous livrer.
            </p>
          </Section>

          <Section id="duree" title="Combien de temps nous les gardons">
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong className="text-on-surface">Positions GPS des livreurs</strong> : supprimées automatiquement dans les 24 à 48 heures qui suivent la livraison.
              </li>
              <li>
                <strong className="text-on-surface">Compte</strong> : jusqu&apos;à ce que vous le supprimiez.
              </li>
              <li>
                <strong className="text-on-surface">Commandes</strong> : conservées <Todo>durée légale de conservation comptable</Todo>. Si vous supprimez votre compte, elles restent sans vos informations personnelles.
              </li>
            </ul>
          </Section>

          <Section id="droits" title="Vos droits">
            <p>
              Conformément à la loi algérienne n° 18-07 relative à la protection des personnes physiques dans le traitement des données à caractère personnel, vous pouvez à tout moment
              accéder à vos données, les rectifier, vous opposer à leur traitement ou en demander la suppression.
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                Depuis votre <Link href="/compte" className="font-bold text-primary underline-offset-2 hover:underline">compte</Link> : modifier vos informations, <strong className="text-on-surface">télécharger toutes vos données</strong> et <strong className="text-on-surface">supprimer votre compte</strong> (rubrique « Confidentialité »).
              </li>
              <li>
                Sans compte : écrivez-nous à <Todo>adresse email de contact</Todo> en indiquant le numéro de téléphone ou la commande concernés.
              </li>
              <li>
                Vous pouvez aussi saisir l&apos;autorité nationale de protection des données personnelles : <Todo>coordonnées de l&apos;ANPDP</Todo>.
              </li>
            </ul>
          </Section>

          <Section id="cookies" title="Cookies et stockage local">
            <p>
              Nous utilisons un cookie de session si vous êtes connecté, et le stockage de votre navigateur pour garder votre panier et vos favoris d&apos;invité. Aucun cookie publicitaire.
            </p>
          </Section>

          <p className="rounded-2xl bg-surface-container-low p-4 text-body-sm text-on-surface-variant">
            Une question ?{" "}
            <Link href="/menu" className="font-bold text-primary underline-offset-2 hover:underline">
              Retour à la carte
            </Link>
            .
          </p>
        </div>
      </article>
    </PageTransition>
  );
}
