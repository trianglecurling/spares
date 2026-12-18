import { Link } from 'react-router-dom';
import PublicLayout from '../../components/PublicLayout';
import SeoMeta from '../../components/SeoMeta';

const faqItems: Array<{ question: string; answer: string; accent: string }> = [
  {
    question: 'Do I need to be a member to join?',
    answer:
      "No. You need a user account and must meet the league's eligibility rules, but you do not need paid membership to join a waitlist.",
    accent: 'border-t-sky-400 bg-gradient-to-b from-sky-50/80 to-white',
  },
  {
    question: 'What if a spot opens in a league I did not list during registration?',
    answer:
      'Waitlist offers are resolved automatically from your current session registration priority list. If a league is not on your priority list (or you did not register for the session), the offer is automatically declined under the normal first/second decline rules.',
    accent: 'border-t-teal-500 bg-gradient-to-b from-teal-50/80 to-white',
  },
  {
    question: 'What if a spot opens in a league ranked above or below one I already hold?',
    answer:
      'We respect your priority order and desired league count. If you already hold the number of leagues you asked for, a lower-ranked league will not replace a higher-ranked one. If a higher-ranked league opens up, your lowest-priority held league is released to make room (or converted to a fallback sabbatical if you move up into a temporary sabbatical-fill spot from a guaranteed return).',
    accent: 'border-t-cyan-500 bg-gradient-to-b from-cyan-50/70 to-white',
  },
];

const alsoKnowItems: string[] = [
  'You may leave a waitlist at any time, but you lose your position; re-joining places you with other unfrozen entries by club tenure, with a fresh decline count. Anyone on a team waitlist roster can remove the whole team entry; everyone on the roster is emailed.',
  'If you are on more than one waitlist, keep them in preference order on the Waitlists page so we can fill your top choices first. Team waitlists must stay above individual waitlists.',
  'Permanent spots are offered before temporary sabbatical-fill spots.',
  'During registration, pending waitlist selections defer payment until placement is settled (when placement can affect your total). Joining a waitlist from the Waitlists page has no upfront fee.',
  'Not available for the Tuesday competitive league, which uses a play-in system (though Tuesday Evening players receive decline immunity on their #1 priority waitlist).',
  'Waitlists for doubles leagues are team-based. You must join the waitlist as a pair.',
];

