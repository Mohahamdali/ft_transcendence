export default function PrivacyPage() {
  return (
    <article lang="en" className="mx-auto max-w-2xl space-y-4 rounded-3xl bg-white p-8 leading-relaxed text-slate-600 shadow-lg shadow-brand-900/5 ring-1 ring-brand-100 sm:p-10">
      <h1 className="text-3xl font-bold text-brand-900">Privacy Policy — Development Prototype</h1>
      <p>
        This is an educational prototype. Account registration stores a username
        and a hashed password. Social posting and private messaging are not
        available. Use test credentials, not real personal data.
      </p>
      <p>
        The health-check endpoint checks infrastructure connectivity; the team
        will document actual account, content, retention and deletion practices
        before releasing those features.
      </p>
      <p>Do not use this prototype as a production social network.</p>
    </article>
  );
}
