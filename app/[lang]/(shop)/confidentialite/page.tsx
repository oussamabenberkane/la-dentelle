import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageTransition } from "@/components/layout/PageTransition";
import { GUEST_LINK_TTL_HOURS } from "@/lib/contracts/order-status";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Politique de confidentialité") };
}

/**
 * LEGAL FIELDS: the only values the owner must supply. Replace a `null` with the real text (a string)
 * and the highlighted "[À COMPLÉTER : …]" mark disappears from the page. While at least one is `null`
 * the page shows the provisional-text banner.
 */
const LEGAL = {
  raisonSociale: null as string | null, // raison sociale et forme juridique
  numeroRC: null as string | null, // numéro de registre du commerce
  numeroNIF: null as string | null, // numéro d'identification fiscale
  adresseSiege: null as string | null, // adresse du siège
  responsableTraitement: null as string | null, // nom du responsable de traitement
  numeroANPDP: null as string | null, // déclaration ou autorisation ANPDP
  emailContact: null as string | null, // contact / délégué à la protection des données
  telephoneContact: null as string | null,
  dateEntreeEnVigueur: null as string | null,
  dateMiseAJour: null as string | null,
};

const LABELS: Record<keyof typeof LEGAL, string> = {
  raisonSociale: "raison sociale et forme juridique",
  numeroRC: "numéro RC",
  numeroNIF: "numéro NIF",
  adresseSiege: "adresse du siège",
  responsableTraitement: "nom du responsable de traitement",
  numeroANPDP: "numéro de déclaration ou d'autorisation ANPDP",
  emailContact: "adresse e-mail de contact",
  telephoneContact: "téléphone de contact",
  dateEntreeEnVigueur: "date d'entrée en vigueur",
  dateMiseAJour: "date de dernière mise à jour",
};

/** A legal field: the owner's value once filled in, otherwise an obvious highlighted placeholder. */
function Legal({ k }: { k: keyof typeof LEGAL }) {
  const value = LEGAL[k];
  if (value) return <>{value}</>;
  return (
    <mark className="rounded bg-tertiary-container px-1.5 py-0.5 text-label-md font-bold text-on-tertiary-container">
      [À COMPLÉTER : {LABELS[k]}]
    </mark>
  );
}

const incomplete = Object.values(LEGAL).some((v) => !v);

const SECTIONS = [
  { id: "responsable", title: "Qui est responsable de vos données" },
  { id: "donnees", title: "Les données que nous collectons" },
  { id: "finalites", title: "Pourquoi nous les utilisons" },
  { id: "base-legale", title: "Ce qui nous autorise à les traiter" },
  { id: "conservation", title: "Combien de temps nous les gardons" },
  { id: "prestataires", title: "Les prestataires qui nous aident" },
  { id: "droits", title: "Vos droits et comment les exercer" },
  { id: "cookies", title: "Cookies et stockage local" },
  { id: "securite", title: "Comment nous les protégeons" },
  { id: "modifications", title: "Modifications de cette politique" },
  { id: "contact", title: "Nous contacter" },
] as const;

function Section({ id, title, children }: { id: (typeof SECTIONS)[number]["id"]; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="scroll-mt-24 space-y-3">
      <h2 id={id} className="text-headline-sm font-bold text-primary">
        {title}
      </h2>
      <div className="space-y-3 text-body-md text-on-surface-variant">{children}</div>
    </section>
  );
}

const B = ({ children }: { children: ReactNode }) => <strong className="text-on-surface">{children}</strong>;
const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="font-bold text-primary underline-offset-2 hover:underline">
    {children}
  </Link>
);
const UL = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-2 ps-5">{children}</ul>;

