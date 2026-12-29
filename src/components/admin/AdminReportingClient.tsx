"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import StatCard from "@/components/ui/StatCard";
import EmptyState from "@/components/ui/EmptyState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { Reveal } from "@/components/motion/Motion";

type CountRow = { label: string; count: number };

type Report = {
  generatedAt: string;
  range: string;
  live: {
    online: number;
    authenticated: number;
    guests: number;
    sessions: {
      id: string;
      userName: string;
      userEmail: string;
      path: string;
      device: string;
      browser: string;
      os: string;
      country: string;
      city: string;
      lastSeenAt: string;
      pageViews: number;
    }[];
  };
  overview: {
    totalUsers: number;
    newUsers: number;
    sessions: number;
    uniqueVisitors: number;
    pageViews: number;
    infotainmentViews: number;
    liveNow: number;
  };
  demographics: {
    verifiedEmails: number;
    verifiedPhones: number;
    googleUsers: number;
    passwordUsers: number;
    profileTypes: CountRow[];
    profileStatuses: CountRow[];
    themes: CountRow[];
    waitlistTotal: number;
    waitlistInterest: CountRow[];
    listingStates: CountRow[];
    stayStates: CountRow[];
    studentInstitutions: CountRow[];
    gender: CountRow[];
    ageBands: CountRow[];
    kycIdentitySample: number;
  };
  infotainment: {
    views: number;
    publishedStories: number;
    publishedFaqs: number;
    topStories: { slug: string; title: string; count: number }[];
    channels: CountRow[];
  };
  sessions: {
    total: number;
    devices: CountRow[];
    browsers: CountRow[];
    systems: CountRow[];
    countries: CountRow[];
    recent: {
      id: string;
      userName: string;
      userEmail: string;
      landingPath: string;
      currentPath: string;
      device: string;
      browser: string;
      os: string;
      country: string;
      city: string;
      pageViews: number;
      startedAt: string;
      lastSeenAt: string;
      authenticated: boolean;
    }[];
  };
  records: {
    listingsTotal: number;
    listingsVerified: number;
    staysPublished: number;
    stayBookings: number;
    paymentsCompleted: number;
    kycPending: number;
    blogPublished: number;
    faqPublished: number;
    waitlistTotal: number;
    auditDay: number;
    topPages: CountRow[];
    signupSeries: { date: string; count: number }[];
    pageViewSeries: { date: string; count: number }[];
    recentSignups: {
      id: string;
      name: string;
      email: string;
      emailVerified: boolean;
      phoneVerified: boolean;
      google: boolean;
      createdAt: string;
    }[];
  };
};