export default function WaitlistsExplainerPage() {
  return (
    <PublicLayout>
      <SeoMeta
        title="League waitlists | Triangle Curling Club"
        description="How league waitlists work: how to join, offers, declines, priority order, and common questions."
        canonicalPath="/explainers/waitlists"
      />

      <div className="public-container public-section space-y-8">
        <section className="relative overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-sky-50 via-white to-teal-50 p-6 sm:p-8 shadow-sm">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-teal-200/40 blur-3xl" />
          <div className="pointer-events-none absolute -left-20 bottom-0 h-48 w-48 rounded-full bg-sky-200/50 blur-3xl" />
          <div className="relative space-y-3">
            <div className="public-page-title-rule mb-0">
              <h1 className="public-heading text-balance">League waitlists</h1>
            </div>
            <p className="public-body max-w-3xl text-base sm:text-lg">
              A league waitlist records your interest in joining a league when it is full. You can join during
              registration or at any time. When a spot is open after priority registration, the highest waitlist entry
              will receive an offer to join the league. Order is based on club tenure until staff freeze the
              waitlist; after that, new joiners line up behind the frozen rows.
            </p>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <article className="relative overflow-hidden rounded-2xl border border-teal-100 bg-white p-5 shadow-sm sm:p-6">
            <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-teal-500 to-teal-300" aria-hidden />
            <div className="space-y-3 pl-2">
              <h2 className="public-subheading text-teal-900">How to join a waitlist</h2>
              <ol className="list-decimal space-y-2 pl-5 text-sm text-gray-700 sm:text-base">
                <li>Start registration and create an account if you do not already have one.</li>
                <li>
                  On the league priority step, say how many leagues you want to play and list the leagues you want,
                  most wanted first.
                </li>
                <li>
                  During priority registration, waitlist-eligible leagues ranked <em>above</em> your second guaranteed
                  return league automatically create waitlist entries carrying their place in your order. Third league
                  requests and open-registration selections do not automatically join waitlists.
                </li>
                <li>
                  You can also join and reorder waitlists at any time from the{' '}
                  <Link to="/waitlists" className="font-semibold text-teal-800 underline hover:text-teal-950">
                    Waitlists
                  </Link>{' '}
                  page in your account.
                </li>
              </ol>
              <p className="pt-1">
                <Link
                  to="/registration/start"
                  className="inline-flex rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 focus-visible:ring-offset-2"
                >
                  Go to registration
                </Link>
              </p>
            </div>
          </article>

          <article className="relative overflow-hidden rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-5 shadow-sm sm:p-6">
            <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-amber-500 to-orange-300" aria-hidden />
            <div className="space-y-3 pl-2">
              <h2 className="public-subheading text-amber-950">How offers work</h2>
              <div className="space-y-2 text-sm text-amber-950/90 sm:text-base">
                <p>
                  After priority registration closes, league rosters are filled by taking all eligible returning
                  members and anyone coming back from sabbatical. Any remaining spots are filled by waitlist entries.
                </p>
                <p>
                  Those vacancies are either permanent spots or temporary sabbatical-fill spots. The permanent spots
                  are offered first to the highest waitlist entries, followed by the temporary spots.
                </p>
              </div>
              <div className="space-y-2 rounded-xl border border-amber-200/80 bg-white/80 px-4 py-3 text-sm text-amber-950">
                <p>
                  <span className="font-semibold">Permanent spot:</span> You join the league for good (subject to normal
                  return rules in later sessions).
                </p>
                <p>
                  <span className="font-semibold">Temporary sabbatical-fill:</span> You play for the session while
                  another member is on sabbatical. You stay on the waitlist for a permanent spot. Learn more about{' '}
                  <Link to="/explainers/sabbaticals" className="font-semibold text-amber-900 underline hover:text-amber-950">
                    sabbaticals
                  </Link>
                  .
                </p>
              </div>
            </div>
          </article>

          <article className="relative overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 via-white to-sky-50/70 p-5 shadow-sm sm:p-6">
            <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-indigo-500 to-sky-400" aria-hidden />
            <div className="space-y-3 pl-2">
              <h2 className="public-subheading text-indigo-950">Frozen vs. unfrozen order</h2>
              <div className="space-y-2 text-sm text-gray-700 sm:text-base">
                <p>
                  <span className="font-semibold text-indigo-950">Unfrozen:</span> Entries are ordered dynamically by
                  club tenure, with years at another club as a tiebreaker (team waitlists use combined club tenure and
                  combined total curling experience). Your position can move as other members join or leave.
                </p>
                <p>
                  <span className="font-semibold text-indigo-950">Frozen:</span> After priority registration closes for
                  a session, staff freeze the waitlist. Everyone already in line keeps their locked place, and anyone
                  who joins later lines up in the unfrozen section behind the frozen rows.
                </p>
              </div>
            </div>
          </article>

          <article className="relative overflow-hidden rounded-2xl border border-sky-100 bg-gradient-to-r from-sky-50 via-white to-cyan-50 p-5 shadow-sm sm:p-6">
            <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-sky-500 to-cyan-300" aria-hidden />
            <div className="space-y-2 pl-2">
              <h2 className="public-subheading text-sky-950">Declines and your position</h2>
              <p className="text-sm text-sky-950/90 sm:text-base">
                When your turn comes up, offers are resolved automatically from your current session registration
                priority list: leagues on your list are accepted (up to your desired league count), while leagues not on
                your list are declined. Your <span className="font-semibold text-sky-900">first decline</span> keeps
                your waitlist position; a <span className="font-semibold text-sky-900">second decline</span> moves you
                to the bottom of the waitlist. Declining a temporary sabbatical-fill spot counts the same as declining a
                permanent one. Tuesday Evening players have decline immunity on their #1 priority waitlist.
              </p>
            </div>
          </article>
        </section>

        <section className="space-y-4">
          <h2 className="public-subheading text-teal-950">Common questions</h2>
          <dl className="grid gap-4 sm:grid-cols-3">
            {faqItems.map((item) => (
              <div
                key={item.question}
                className={`space-y-2 rounded-2xl border border-gray-200 border-t-4 p-5 shadow-sm ${item.accent}`}
              >
                <dt className="text-sm font-semibold text-gray-900">{item.question}</dt>
                <dd className="text-sm text-gray-700">{item.answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="relative overflow-hidden rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50 via-emerald-50/60 to-sky-50 p-5 shadow-sm sm:p-6">
          <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-teal-200/40 blur-2xl" />
          <div className="relative space-y-3">
            <h2 className="text-base font-semibold text-teal-950">Also good to know</h2>
            <ul className="list-disc space-y-2 pl-5 text-sm text-teal-950/90">
              {alsoKnowItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