export default function PrivacyPage() {
  return (
    <PageTransition>
      {/* Legal text: French only until a reviewed Arabic version exists. */}
      <article dir="ltr" lang="fr" className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6 xs:px-margin md:py-14">
        {incomplete && (
          <p role="note" className="mb-6 rounded-2xl bg-tertiary-container px-4 py-3 text-body-md font-bold text-on-tertiary-container">
            Texte provisoire : les champs signalés doivent être complétés avant la mise en ligne.
          </p>
        )}
        <h1 className="text-headline-lg-mobile text-primary md:text-headline-lg">Politique de confidentialité</h1>
        <p className="mt-2 max-w-prose text-body-md text-on-surface-variant">
          Cette page explique, simplement, ce que La Dentelle fait de vos données lorsque vous commandez. En vigueur depuis le <Legal k="dateEntreeEnVigueur" />. Dernière
          mise à jour : <Legal k="dateMiseAJour" />.
        </p>

        <div className="mt-8 grid gap-10 md:grid-cols-[14rem_minmax(0,1fr)]">
          <nav aria-label="Sommaire" className="hidden md:block">
            <ol className="sticky top-24 space-y-2 text-body-sm">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="text-on-surface-variant hover:text-primary hover:underline">
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="flex max-w-prose flex-col gap-8">
            <Section id="responsable" title={SECTIONS[0].title}>
              <p>
                Le responsable du traitement est <Legal k="raisonSociale" />, exploitant le restaurant La Dentelle à Béjaïa. Siège : <Legal k="adresseSiege" />. Registre du
                commerce : <Legal k="numeroRC" />. Identification fiscale : <Legal k="numeroNIF" />. Représentant pour la protection des données : <Legal k="responsableTraitement" />.
              </p>
              <p>
                Le traitement est déclaré auprès de l&apos;Autorité nationale de protection des données à caractère personnel (ANPDP) : <Legal k="numeroANPDP" />.
              </p>
            </Section>

            <Section id="donnees" title={SECTIONS[1].title}>
              <UL>
                <li>
                  <B>Votre identité</B> : prénom et nom.
                </li>
                <li>
                  <B>Vos coordonnées</B> : numéro de mobile et adresse e-mail (l&apos;e-mail est facultatif pour une commande sans compte).
                </li>
                <li>
                  <B>Vos adresses de livraison</B> : point de livraison sur la carte, quartier, rue, bâtiment, instructions pour le livreur.
                </li>
                <li>
                  <B>Vos commandes</B> : plats, montants, statut, horaires, préférence de monnaie. Le paiement se fait en espèces à la livraison : nous ne
                  collectons aucune donnée bancaire.
                </li>
                <li>
                  <B>Votre compte</B>, si vous en créez un : un mot de passe (conservé uniquement sous forme chiffrée, jamais lisible par nous) ou l&apos;identifiant de votre
                  compte Google si vous choisissez cette méthode, quand elle est proposée.
                </li>
                <li>
                  <B>La position GPS du livreur</B>, uniquement pendant la livraison de votre commande. Votre propre position n&apos;est lue que si vous touchez « Utiliser ma position actuelle », pour placer votre point de livraison.
                </li>
                <li>
                  <B>Des données techniques</B> nécessaires à la sécurité : adresse IP (pour limiter les abus), cookie de session.
                </li>
              </UL>
              <p>
                Vous pouvez commander sans compte : nous gardons alors seulement ce qu&apos;il faut pour préparer, livrer et vous permettre de suivre cette commande.
              </p>
            </Section>

            <Section id="finalites" title={SECTIONS[2].title}>
              <UL>
                <li>Préparer, livrer et suivre votre commande, et vous contacter à son sujet (téléphone, e-mail).</li>
                <li>Vous donner un lien de suivi, et la position du livreur sur la carte lorsque la commande est rattachée à votre compte.</li>
                <li>Vous permettre de retrouver vos adresses et vos commandes dans votre compte.</li>
                <li>Vous envoyer les e-mails liés à votre commande (réception, acceptation, livraison) et à votre compte (confirmation, mot de passe oublié).</li>
                <li>Protéger le service contre les fraudes, les robots et les abus, et tenir notre comptabilité.</li>
              </UL>
              <p>Nous ne vendons pas vos données et ne les utilisons pas pour de la publicité.</p>
            </Section>

            <Section id="base-legale" title={SECTIONS[3].title}>
              <p>
                Ces traitements sont réalisés conformément à la loi algérienne n° 18-07 du 10 juin 2018 relative à la protection des personnes physiques dans le traitement des
                données à caractère personnel. Concrètement :
              </p>
              <UL>
                <li>
                  <B>Votre consentement</B> : lorsque vous passez commande ou créez un compte en nous communiquant vos informations, vous consentez à leur utilisation pour cet
                  usage. Vous pouvez retirer ce consentement en supprimant votre compte.
                </li>
                <li>
                  <B>L&apos;exécution de votre commande</B> : nous ne pouvons pas livrer sans votre nom, votre numéro et votre adresse.
                </li>
                <li>
                  <B>Nos obligations légales et comptables</B>, et <B>notre intérêt légitime</B> à sécuriser le service.
                </li>
              </UL>
            </Section>

            <Section id="conservation" title={SECTIONS[4].title}>
              <UL>
                <li>
                  <B>Lien de suivi sans compte</B> : le lien reçu après une commande d&apos;invité cesse de donner accès à la commande {GUEST_LINK_TTL_HOURS} heures après sa fin
                  (livrée, annulée ou refusée). Il ne protège donc plus vos adresse, téléphone et e-mail passé ce délai.
                </li>
                <li>
                  <B>Positions GPS des livreurs</B> : supprimées automatiquement dans les jours qui suivent la livraison.
                </li>
                <li>
                  <B>Compte</B> : conservé jusqu&apos;à ce que vous le supprimiez.
                </li>
                <li>
                  <B>Commandes</B> : conservées pour nos obligations comptables. Si vous supprimez votre compte, vos commandes sont anonymisées : elles restent dans nos
                  comptes, mais sans votre nom, votre téléphone, votre e-mail ni votre adresse rattachés à vous.
                </li>
              </UL>
            </Section>

            <Section id="prestataires" title={SECTIONS[5].title}>
              <p>Nous faisons appel à des prestataires techniques, qui n&apos;utilisent vos données que pour nous rendre le service décrit ici.</p>
              <UL>
                <li>
                  <B>Neon</B> : héberge notre base de données, où sont enregistrés comptes et commandes.
                </li>
                <li>
                  <B>Vercel</B> : héberge le site et fait fonctionner l&apos;application.
                </li>
                <li>
                  <B>Resend</B> : envoie les e-mails liés à vos commandes et à votre compte.
                </li>
                <li>
                  <B>Upstash</B> : compte le nombre de requêtes par adresse IP pour bloquer les abus (par exemple trop de tentatives de connexion).
                </li>
                <li>
                  <B>MapTiler</B> : fournit les fonds de carte (choix de l&apos;adresse et suivi) et la recherche d&apos;adresse : le texte recherché et le point choisi lui sont transmis.
                </li>
                <li>
                  <B>OpenRouteService</B> (HeiGIT, Allemagne) : calcule l&apos;itinéraire affiché sur la carte de suivi. Les coordonnées de votre point de livraison et
                  celles du restaurant lui sont transmises, sans votre nom ni votre numéro.
                </li>
              </UL>
              <p>
                Ces prestataires peuvent traiter des données hors d&apos;Algérie. Votre livreur ne voit que ce qu&apos;il lui faut pour vous livrer : prénom, adresse, téléphone et
                instructions.
              </p>
            </Section>

            <Section id="droits" title={SECTIONS[6].title}>
              <p>La loi n° 18-07 vous donne le droit d&apos;accéder à vos données, de les rectifier, de vous opposer à leur traitement et d&apos;en demander la suppression.</p>
              <UL>
                <li>
                  <B>Accès et export</B> : depuis votre <A href="/compte">compte</A>, rubrique « Confidentialité », téléchargez toutes vos données.
                </li>
                <li>
                  <B>Rectification</B> : modifiez votre nom, votre téléphone, votre e-mail et vos adresses depuis votre compte.
                </li>
                <li>
                  <B>Suppression</B> : supprimez votre compte au même endroit. Il est effacé et vos commandes sont anonymisées.
                </li>
                <li>
                  <B>Opposition</B> : écrivez-nous (voir « Nous contacter ») pour vous opposer à un traitement ; nous répondons dans un délai raisonnable.
                </li>
                <li>
                  <B>Sans compte</B> : écrivez-nous en indiquant le numéro de commande ou de téléphone concerné.
                </li>
              </UL>
              <p>Vous pouvez aussi saisir l&apos;ANPDP si vous estimez que vos droits ne sont pas respectés.</p>
            </Section>

            <Section id="cookies" title={SECTIONS[7].title}>
              <p>
                Nous utilisons un cookie de session lorsque vous êtes connecté. Le stockage de votre navigateur garde votre panier sur votre appareil.
                Nous n&apos;utilisons aucun cookie publicitaire ni outil de suivi publicitaire.
              </p>
            </Section>

            <Section id="securite" title={SECTIONS[8].title}>
              <UL>
                <li>Connexion chiffrée (HTTPS) sur tout le site.</li>
                <li>Mots de passe stockés sous forme chiffrée, et jetons de suivi et de réinitialisation enregistrés sous forme hachée.</li>
                <li>Accès au personnel limité selon le rôle : le livreur ne voit que ses livraisons.</li>
                <li>Limitation des tentatives pour décourager les abus.</li>
                <li>Journal des actions de l&apos;équipe sur les commandes et les comptes.</li>
              </UL>
            </Section>

            <Section id="modifications" title={SECTIONS[9].title}>
              <p>
                Nous pouvons mettre à jour cette politique, par exemple si le service évolue. La date de dernière mise à jour figure en haut de la page. En cas de changement
                important, nous vous en informons sur le site.
              </p>
            </Section>

            <Section id="contact" title={SECTIONS[10].title}>
              <p>
                Pour toute question ou demande concernant vos données : <Legal k="emailContact" />, ou par téléphone au <Legal k="telephoneContact" />.
              </p>
            </Section>

            <p className="rounded-2xl bg-surface-container-low p-4 text-body-sm text-on-surface-variant">
              Une question ? <A href="/menu">Retour à la carte</A>.
            </p>
          </div>
        </div>
      </article>
    </PageTransition>
  );
}