const TABS = [
  { id: "live", label: "Live" },
  { id: "demographics", label: "Demographics" },
  { id: "infotainment", label: "Infotainment" },
  { id: "sessions", label: "Sessions" },
  { id: "records", label: "Records" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function formatTime(value: string) {
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

function CountList({ rows, empty }: { rows: CountRow[]; empty: string }) {
  if (!rows.length) {
    return <p className="text-sm text-muted">{empty}</p>;
  }
  const max = Math.max(...rows.map((row) => row.count), 1);
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="truncate">{row.label}</span>
            <span className="tabular-nums text-muted">{row.count}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-surface-dark overflow-hidden">
            <div
              className="h-full rounded-full bg-teal"
              style={{ width: `${Math.max((row.count / max) * 100, 4)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function AdminReportingClient() {
  const [tab, setTab] = useState<TabId>("live");
  const [range, setRange] = useState("24h");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/reporting?range=${range}`, {
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Unable to load reporting.");
      setLoading(false);
      return;
    }
    setReport(data);
    setError("");
    setLoading(false);
  }, [range]);

  useEffect(() => {
    setLoading(true);
    void load();
    const id = window.setInterval(() => {
      void load();
    }, 12000);
    return () => window.clearInterval(id);
  }, [load]);

  const trafficSeries = useMemo(() => {
    if (!report) return [];
    const map = new Map<string, { date: string; views: number; signups: number }>();
    for (const row of report.records.pageViewSeries) {
      map.set(row.date, { date: row.date, views: row.count, signups: 0 });
    }
    for (const row of report.records.signupSeries) {
      const current = map.get(row.date) || {
        date: row.date,
        views: 0,
        signups: 0,
      };
      current.signups = row.count;
      map.set(row.date, current);
    }
    return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [report]);

  return (
    <div className="space-y-6">
      <Reveal>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-teal mb-3">
              <span className="site-live-dot" aria-hidden />
              Live reporting
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-semibold">
              Reports & records
            </h1>
            <p className="mt-1 text-sm text-muted max-w-2xl">
              User demographics, infotainment engagement, live sessions, and
              platform records. Figures refresh automatically.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {["24h", "7d", "30d", "90d"].map((value) => (
              <button
                key={value}
                type="button"
                className={`app-btn text-xs ${
                  range === value ? "app-btn-primary" : "app-btn-secondary"
                }`}
                onClick={() => setRange(value)}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      </Reveal>

      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`app-btn text-xs ${
              tab === item.id ? "app-btn-primary" : "app-btn-secondary"
            }`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {loading && !report ? <TableSkeleton rows={8} cols={4} /> : null}

      {report ? (
        <>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="Online now"
              value={String(report.overview.liveNow)}
              hint={`${report.live.authenticated} signed in · ${report.live.guests} guest${
                report.live.guests === 1 ? "" : "s"
              }`}
            />
            <StatCard
              label="Users"
              value={String(report.overview.totalUsers)}
              hint={`${report.overview.newUsers} new in range`}
            />
            <StatCard
              label="Sessions"
              value={String(report.overview.sessions)}
              hint={`${report.overview.uniqueVisitors} unique visitors`}
            />
            <StatCard
              label="Page views"
              value={String(report.overview.pageViews)}
              hint={`${report.overview.infotainmentViews} infotainment views`}
            />
          </div>

          {tab === "live" ? (
            <section className="app-card overflow-hidden">
              <div className="px-5 py-4 border-b border-border/60 flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">
                    Live sessions
                  </h2>
                  <p className="text-sm text-muted mt-1">
                    Active in the last 2 minutes. Updated{" "}
                    {formatTime(report.generatedAt)}.
                  </p>
                </div>
              </div>
              {report.live.sessions.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase tracking-wider text-muted">
                      <tr>
                        <th className="px-5 py-3 font-medium">Who</th>
                        <th className="px-5 py-3 font-medium">Now on</th>
                        <th className="px-5 py-3 font-medium">Device</th>
                        <th className="px-5 py-3 font-medium">Place</th>
                        <th className="px-5 py-3 font-medium">Last seen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.live.sessions.map((session) => (
                        <tr key={session.id} className="border-t border-border/50">
                          <td className="px-5 py-3">
                            <p className="font-medium">{session.userName}</p>
                            <p className="text-xs text-muted">
                              {session.userEmail || "Anonymous"}
                            </p>
                          </td>
                          <td className="px-5 py-3">{session.path}</td>
                          <td className="px-5 py-3">
                            {session.device} · {session.browser} · {session.os}
                          </td>
                          <td className="px-5 py-3">
                            {[session.city, session.country]
                              .filter((part) => part && part !== "—")
                              .join(", ") || "—"}
                          </td>
                          <td className="px-5 py-3 text-muted">
                            {formatTime(session.lastSeenAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-5">
                  <EmptyState
                    title="No live sessions yet"
                    description="Open the public site or portal in another tab to start live reporting."
                  />
                </div>
              )}
            </section>
          ) : null}

          {tab === "demographics" ? (
            <div className="grid lg:grid-cols-2 gap-4">
              <section className="app-card p-5">
                <h2 className="font-display text-lg font-semibold">
                  Profile mix
                </h2>
                <p className="text-sm text-muted mt-1 mb-4">
                  {report.demographics.verifiedEmails} verified emails ·{" "}
                  {report.demographics.verifiedPhones} verified phones ·{" "}
                  {report.demographics.googleUsers} Google ·{" "}
                  {report.demographics.passwordUsers} password
                </p>
                <CountList
                  rows={report.demographics.profileTypes}
                  empty="No profiles yet."
                />
              </section>
              <section className="app-card p-5">
                <h2 className="font-display text-lg font-semibold">
                  Verification status
                </h2>
                <div className="mt-4">
                  <CountList
                    rows={report.demographics.profileStatuses}
                    empty="No profile statuses yet."
                  />
                </div>
              </section>
              <section className="app-card p-5">
                <h2 className="font-display text-lg font-semibold">
                  KYC identity bands
                </h2>
                <p className="text-sm text-muted mt-1 mb-4">
                  Aggregated from {report.demographics.kycIdentitySample} approved
                  KYC records. Individual identity is not listed here.
                </p>
                <div className="grid sm:grid-cols-2 gap-4">
                  <CountList
                    rows={report.demographics.gender}
                    empty="No gender data on approved KYC yet."
                  />
                  <CountList
                    rows={report.demographics.ageBands}
                    empty="No age data on approved KYC yet."
                  />
                </div>
              </section>
              <section className="app-card p-5">
                <h2 className="font-display text-lg font-semibold">
                  Waitlist interest
                </h2>
                <p className="text-sm text-muted mt-1 mb-4">
                  {report.demographics.waitlistTotal} waitlist signups
                </p>
                <CountList
                  rows={report.demographics.waitlistInterest}
                  empty="No waitlist signups yet."
                />
              </section>
              <section className="app-card p-5">
                <h2 className="font-display text-lg font-semibold">
                  Listing states
                </h2>
                <div className="mt-4">
                  <CountList
                    rows={report.demographics.listingStates}
                    empty="No listings yet."
                  />
                </div>
              </section>
              <section className="app-card p-5">
                <h2 className="font-display text-lg font-semibold">
                  Stay states
                </h2>
                <div className="mt-4">
                  <CountList
                    rows={report.demographics.stayStates}
                    empty="No stays yet."
                  />
                </div>
              </section>
              <section className="app-card p-5 lg:col-span-2">
                <h2 className="font-display text-lg font-semibold">
                  Student institutions
                </h2>
                <div className="mt-4">
                  <CountList
                    rows={report.demographics.studentInstitutions}
                    empty="No student institutions recorded yet."
                  />
                </div>
              </section>
            </div>
          ) : null}

          {tab === "infotainment" ? (
            <div className="grid lg:grid-cols-2 gap-4">
              <section className="app-card p-5">
                <h2 className="font-display text-lg font-semibold">
                  Content engagement
                </h2>
                <p className="text-sm text-muted mt-1 mb-4">
                  {report.infotainment.views} views ·{" "}
                  {report.infotainment.publishedStories} published stories ·{" "}
                  {report.infotainment.publishedFaqs} published FAQs
                </p>
                <CountList
                  rows={report.infotainment.channels}
                  empty="No page views in this range yet."
                />
              </section>
              <section className="app-card p-5">
                <h2 className="font-display text-lg font-semibold">
                  Top stories
                </h2>
                <div className="mt-4">
                  {report.infotainment.topStories.length ? (
                    <ul className="space-y-3">
                      {report.infotainment.topStories.map((story) => (
                        <li
                          key={story.slug}
                          className="flex items-start justify-between gap-3 text-sm"
                        >
                          <div>
                            <p className="font-medium">{story.title}</p>
                            <p className="text-xs text-muted">/blog/{story.slug}</p>
                          </div>
                          <span className="tabular-nums text-muted">
                            {story.count}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">
                      Story reads will appear after visitors open /blog.
                    </p>
                  )}
                </div>
              </section>
            </div>
          ) : null}

          {tab === "sessions" ? (
            <div className="space-y-4">
              <div className="grid lg:grid-cols-2 gap-4">
                <section className="app-card p-5">
                  <h2 className="font-display text-lg font-semibold">Devices</h2>
                  <div className="mt-4">
                    <CountList
                      rows={report.sessions.devices}
                      empty="No sessions in this range yet."
                    />
                  </div>
                </section>
                <section className="app-card p-5">
                  <h2 className="font-display text-lg font-semibold">
                    Browsers & systems
                  </h2>
                  <div className="mt-4 grid sm:grid-cols-2 gap-4">
                    <CountList
                      rows={report.sessions.browsers}
                      empty="No browser data yet."
                    />
                    <CountList
                      rows={report.sessions.systems}
                      empty="No system data yet."
                    />
                  </div>
                </section>
                <section className="app-card p-5 lg:col-span-2">
                  <h2 className="font-display text-lg font-semibold">
                    Session countries
                  </h2>
                  <div className="mt-4">
                    <CountList
                      rows={report.sessions.countries}
                      empty="Country appears when the host provides geo headers."
                    />
                  </div>
                </section>
              </div>
              <section className="app-card overflow-hidden">
                <div className="px-5 py-4 border-b border-border/60 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-semibold">
                    Session records
                  </h2>
                  <a
                    className="app-btn app-btn-secondary text-xs"
                    href={`/api/admin/reporting/export?kind=sessions&range=${range}`}
                  >
                    Export sessions
                  </a>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase tracking-wider text-muted">
                      <tr>
                        <th className="px-5 py-3 font-medium">Who</th>
                        <th className="px-5 py-3 font-medium">Landing</th>
                        <th className="px-5 py-3 font-medium">Device</th>
                        <th className="px-5 py-3 font-medium">Views</th>
                        <th className="px-5 py-3 font-medium">Last seen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.sessions.recent.map((session) => (
                        <tr key={session.id} className="border-t border-border/50">
                          <td className="px-5 py-3">
                            <p className="font-medium">{session.userName}</p>
                            <p className="text-xs text-muted">
                              {session.userEmail || "Anonymous"}
                            </p>
                          </td>
                          <td className="px-5 py-3">{session.landingPath}</td>
                          <td className="px-5 py-3">
                            {session.device} · {session.browser}
                          </td>
                          <td className="px-5 py-3">{session.pageViews}</td>
                          <td className="px-5 py-3 text-muted">
                            {formatTime(session.lastSeenAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : null}

          {tab === "records" ? (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard
                  label="Listings"
                  value={String(report.records.listingsTotal)}
                  hint={`${report.records.listingsVerified} verified`}
                />
                <StatCard
                  label="Published stays"
                  value={String(report.records.staysPublished)}
                  hint={`${report.records.stayBookings} stay bookings`}
                />
                <StatCard
                  label="Completed payments"
                  value={String(report.records.paymentsCompleted)}
                />
                <StatCard
                  label="Audit events · 24h"
                  value={String(report.records.auditDay)}
                  hint={`${report.records.kycPending} KYC waiting`}
                />
              </div>
              <section className="app-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <h2 className="font-display text-lg font-semibold">
                    Traffic & signups
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <a
                      className="app-btn app-btn-secondary text-xs"
                      href={`/api/admin/reporting/export?kind=pageviews&range=${range}`}
                    >
                      Export page views
                    </a>
                    <a
                      className="app-btn app-btn-secondary text-xs"
                      href={`/api/admin/reporting/export?kind=users&range=${range}`}
                    >
                      Export users
                    </a>
                  </div>
                </div>
                <div className="h-64">
                  {trafficSeries.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trafficSeries}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                        <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="views"
                          stroke="#00a6a6"
                          fill="#00a6a6"
                          fillOpacity={0.2}
                        />
                        <Area
                          type="monotone"
                          dataKey="signups"
                          stroke="#c9a35b"
                          fill="#c9a35b"
                          fillOpacity={0.15}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={report.records.topPages.map((row) => ({
                            name: row.label,
                            count: row.count,
                          }))}
                        >
                          <XAxis dataKey="name" hide />
                          <YAxis allowDecimals={false} />
                          <Tooltip />
                          <Bar dataKey="count" fill="#00a6a6" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </section>
              <div className="grid lg:grid-cols-2 gap-4">
                <section className="app-card p-5">
                  <h2 className="font-display text-lg font-semibold">
                    Top pages
                  </h2>
                  <div className="mt-4">
                    <CountList
                      rows={report.records.topPages}
                      empty="No page views in this range yet."
                    />
                  </div>
                </section>
                <section className="app-card overflow-hidden">
                  <div className="px-5 py-4 border-b border-border/60">
                    <h2 className="font-display text-lg font-semibold">
                      Recent signups
                    </h2>
                  </div>
                  <ul className="divide-y divide-border/50">
                    {report.records.recentSignups.map((user) => (
                      <li key={user.id} className="px-5 py-3 text-sm">
                        <p className="font-medium">{user.name}</p>
                        <p className="text-xs text-muted">
                          {user.email} · {formatTime(user.createdAt)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
